// Importar do RitMo (app antigo, Apps Script + planilha "Rotina"): cartões, contas fixas, lançamentos e categorias.
// Entra com o nome e o PIN do RitMo, lê tudo de uma vez e encerra a sessão. Importar de novo atualiza, não duplica.
import { CATEGORIES } from './fin.js';

export const RITMO_URL_PADRAO = 'https://script.google.com/macros/s/AKfycbyTmnsrVwDe3QxjH5XrFX4OofAmyVad6TnA3jSXwRyhKBByyscYlr8-gkCF966wLCOApw/exec';

async function call(url, body) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  } catch { throw new Error('Não consegui falar com o RitMo. Confira a internet e o endereço.'); }
  let j;
  try { j = await r.json(); } catch { throw new Error('O endereço não respondeu como o RitMo. Confira se é o /exec do Apps Script.'); }
  if (!j.ok) throw new Error(j.erro || 'O RitMo recusou o pedido.');
  return j.dados;
}

/** Entra no RitMo, devolve os dados e encerra a sessão. */
export async function fetchRitmo(url, nome, pin) {
  const boot = await call(url, { acao: 'login', nome, pin, aparelho: 'Importação para o app único' });
  call(url, { acao: 'sair', token: boot.token }).catch(() => {});
  return boot;
}

const METHOD = { pix: 'pix', debito: 'debito', cartao: 'cartao', boleto: 'boleto', dinheiro: 'dinheiro' };
const method = (f) => METHOD[f] || 'pix';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const vivo = (x) => x && !x.excluido;
/** CriadoEm pode vir como data, texto ISO ou milissegundos. */
function monthFrom(em) {
  if (!em) return null;
  const d = typeof em === 'number' || /^\d{10,}$/.test(String(em)) ? new Date(Number(em)) : new Date(em);
  if (Number.isNaN(d.getTime())) return MONTH.test(String(em).slice(0, 7)) ? String(em).slice(0, 7) : null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Converte os dados do RitMo para as tabelas do app.
 * existing: { cards, bills, txs } já no app, para reaproveitar os ids do que foi importado antes.
 * Aportes, resgates e transferências (patrimônio) ficam de fora por enquanto e são contados em skipped.
 */
export function mapRitmo(boot, existing = { cards: [], bills: [], txs: [] }) {
  const idOf = (list) => Object.fromEntries(list.filter((x) => x.import_ref).map((x) => [x.import_ref, x.id]));
  const oldCards = idOf(existing.cards); const oldBills = idOf(existing.bills); const oldTxs = idOf(existing.txs);
  const ref = (id) => `ritmo:${id}`;

  const cardId = {};
  const cards = (boot.cartoes || []).filter(vivo).map((k) => {
    const id = oldCards[ref(k.id)] || uuid(); cardId[k.id] = id;
    return {
      id, import_ref: ref(k.id), name: String(k.nome || 'Cartão').slice(0, 60), limit_cents: k.limite || 0,
      closing_day: Math.min(31, Math.max(1, k.fecha || 1)), due_day: Math.min(31, Math.max(1, k.vence || 10)), active: k.ativo !== false
    };
  });

  const billId = {};
  const bills = (boot.contas || []).filter((c) => vivo(c) && c.tipo !== 'aporte').map((c) => {
    const id = oldBills[ref(c.id)] || uuid(); billId[c.id] = id;
    const m = method(c.forma);
    return {
      id, import_ref: ref(c.id), name: String(c.nome || 'Conta').slice(0, 120), kind: c.tipo === 'entrada' ? 'entrada' : 'saida',
      amount_cents: c.v || 0, category: c.cat || 'outros', method: m, card_id: m === 'cartao' ? cardId[c.cartao] || null : null,
      recurrence: 'mensal', due_day: Math.min(31, Math.max(1, c.vence || 1)), due_date: null,
      starts_on: monthFrom(c.em),
      ends_on: MONTH.test(c.fim || '') ? c.fim : null, auto: !!c.auto, active: c.ativa !== false, notes: c.nota || null, source: 'importado'
    };
  });

  const groupId = {};
  let skipped = 0;
  const txs = [];
  for (const l of (boot.lancamentos || []).filter(vivo)) {
    if (!DATE.test(l.dia || '') || !(l.v > 0)) { skipped++; continue; }
    if (!['saida', 'entrada', 'fatura'].includes(l.tipo)) { skipped++; continue; }
    const m = l.tipo === 'fatura' ? 'pix' : method(l.forma);
    const card = l.tipo === 'fatura' || m === 'cartao' ? cardId[l.cartao] || null : null;
    if ((l.tipo === 'fatura' || m === 'cartao') && !card) { skipped++; continue; }
    const p = /^(\d+)\/(\d+)$/.exec(l.parc || '');
    if (l.grupo && !groupId[l.grupo]) groupId[l.grupo] = uuid();
    const bill = l.conta ? billId[l.conta] || null : null;
    txs.push({
      id: oldTxs[ref(l.id)] || uuid(), import_ref: ref(l.id), date: l.dia, kind: l.tipo, amount_cents: l.v,
      description: l.desc || null, category: l.cat || 'outros', method: m, card_id: card, bill_id: bill,
      ref_month: bill || l.tipo === 'fatura' ? (MONTH.test(l.ref || '') ? l.ref : null) : (m === 'cartao' && MONTH.test(l.fat || '') ? l.fat : null),
      paid: l.tipo === 'fatura' ? !!l.pago : m === 'cartao' ? true : !!l.pago,
      installment: p ? +p[1] : null, installments: p ? +p[2] : null, group_id: l.grupo ? groupId[l.grupo] : null,
      notes: l.nota || null, source: 'importado'
    });
  }

  const known = new Set(CATEGORIES.map((c) => c.id));
  const categories = (boot.casa?.categorias || []).filter((c) => c && c.id).map((c) => ({
    key: String(c.id).slice(0, 40), name: String(c.nome || c.id).slice(0, 60), icon: c.ic || '📦',
    kind: c.tipo === 'entrada' ? 'entrada' : 'saida', grp: c.grupo || 'livre', budget_cents: Number(c.orc) || 0, hidden: false
  })).filter((c) => !known.has(c.key) || c.budget_cents > 0 || c.name !== CATEGORIES.find((x) => x.id === c.key)?.name);

  return { cards, bills, txs, categories, skipped };
}
