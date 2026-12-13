// Financeiro: só cálculo, sem React e sem banco. Usado pelas telas e pelo servidor (avisos e calendário).
// Regras trazidas do RitMo: valores em centavos, regime de caixa (compra no cartão conta no mês em que a fatura vence),
// compra no dia do fechamento ou depois entra na fatura seguinte, pagar a fatura não é despesa nova.

export const CATEGORIES = [
  { id: 'moradia', name: 'Moradia', icon: '🏠', kind: 'saida', group: 'essencial' },
  { id: 'contas', name: 'Contas da casa', icon: '💡', kind: 'saida', group: 'essencial' },
  { id: 'mercado', name: 'Mercado', icon: '🛒', kind: 'saida', group: 'essencial' },
  { id: 'transporte', name: 'Transporte', icon: '🚗', kind: 'saida', group: 'essencial' },
  { id: 'saude', name: 'Saúde', icon: '💊', kind: 'saida', group: 'essencial' },
  { id: 'educacao', name: 'Educação', icon: '📚', kind: 'saida', group: 'essencial' },
  { id: 'dividas', name: 'Dívidas e juros', icon: '🏦', kind: 'saida', group: 'essencial' },
  { id: 'impostos', name: 'Impostos e taxas', icon: '🧾', kind: 'saida', group: 'essencial' },
  { id: 'delivery', name: 'Restaurante e delivery', icon: '🍔', kind: 'saida', group: 'livre' },
  { id: 'lazer', name: 'Lazer e passeios', icon: '🎉', kind: 'saida', group: 'livre' },
  { id: 'assinaturas', name: 'Assinaturas', icon: '📺', kind: 'saida', group: 'livre' },
  { id: 'compras', name: 'Compras e roupas', icon: '🛍️', kind: 'saida', group: 'livre' },
  { id: 'cuidados', name: 'Cuidados pessoais', icon: '💇', kind: 'saida', group: 'livre' },
  { id: 'presentes', name: 'Presentes', icon: '🎁', kind: 'saida', group: 'livre' },
  { id: 'viagens', name: 'Viagens', icon: '✈️', kind: 'saida', group: 'livre' },
  { id: 'trabalho', name: 'Trabalho', icon: '💼', kind: 'saida', group: 'livre' },
  { id: 'outros', name: 'Outros', icon: '📦', kind: 'saida', group: 'livre' },
  { id: 'salario', name: 'Salário', icon: '💰', kind: 'entrada' },
  { id: 'extra', name: 'Renda extra', icon: '✨', kind: 'entrada' },
  { id: 'rendimentos', name: 'Rendimentos', icon: '📈', kind: 'entrada' },
  { id: 'reembolso', name: 'Reembolsos', icon: '↩️', kind: 'entrada' },
  { id: 'outrasent', name: 'Outras entradas', icon: '💵', kind: 'entrada' }
];
let CAT_LIST = CATEGORIES.map((c) => ({ ...c, budget: 0 }));
let CAT = Object.fromEntries(CAT_LIST.map((c) => [c.id, c]));
/** As categorias da pessoa (tabela fin_categories) mudam nome, ícone e limite das padrão e acrescentam novas. */
export function setUserCategories(rows = []) {
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const merged = CATEGORIES.map((c) => {
    const u = by[c.id];
    return u ? { ...c, name: u.name || c.name, icon: u.icon || c.icon, budget: Number(u.budget_cents) || 0, hidden: !!u.hidden } : { ...c, budget: 0 };
  });
  for (const r of rows) {
    if (CATEGORIES.some((c) => c.id === r.key)) continue;
    merged.push({ id: r.key, name: r.name, icon: r.icon || '📦', kind: r.kind || 'saida', group: r.grp || 'livre', budget: Number(r.budget_cents) || 0, hidden: !!r.hidden });
  }
  CAT_LIST = merged; CAT = Object.fromEntries(merged.map((c) => [c.id, c]));
}
export const category = (id) => CAT[id] || { id, name: id || 'Outros', icon: '📦', kind: 'saida', group: 'livre', budget: 0 };
export const categoriesFor = (kind) => CAT_LIST.filter((c) => !c.hidden && c.kind === (kind === 'entrada' ? 'entrada' : 'saida'));

export const METHODS = [
  { id: 'pix', name: 'Pix' },
  { id: 'debito', name: 'Débito' },
  { id: 'cartao', name: 'Crédito' },
  { id: 'boleto', name: 'Boleto' },
  { id: 'dinheiro', name: 'Dinheiro' }
];
export const methodName = (id) => (METHODS.find((m) => m.id === id) || { name: id || '' }).name;

/* ------------------------------ datas (AAAA-MM-DD, AAAA-MM) ------------------------------ */
const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthOf = (iso) => String(iso).slice(0, 7);
export function addMonths(ref, n) {
  let y = +ref.slice(0, 4); let m = +ref.slice(5, 7) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return `${y}-${pad(m + 1)}`;
}
/** Dia "d" do mês "ref"; dia 31 num mês de 30 dias vira o último dia. */
export function dayOfMonth(ref, d) {
  const y = +ref.slice(0, 4); const m = +ref.slice(5, 7); const last = new Date(y, m, 0).getDate();
  return `${ref}-${pad(Math.max(1, Math.min(Number(d) || 1, last)))}`;
}
const dateObj = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDaysISO = (iso, n) => { const d = dateObj(iso); d.setDate(d.getDate() + n); return isoDate(d); };
export const daysBetween = (a, b) => Math.round((dateObj(b) - dateObj(a)) / 864e5);

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const monthLabel = (ref) => `${MESES[+ref.slice(5, 7) - 1]} ${ref.slice(0, 4)}`;
export const monthShort = (ref) => MESES_C[+ref.slice(5, 7) - 1];
export const dayLabel = (iso) => `${+iso.slice(8, 10)} ${MESES_C[+iso.slice(5, 7) - 1]}`;
/** "hoje", "amanhã", "em 3 dias", "há 2 dias" */
export function dueWords(due, today) {
  const n = daysBetween(today, due);
  if (n === 0) return 'vence hoje';
  if (n === 1) return 'vence amanhã';
  if (n > 1) return `vence em ${n} dias`;
  if (n === -1) return 'venceu ontem';
  return `venceu há ${-n} dias`;
}

/* ------------------------------ dinheiro ------------------------------ */
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (cents) => BRL.format((Number(cents) || 0) / 100);
/** "1.234,56", "1234.56", "85", "R$ 85,9" → centavos. Inválido → null. */
export function parseMoney(s) {
  if (typeof s === 'number') return Math.round(s * 100);
  let t = String(s || '').replace(/[R$\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
export const centsToInput = (c) => (c || c === 0 ? (c / 100).toFixed(2).replace('.', ',') : '');

/** Divide um total em n parcelas; a diferença dos centavos fica na primeira. */
export function splitInstallments(total, n) {
  const base = Math.floor(total / n); const out = Array(n).fill(base);
  out[0] += total - base * n;
  return out;
}
/** Datas das parcelas: mesmo dia nos meses seguintes. */
export function installmentDates(date, n) {
  const d = Number(date.slice(8, 10));
  return Array.from({ length: n }, (_, i) => dayOfMonth(addMonths(monthOf(date), i), d));
}

/* ------------------------------ cartões ------------------------------ */
/** Fatura (mês do vencimento, AAAA-MM) em que cai uma compra feita em "date". */
export function invoiceRef(card, date) {
  const month = monthOf(date); const close = Number(card.closing_day) || 1; const due = Number(card.due_day) || 10;
  const closeMonth = date >= dayOfMonth(month, close) ? addMonths(month, 1) : month;
  return due > close ? closeMonth : addMonths(closeMonth, 1);
}
export function closingDate(card, ref) {
  const close = Number(card.closing_day) || 1; const due = Number(card.due_day) || 10;
  return dayOfMonth(due > close ? ref : addMonths(ref, -1), close);
}
export const invoiceDue = (card, ref) => dayOfMonth(ref, Number(card.due_day) || 10);

const isCardPurchase = (t, card) => t.kind === 'saida' && t.method === 'cartao' && t.card_id === card.id;
const txInvoice = (t, card) => (/^\d{4}-\d{2}$/.test(t.ref_month || '') && !t.bill_id ? t.ref_month : invoiceRef(card, t.date));

/** A fatura "ref" de um cartão: compras, total, pago, quanto falta e situação. */
export function invoice(card, ref, txs, today = isoDate()) {
  const purchases = txs.filter((t) => isCardPurchase(t, card) && txInvoice(t, card) === ref).sort((a, b) => b.date.localeCompare(a.date));
  const payments = txs.filter((t) => t.kind === 'fatura' && t.card_id === card.id && t.ref_month === ref && t.paid);
  const total = purchases.reduce((a, t) => a + t.amount_cents, 0);
  const paid = payments.reduce((a, t) => a + t.amount_cents, 0);
  const close = closingDate(card, ref); const due = invoiceDue(card, ref); const left = Math.max(0, total - paid);
  const status = total > 0 && left === 0 ? 'paga' : today < close ? 'aberta' : today > due ? (left ? 'vencida' : 'paga') : 'fechada';
  return { ref, purchases, payments, total, paid, left, close, due, status };
}
export const currentInvoiceRef = (card, today = isoDate()) => invoiceRef(card, today);
/** Limite usado: tudo o que foi comprado (inclusive parcelas futuras) menos o que já foi pago. */
export function limitUsed(card, txs) {
  let c = 0; let p = 0;
  for (const t of txs) { if (isCardPurchase(t, card)) c += t.amount_cents; if (t.kind === 'fatura' && t.card_id === card.id && t.paid) p += t.amount_cents; }
  return Math.max(0, c - p);
}

/* ------------------------------ mês (regime de caixa) ------------------------------ */
/** Mês em que o lançamento mexe no seu dinheiro. */
export function cashMonth(t, cardsById) {
  const card = t.kind === 'saida' && t.method === 'cartao' && cardsById[t.card_id];
  return card ? txInvoice(t, card) : monthOf(t.date);
}

/** Entradas e saídas do mês "ref", com as saídas por categoria. Pagamento de fatura não conta (as compras já contaram). */
export function monthSummary(ref, txs, cardsById) {
  const r = { income: 0, expense: 0, incomePending: 0, expensePending: 0, card: 0, byCat: {}, count: 0 };
  for (const t of txs) {
    if (t.kind === 'fatura' || cashMonth(t, cardsById) !== ref) continue;
    r.count++;
    if (t.kind === 'entrada') { r.income += t.amount_cents; if (!t.paid) r.incomePending += t.amount_cents; }
    else {
      r.expense += t.amount_cents; r.byCat[t.category] = (r.byCat[t.category] || 0) + t.amount_cents;
      if (t.method === 'cartao') r.card += t.amount_cents; else if (!t.paid) r.expensePending += t.amount_cents;
    }
  }
  return r;
}

/** A conta vale no mês "ref"? */
export function billInMonth(b, ref) {
  if (!b.active) return false;
  if (b.recurrence === 'unica') return !!b.due_date && monthOf(b.due_date) === ref;
  const start = b.starts_on || monthOf(b.created_at || isoDate());
  return start <= ref && (!b.ends_on || b.ends_on >= ref);
}
export const billDue = (b, ref) => (b.recurrence === 'unica' ? b.due_date : dayOfMonth(ref, b.due_day || 1));

/**
 * Tudo o que entra e sai no mês: contas (fixas e de uma vez), lançamentos agendados e faturas.
 * Cada item: { key, type: 'bill' | 'tx' | 'invoice', name, icon, amount, due, income, status: 'pago' | 'pendente' | 'vencido', … }.
 */
export function monthAgenda(ref, { bills = [], txs = [], cards = [] }, today = isoDate()) {
  const out = [];
  const payOf = new Map();
  for (const t of txs) if (t.bill_id && t.ref_month === ref) payOf.set(t.bill_id, t);
  for (const b of bills) {
    if (!billInMonth(b, ref)) continue;
    const due = billDue(b, ref); const tx = payOf.get(b.id) || null;
    const paid = !!tx && (tx.paid || tx.method === 'cartao');
    out.push({
      key: `bill:${b.id}:${ref}`, type: 'bill', id: b.id, ref, bill: b, tx,
      name: b.name, icon: category(b.category).icon, amount: tx ? tx.amount_cents : b.amount_cents,
      due, income: b.kind === 'entrada', method: b.method, auto: b.auto,
      status: paid ? 'pago' : due < today ? 'vencido' : 'pendente'
    });
  }
  for (const t of txs) {
    if (t.bill_id || t.paid || t.kind === 'fatura' || t.method === 'cartao' || monthOf(t.date) !== ref) continue;
    out.push({
      key: `tx:${t.id}`, type: 'tx', id: t.id, ref, tx: t, name: t.description || category(t.category).name,
      icon: category(t.category).icon, amount: t.amount_cents, due: t.date, income: t.kind === 'entrada', method: t.method,
      status: t.date < today ? 'vencido' : 'pendente'
    });
  }
  for (const c of cards) {
    if (c.active === false) continue;
    const f = invoice(c, ref, txs, today);
    if (!f.total && !f.paid) continue;
    out.push({
      key: `card:${c.id}:${ref}`, type: 'invoice', id: c.id, ref, card: c, invoice: f,
      name: `Fatura ${c.name}`, icon: '💳', amount: f.total, left: f.left, due: f.due, income: false, method: 'boleto',
      status: f.status === 'paga' ? 'pago' : f.status === 'vencida' ? 'vencido' : 'pendente'
    });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/** O que falta pagar (saídas não pagas) do mês anterior até "dias" à frente. Atrasadas primeiro. */
export function upcomingBills(data, today = isoDate(), days = 7) {
  const ref = monthOf(today); const limit = addDaysISO(today, days);
  const refs = [addMonths(ref, -1), ref, addMonths(ref, 1)];
  return refs.flatMap((r) => monthAgenda(r, data, today))
    .filter((x) => !x.income && x.status !== 'pago' && x.due <= limit && !(x.type === 'bill' && x.method === 'cartao'))
    .sort((a, b) => a.due.localeCompare(b.due));
}

/** Saldo previsto do mês: o que já entrou e saiu mais as contas fixas que ainda não foram lançadas. */
export function forecast(ref, data, today = isoDate()) {
  const cardsById = Object.fromEntries((data.cards || []).map((c) => [c.id, c]));
  const s = monthSummary(ref, data.txs || [], cardsById);
  const pend = monthAgenda(ref, data, today).filter((x) => x.type === 'bill' && !x.tx);
  const incomeLeft = pend.filter((x) => x.income).reduce((a, x) => a + x.amount, 0);
  const expenseLeft = pend.filter((x) => !x.income).reduce((a, x) => a + x.amount, 0);
  const agenda = monthAgenda(ref, data, today).filter((x) => x.status !== 'pago');
  return {
    income: s.income + incomeLeft,
    expense: s.expense + expenseLeft,
    balance: s.income + incomeLeft - s.expense - expenseLeft,
    toPay: agenda.filter((x) => !x.income).reduce((a, x) => a + (x.left ?? x.amount), 0),
    toReceive: agenda.filter((x) => x.income).reduce((a, x) => a + x.amount, 0),
    summary: s
  };
}

/* ------------------------------ montar registros ------------------------------ */
const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Compra parcelada no cartão vira uma linha por parcela (mesmo dia nos meses seguintes). */
export function expandInstallments(tx) {
  const n = Math.max(1, Math.min(48, Number(tx.installments) || 1));
  if (n === 1 || tx.method !== 'cartao') return [{ ...tx, installments: null, installment: null }];
  const group = uuid(); const values = splitInstallments(tx.amount_cents, n); const dates = installmentDates(tx.date, n);
  return values.map((v, i) => ({
    ...tx, amount_cents: v, date: dates[i], installment: i + 1, installments: n, group_id: group,
    description: tx.description ? `${tx.description} (${i + 1}/${n})` : `Parcela ${i + 1}/${n}`
  }));
}

/** Item financeiro sugerido pela IA → lançamento (gasto/receita) ou conta (a pagar/receber). */
export function finToRecord(f, { transcript, source, today = isoDate() }) {
  const date = f.date || today;
  const notes = f.items ? `Itens: ${f.items}` : null;
  if (f.tipo === 'gasto' || f.tipo === 'receita') {
    const kind = f.tipo === 'receita' ? 'entrada' : 'saida';
    const method = f.method === 'cartao' && kind === 'entrada' ? 'pix' : (f.method || 'pix');
    return {
      table: 'txs',
      row: {
        kind, amount_cents: f.amount_cents, description: f.descricao, category: f.category, date, method,
        card_id: method === 'cartao' ? f.card_id : null, installments: method === 'cartao' ? f.installments : null,
        paid: method === 'cartao' ? true : date <= today, source, raw_input: transcript || null, notes
      }
    };
  }
  const kind = f.tipo === 'conta_receber' ? 'entrada' : 'saida';
  return {
    table: 'bills',
    row: {
      kind, name: f.descricao || (kind === 'entrada' ? 'A receber' : 'Conta'), amount_cents: f.amount_cents, category: f.category,
      method: f.method || (f.barcode ? 'boleto' : f.pix ? 'pix' : 'boleto'), card_id: f.method === 'cartao' ? f.card_id : null,
      recurrence: f.monthly ? 'mensal' : 'unica', due_day: f.monthly ? Number(date.slice(8, 10)) : null,
      due_date: f.monthly ? null : date, starts_on: f.monthly ? monthOf(today) : null,
      barcode: f.barcode, pix_code: f.pix, notes, source
    }
  };
}

/* ------------------------------ orçamento ------------------------------ */
/** Gasto de cada categoria no mês contra o limite e a média dos 3 meses anteriores. */
export function budgetRows(ref, txs, cardsById) {
  const cur = monthSummary(ref, txs, cardsById).byCat;
  const prev = [1, 2, 3].map((i) => monthSummary(addMonths(ref, -i), txs, cardsById));
  const withData = prev.filter((p) => p.expense > 0);
  return categoriesFor('saida')
    .map((c) => {
      const spent = cur[c.id] || 0;
      const avg = withData.length ? Math.round(withData.reduce((a, p) => a + (p.byCat[c.id] || 0), 0) / withData.length) : 0;
      const pct = c.budget ? spent / c.budget : null;
      return { cat: c, spent, budget: c.budget, avg, pct, status: pct === null ? 'livre' : pct > 1 ? 'passou' : pct >= 0.85 ? 'perto' : 'ok' };
    })
    .filter((r) => r.spent || r.budget || r.avg)
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.spent - a.spent);
}
