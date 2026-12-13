// Leitura de calendários .ics (iCloud, Google, Outlook): abre repetições e converte para o fuso da pessoa.
import ical from 'node-ical';
import { localParts } from './server.js';

// As repetições do node-ical dependem do fuso do servidor: fixa em UTC (padrão da Vercel)
process.env.TZ = 'UTC';
const DAY = 864e5;
export const toHttps = (url) => String(url || '').trim().replace(/^webcals?:\/\//i, 'https://');
/** Datas "dia todo" do ICS vêm como meia-noite; pega o dia sem mexer no fuso. */
const dateOnly = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function occurrencesOf(ev, fromD, toD) {
  const dur = ev.end && ev.start ? ev.end - ev.start : 0;
  if (!ev.rrule) return ev.start <= toD && new Date(+ev.start + dur) >= fromD ? [{ start: ev.start, ev }] : [];
  const out = [];
  const exd = new Set(Object.values(ev.exdate || {}).map((d) => new Date(d).toISOString().slice(0, 10)));
  for (const d of ev.rrule.between(new Date(+fromD - dur - DAY), new Date(+toD + DAY), true).slice(0, 400)) {
    const key = d.toISOString().slice(0, 10);
    const override = ev.recurrences?.[key];
    if (override) { out.push({ start: override.start, ev: override }); continue; }
    if (exd.has(key)) continue;
    out.push({ start: new Date(d), ev });
  }
  return out;
}


/** Texto .ics → itens da agenda entre from e to (AAAA-MM-DD). */
export function parseCalendar(text, from, to, tz, cal = { id: 'c', name: 'Calendário', color: '#5B9CFF' }) {
  const fromD = new Date(`${from}T00:00:00Z`); const toD = new Date(+new Date(`${to}T23:59:59Z`) + DAY);
  const data = ical.sync.parseICS(text);
  const items = [];
  for (const ev of Object.values(data)) {
    if (ev.type !== 'VEVENT' || !ev.start) continue;
    const allDay = ev.datetype === 'date' || !!ev.start.dateOnly;
    for (const o of occurrencesOf(ev, fromD, toD)) {
      const e = o.ev; const s = new Date(o.start); const dur = ev.end ? ev.end - ev.start : 0; const end = new Date(+s + dur);
      let date; let endDate; let start = null; let finish = null;
      if (allDay) { date = dateOnly(s); endDate = dur > DAY ? dateOnly(new Date(+end - DAY)) : date; }
      else {
        const p1 = localParts(s, tz); const p2 = localParts(end, tz);
        date = p1.date; endDate = p2.date > p1.date ? p2.date : p1.date; start = p1.time; finish = p2.time;
      }
      if (endDate < from || date > to) continue;
      items.push({
        key: `x:${cal.id}:${e.uid || ev.uid}:${date}:${start || ''}`, type: 'external', calendar: cal.name, color: cal.color,
        title: String(e.summary?.val ?? e.summary ?? 'Sem título').slice(0, 200), date, end_date: endDate, start, end: finish,
        location: e.location ? String(e.location?.val ?? e.location).slice(0, 200) : null
      });
    }
  }
  return items;
}
