import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { useStore } from './store';
import { installmentDates, isoDate, monthOf, splitInstallments } from './fin';

// Dados do financeiro: cartões, contas (a pagar e a receber) e lançamentos.
// Mesmo jeito do store das tarefas: muda na tela na hora e grava no Supabase; sem conta, fica no aparelho.

const Ctx = createContext(null);
export const useFin = () => useContext(Ctx);

const LOCAL_KEY = 'app.fin.v1';
const TABLES = { cards: 'fin_cards', bills: 'fin_bills', txs: 'fin_transactions' };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const nowISO = () => new Date().toISOString();
const clean = (row) => { const { user_id, ...rest } = row; return rest; };

const DEFAULTS = {
  cards: { name: '', color: '#5B9CFF', limit_cents: 0, closing_day: 1, due_day: 10, active: true },
  bills: {
    name: '', kind: 'saida', amount_cents: 0, category: 'outros', method: 'boleto', card_id: null, recurrence: 'mensal',
    due_day: 10, due_date: null, starts_on: null, ends_on: null, auto: false, barcode: null, pix_code: null, notes: null, active: true, source: 'manual'
  },
  txs: {
    date: null, kind: 'saida', amount_cents: 0, description: '', category: 'outros', method: 'pix', card_id: null, bill_id: null,
    ref_month: null, paid: true, installment: null, installments: null, group_id: null, source: 'manual', raw_input: null, notes: null
  }
};

export function FinProvider({ children }) {
  const { cloud, session, showToast } = useStore();
  const [ready, setReady] = useState(false);
  const [data, setData] = useState({ cards: [], bills: [], txs: [] });

  const fail = useCallback((err) => { console.error(err); showToast('Não consegui salvar. Verifique a conexão.'); }, [showToast]);

  // ---------- carregamento ----------
  useEffect(() => {
    if (cloud) return;
    try { const raw = localStorage.getItem(LOCAL_KEY); if (raw) setData({ cards: [], bills: [], txs: [], ...JSON.parse(raw) }); } catch { /* */ }
    setReady(true);
  }, [cloud]);
  useEffect(() => {
    if (cloud || !ready) return;
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch { /* sem espaço */ }
  }, [cloud, ready, data]);

  const fetchAll = useCallback(async () => {
    if (!cloud || !session) return;
    const [c, b, t] = await Promise.all([
      supabase.from(TABLES.cards).select('*').order('name'),
      supabase.from(TABLES.bills).select('*').order('created_at'),
      supabase.from(TABLES.txs).select('*').order('date', { ascending: false }).limit(5000)
    ]);
    const err = c.error || b.error || t.error;
    if (err) {
      // Antes de rodar o SQL do financeiro as tabelas não existem: o resto do app continua funcionando
      if (!/fin_/.test(err.message || '')) fail(err);
      setReady(true); return;
    }
    setData({ cards: c.data, bills: b.data, txs: t.data }); setReady(true);
  }, [cloud, session, fail]);

  useEffect(() => {
    if (!cloud) return;
    if (!session) { setData({ cards: [], bills: [], txs: [] }); return; }
    fetchAll();
    const onVis = () => { if (document.visibilityState === 'visible') fetchAll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [cloud, session, fetchAll]);

  // ---------- operações genéricas (otimistas) ----------
  const insert = useCallback(async (kind, rows) => {
    const list = rows.map((r) => ({ id: uid(), created_at: nowISO(), ...DEFAULTS[kind], ...r }));
    setData((d) => ({ ...d, [kind]: [...list, ...d[kind]] }));
    if (cloud) {
      const { error } = await supabase.from(TABLES[kind]).insert(list.map(clean));
      if (error) { const ids = new Set(list.map((x) => x.id)); setData((d) => ({ ...d, [kind]: d[kind].filter((x) => !ids.has(x.id)) })); fail(error); return []; }
    }
    return list;
  }, [cloud, fail]);

  const update = useCallback(async (kind, id, patch) => {
    let before;
    setData((d) => ({ ...d, [kind]: d[kind].map((x) => (x.id === id ? ((before = x), { ...x, ...patch }) : x)) }));
    if (cloud) {
      const { error } = await supabase.from(TABLES[kind]).update(patch).eq('id', id);
      if (error) { setData((d) => ({ ...d, [kind]: d[kind].map((x) => (x.id === id && before ? before : x)) })); fail(error); }
    }
  }, [cloud, fail]);

  const remove = useCallback(async (kind, rows) => {
    const ids = new Set(rows.map((r) => r.id));
    setData((d) => ({ ...d, [kind]: d[kind].filter((x) => !ids.has(x.id)) }));
    if (cloud) {
      const { error } = await supabase.from(TABLES[kind]).delete().in('id', [...ids]);
      if (error) { setData((d) => ({ ...d, [kind]: [...rows, ...d[kind]] })); fail(error); }
    }
  }, [cloud, fail]);

  const restore = useCallback(async (kind, rows) => {
    setData((d) => ({ ...d, [kind]: [...rows, ...d[kind].filter((x) => !rows.some((r) => r.id === x.id))] }));
    if (cloud) { const { error } = await supabase.from(TABLES[kind]).upsert(rows.map(clean)); if (error) fail(error); }
  }, [cloud, fail]);

  // ---------- ações do financeiro ----------
  /** Lança um gasto ou receita; compra parcelada no cartão vira uma linha por parcela. */
  const addTx = useCallback(async (tx) => {
    const n = Math.max(1, Math.min(48, Number(tx.installments) || 1));
    if (n === 1 || tx.method !== 'cartao') return insert('txs', [{ ...tx, installments: null, installment: null }]);
    const group = uid(); const values = splitInstallments(tx.amount_cents, n); const dates = installmentDates(tx.date, n);
    return insert('txs', values.map((v, i) => ({
      ...tx, amount_cents: v, date: dates[i], installment: i + 1, installments: n, group_id: group,
      description: tx.description ? `${tx.description} (${i + 1}/${n})` : `Parcela ${i + 1}/${n}`
    })));
  }, [insert]);

  const deleteTx = useCallback((tx) => {
    const rows = tx.group_id ? data.txs.filter((x) => x.group_id === tx.group_id) : [tx];
    remove('txs', rows);
    showToast(rows.length > 1 ? `${rows.length} parcelas excluídas` : 'Lançamento excluído', { label: 'Desfazer', fn: () => restore('txs', rows) });
  }, [data.txs, remove, restore, showToast]);

  /** "Paguei": item da agenda (conta, lançamento agendado ou fatura). Devolve a função que desfaz. */
  const markPaid = useCallback(async (item, { amount, date } = {}) => {
    const day = date || isoDate();
    const existing = item.tx || null;
    if (existing) {
      await update('txs', existing.id, { paid: true, date: day });
      return () => update('txs', existing.id, { paid: existing.paid, date: existing.date });
    }
    let row;
    if (item.type === 'invoice') {
      row = { date: day, kind: 'fatura', amount_cents: amount ?? item.left ?? item.amount, method: 'pix', card_id: item.card.id, ref_month: item.ref, description: item.name, category: 'outros' };
    } else {
      const b = item.bill;
      row = {
        date: day, kind: b.kind, amount_cents: amount ?? b.amount_cents, description: b.name, category: b.category,
        method: b.method, card_id: b.method === 'cartao' ? b.card_id : null, bill_id: b.id, ref_month: item.ref, paid: true
      };
    }
    const rows = await insert('txs', [row]);
    return () => remove('txs', rows);
  }, [insert, update, remove]);

  const undoPaid = useCallback(async (item) => {
    if (item.type === 'tx') return update('txs', item.id, { paid: false });
    if (item.type === 'invoice') return remove('txs', item.invoice.payments);
    if (item.tx) return remove('txs', [item.tx]);
  }, [update, remove]);

  /** Conta de uma vez (boleto) ou fixa. starts_on padrão: mês atual (não cobra meses passados). */
  const addBill = useCallback((b) => insert('bills', [{ starts_on: b.recurrence === 'unica' ? null : monthOf(isoDate()), ...b }]), [insert]);
  const deleteBill = useCallback((b) => {
    remove('bills', [b]);
    showToast('Conta excluída', { label: 'Desfazer', fn: () => restore('bills', [b]) });
  }, [remove, restore, showToast]);
  /** Encerrar uma conta fixa: deixa de aparecer a partir do mês seguinte, o histórico fica. */
  const endBill = useCallback((b) => update('bills', b.id, { ends_on: monthOf(isoDate()) }), [update]);

  const cardsById = useMemo(() => Object.fromEntries(data.cards.map((c) => [c.id, c])), [data.cards]);
  const activeCards = useMemo(() => data.cards.filter((c) => c.active !== false), [data.cards]);

  const value = {
    ready, ...data, cardsById, activeCards,
    addTx, updateTx: (id, p) => update('txs', id, p), deleteTx,
    addBill, updateBill: (id, p) => update('bills', id, p), deleteBill, endBill,
    addCard: (c) => insert('cards', [c]), updateCard: (id, p) => update('cards', id, p),
    markPaid, undoPaid, refresh: fetchAll
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
