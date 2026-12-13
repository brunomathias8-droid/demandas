// Agenda: só cálculo. Compromissos guardam data (AAAA-MM-DD) e hora (HH:MM) no relógio da pessoa.
import { addDaysISO, addMonths, dayOfMonth, daysBetween, monthOf } from './fin.js';

export const REPEATS = [['', 'Não repete'], ['dia', 'Todo dia'], ['semana', 'Toda semana'], ['mes', 'Todo mês'], ['ano', 'Todo ano']];

/** Dias de início de cada ocorrência que toca o intervalo [from, to]. */
export function occurrences(ev, from, to) {
  const span = ev.end_date && ev.end_date > ev.date ? daysBetween(ev.date, ev.end_date) : 0;
  const exc = new Set(ev.exceptions || []);
  const out = [];
  const add = (d) => { if (!exc.has(d) && addDaysISO(d, span) >= from && d <= to && (!ev.until || d <= ev.until)) out.push(d); };
  if (!ev.repeat) { add(ev.date); return out; }
  const day = Number(ev.date.slice(8, 10));
  if (ev.repeat === 'dia' || ev.repeat === 'semana') {
    const step = ev.repeat === 'dia' ? 1 : 7;
    let d = ev.date;
    const start = addDaysISO(from, -span);
    if (d < start) { const n = Math.floor(daysBetween(d, start) / step); d = addDaysISO(d, n * step); }
    for (let i = 0; d <= to && i < 1000; i++, d = addDaysISO(d, step)) add(d);
    return out;
  }
  const stepM = ev.repeat === 'mes' ? 1 : 12;
  let ref = monthOf(ev.date);
  const fromRef = monthOf(addDaysISO(from, -span));
  if (ref < fromRef) {
    const diff = (+fromRef.slice(0, 4) - +ref.slice(0, 4)) * 12 + (+fromRef.slice(5, 7) - +ref.slice(5, 7));
    ref = addMonths(ref, Math.floor(diff / stepM) * stepM);
  }
  for (let i = 0; i < 600; i++, ref = addMonths(ref, stepM)) {
    const d = dayOfMonth(ref, day);
    if (d > to) break;
    if (d >= ev.date) add(d);
  }
  return out;
}

/** Ocorrências de vários compromissos no intervalo, já com data e ordem. */
export function expandEvents(events, from, to) {
  return events.flatMap((ev) => occurrences(ev, from, to).map((d) => ({
    key: `ev:${ev.id}:${d}`, type: 'event', event: ev, date: d,
    end_date: ev.end_date && ev.end_date > ev.date ? addDaysISO(d, daysBetween(ev.date, ev.end_date)) : d,
    start: ev.start_time || null, end: ev.end_time || null, title: ev.title, location: ev.location || null
  })));
}

const byTime = (a, b) => (a.date.localeCompare(b.date)) || ((a.start || '') === (b.start || '') ? a.title.localeCompare(b.title) : !a.start ? -1 : !b.start ? 1 : a.start.localeCompare(b.start));

/**
 * Junta tudo por dia: compromissos do app, eventos do iPhone, tarefas com prazo e contas.
 * Cada item: { key, type: 'event' | 'external' | 'task' | 'bill', date, start, title, … }.
 */
export function agendaDays(from, to, { events = [], external = [], tasks = [], bills = [], extra = [] }) {
  const items = [
    ...expandEvents(events, from, to),
    ...external.filter((e) => e.date <= to && (e.end_date || e.date) >= from),
    ...tasks, ...bills, ...extra
  ];
  const days = new Map();
  for (let d = from; d <= to; d = addDaysISO(d, 1)) days.set(d, []);
  for (const it of items) {
    // evento de vários dias aparece em cada dia
    const last = it.end_date && it.end_date > it.date ? it.end_date : it.date;
    for (let d = it.date < from ? from : it.date; d <= last && d <= to; d = addDaysISO(d, 1)) days.get(d)?.push(it);
  }
  for (const list of days.values()) list.sort(byTime);
  return [...days.entries()].map(([date, list]) => ({ date, items: list }));
}

/** Minutos de "HH:MM". */
export const minutes = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || ''); return m ? +m[1] * 60 + +m[2] : null; };
