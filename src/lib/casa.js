// Viagens, compras e hábitos: só cálculo, sem React e sem banco.
import { addDaysISO, daysBetween } from './fin.js';

export const CURRENCIES = ['BRL', 'EUR', 'USD', 'GBP', 'ARS', 'CLP', 'UYU', 'CHF', 'JPY'];
export const RESERVA_TYPES = [
  { id: 'voo', name: 'Voo', icon: '✈️' }, { id: 'hospedagem', name: 'Hospedagem', icon: '🛏️' },
  { id: 'carro', name: 'Carro', icon: '🚗' }, { id: 'trem', name: 'Trem/ônibus', icon: '🚆' },
  { id: 'ingresso', name: 'Ingresso', icon: '🎟️' }, { id: 'restaurante', name: 'Restaurante', icon: '🍽️' },
  { id: 'seguro', name: 'Seguro', icon: '🛡️' }, { id: 'outro', name: 'Outro', icon: '📄' }
];
export const GASTO_TYPES = [
  { id: 'comida', name: 'Comida', icon: '🍽️' }, { id: 'transporte', name: 'Transporte', icon: '🚕' },
  { id: 'passeio', name: 'Passeios', icon: '🎟️' }, { id: 'compras', name: 'Compras', icon: '🛍️' },
  { id: 'hospedagem', name: 'Hospedagem', icon: '🛏️' }, { id: 'outro', name: 'Outros', icon: '📦' }
];
export const typeOf = (list, id) => list.find((t) => t.id === id) || list[list.length - 1];

/** Mala padrão para começar a lista (a pessoa apaga o que não usa). */
export const MALA_PADRAO = ['Documento com foto', 'Passaporte', 'Carregador e cabo', 'Remédios', 'Escova e pasta de dente',
  'Roupa de baixo', 'Pijama', 'Casaco', 'Adaptador de tomada', 'Seguro viagem impresso ou no celular'];

/** antes | durante | depois, e quantos dias faltam ou em que dia da viagem está. */
export function tripStatus(trip, today) {
  if (today < trip.start_date) return { phase: 'antes', days: daysBetween(today, trip.start_date) };
  if (today > trip.end_date) return { phase: 'depois', days: daysBetween(trip.end_date, today) };
  return { phase: 'durante', day: daysBetween(trip.start_date, today) + 1, total: daysBetween(trip.start_date, trip.end_date) + 1 };
}

export function tripDays(trip) {
  const out = [];
  for (let d = trip.start_date; d <= trip.end_date && out.length < 400; d = addDaysISO(d, 1)) out.push(d);
  return out;
}

/** Valor em reais (centavos) de um item em outra moeda. */
export const toBRL = (it) => Math.round((Number(it.amount_cents) || 0) * (it.currency && it.currency !== 'BRL' ? Number(it.rate) || 0 : 1));
export const needsRate = (it) => !!it.amount_cents && it.currency && it.currency !== 'BRL' && !(Number(it.rate) > 0);

/** Totais da viagem em reais: reservas, gastos, o que falta pagar e o orçamento. */
export function tripTotals(trip, items) {
  const mine = items.filter((i) => i.trip_id === trip.id);
  const res = mine.filter((i) => i.kind === 'reserva' && i.amount_cents);
  const gastos = mine.filter((i) => i.kind === 'gasto' && i.amount_cents);
  const reservas = res.reduce((a, i) => a + toBRL(i), 0);
  const gasto = gastos.reduce((a, i) => a + toBRL(i), 0);
  const aPagar = res.filter((i) => !i.paid).reduce((a, i) => a + toBRL(i), 0);
  const total = reservas + gasto;
  const mala = mine.filter((i) => i.kind === 'mala');
  return {
    reservas, gasto, aPagar, total, semCotacao: [...res, ...gastos].filter(needsRate).length,
    budget: Number(trip.budget_cents) || 0, sobra: trip.budget_cents ? Number(trip.budget_cents) - total : null,
    mala: { feitos: mala.filter((i) => i.done).length, total: mala.length }
  };
}

/** Roteiro por dia, na ordem da hora. */
export function itinerary(trip, items) {
  const rot = items.filter((i) => i.trip_id === trip.id && (i.kind === 'roteiro' || (i.kind === 'reserva' && i.date)));
  return tripDays(trip).map((d) => ({
    date: d,
    items: rot.filter((i) => i.date === d).sort((a, b) => (a.time || '').localeCompare(b.time || '') || (a.position - b.position))
  }));
}

/**
 * Itens da viagem para a agenda: o dia da viagem (dia todo), roteiro e reservas com data,
 * e prazos (pagar a reserva, cancelar sem custo).
 */
export function tripAgendaItems(trips, items, from, to) {
  const out = [];
  for (const t of trips) {
    if (t.end_date < from || t.start_date > to) continue;
    for (let d = t.start_date > from ? t.start_date : from; d <= t.end_date && d <= to; d = addDaysISO(d, 1)) {
      const n = daysBetween(t.start_date, d) + 1; const tot = daysBetween(t.start_date, t.end_date) + 1;
      out.push({ key: `trip:${t.id}:${d}`, type: 'trip', trip: t, date: d, start: null, title: `✈️ ${t.name}`, sub: `dia ${n} de ${tot}` });
    }
  }
  const tripById = Object.fromEntries(trips.map((t) => [t.id, t]));
  for (const i of items) {
    const t = tripById[i.trip_id]; if (!t) continue;
    if ((i.kind === 'roteiro' || i.kind === 'reserva') && i.date && i.date >= from && i.date <= to) {
      const icon = i.kind === 'reserva' ? typeOf(RESERVA_TYPES, i.category).icon + ' ' : '';
      out.push({ key: `ti:${i.id}`, type: 'trip_item', item: i, trip: t, date: i.date, start: i.time || null, end: i.end_time || null, title: icon + i.title, location: i.location, sub: t.name });
    }
    if (i.kind === 'reserva' && !i.paid && i.pay_due && i.pay_due >= from && i.pay_due <= to) {
      out.push({ key: `tp:${i.id}`, type: 'trip_item', item: i, trip: t, date: i.pay_due, start: null, title: `Pagar: ${i.title}`, sub: t.name });
    }
    if (i.kind === 'reserva' && i.cancel_until && i.cancel_until >= from && i.cancel_until <= to) {
      out.push({ key: `tc:${i.id}`, type: 'trip_item', item: i, trip: t, date: i.cancel_until, start: null, title: `Último dia para cancelar grátis: ${i.title}`, sub: t.name });
    }
  }
  return out;
}

/* ------------------------------ hábitos ------------------------------ */
const weekday = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
export const habitDue = (h, iso) => h.active !== false && (h.days || [0, 1, 2, 3, 4, 5, 6]).includes(weekday(iso)) && (!h.created_at || iso >= String(h.created_at).slice(0, 10));

/** Dias seguidos cumpridos (só conta dias em que o hábito vale; hoje em aberto não quebra). */
export function habitStreak(h, logs, today) {
  const done = new Set(logs.filter((l) => l.habit_id === h.id).map((l) => l.date));
  let n = 0;
  for (let d = today, i = 0; i < 400; i++, d = addDaysISO(d, -1)) {
    if (!habitDue(h, d)) { if (h.created_at && d < String(h.created_at).slice(0, 10)) break; continue; }
    if (done.has(d)) n++;
    else if (d === today) continue;
    else break;
  }
  return n;
}

/** Quantos dos dias devidos nos últimos N dias foram cumpridos. */
export function habitRate(h, logs, today, days = 30) {
  const done = new Set(logs.filter((l) => l.habit_id === h.id).map((l) => l.date));
  let due = 0; let ok = 0;
  for (let i = 0; i < days; i++) { const d = addDaysISO(today, -i); if (habitDue(h, d)) { due++; if (done.has(d)) ok++; } }
  return { due, ok, pct: due ? Math.round((ok / due) * 100) : 0 };
}

/** Valor (centavos) na moeda indicada, no jeito brasileiro. */
export function moneyIn(cents, currency = 'BRL') {
  try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency || 'BRL' }).format((Number(cents) || 0) / 100); }
  catch { return `${currency} ${((Number(cents) || 0) / 100).toFixed(2)}`; }
}
