// GET /api/ics?t=<código> — compromissos do app, tarefas com prazo e vencimentos para assinar no iPhone (Ajustes › Calendário › Contas › Adicionar conta › Outra › Calendário assinado).
// Só leitura. O código fica em profiles.calendar_token e pode ser trocado no app a qualquer momento.
import { adminClient, localParts } from './_lib/server.js';
import { addDaysISO, addMonths, money, monthAgenda, monthOf } from '../src/lib/fin.js';
import { expandEvents, minutes } from '../src/lib/agenda.js';
import { tripAgendaItems } from '../src/lib/casa.js';

const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const ymd = (iso) => iso.replace(/-/g, '');
const nextDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + 1)); return t.toISOString().slice(0, 10); };
/** Linhas com mais de 75 bytes são dobradas, como pede o padrão. */
const fold = (line) => {
  const out = []; let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = ' '; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
};

export default async function handler(req, res) {
  const token = String(req.query?.t || '').trim();
  if (token.length < 20) return res.status(404).send('Não encontrado');
  let db;
  try { db = adminClient(); } catch { return res.status(500).send('config'); }
  const { data: prof } = await db.from('profiles').select('user_id,tz').eq('calendar_token', token).maybeSingle();
  if (!prof) return res.status(404).send('Não encontrado');
  const uid = prof.user_id;
  const [b, c, t, ev, tk, tr, ti] = await Promise.all([
    db.from('fin_bills').select('*').eq('user_id', uid).eq('active', true),
    db.from('fin_cards').select('*').eq('user_id', uid).eq('active', true),
    db.from('fin_transactions').select('id,date,kind,amount_cents,method,card_id,bill_id,ref_month,paid,category,description').eq('user_id', uid),
    db.from('events').select('*').eq('user_id', uid),
    db.from('tasks').select('id,title,due_at,due_all_day,notes').eq('user_id', uid).eq('status', 'open').not('due_at', 'is', null),
    db.from('trips').select('*').eq('user_id', uid),
    db.from('trip_items').select('*').eq('user_id', uid).in('kind', ['roteiro', 'reserva'])
  ]);
  const tz = prof.tz || 'America/Fortaleza';
  const data = { bills: b.data || [], cards: c.data || [], txs: t.data || [] };
  const today = localParts(new Date(), tz).date;
  const ref0 = monthOf(today);
  const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//App unico//Agenda//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Agenda e contas', `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'
  ];
  for (let i = -1; i <= 3; i++) {
    for (const x of monthAgenda(addMonths(ref0, i), data, today)) {
      if (x.type === 'bill' && x.method === 'cartao') continue; // já está na fatura
      const paid = x.status === 'pago';
      const summary = `${paid ? '✓ ' : ''}${x.income ? 'Receber' : 'Pagar'}: ${x.name} ${money(x.left ?? x.amount)}`;
      const desc = [x.bill?.barcode ? `Código: ${x.bill.barcode}` : '', x.bill?.pix_code ? `Pix: ${x.bill.pix_code}` : '', paid ? 'Pago.' : ''].filter(Boolean).join('\n');
      lines.push('BEGIN:VEVENT', `UID:${x.key.replace(/:/g, '-')}@app-unico`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd(x.due)}`, `DTEND;VALUE=DATE:${ymd(nextDay(x.due))}`,
        `SUMMARY:${esc(summary)}`, 'TRANSP:TRANSPARENT');
      if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
      lines.push('END:VEVENT');
    }
  }
  // Compromissos criados no app
  const dt = (d, hm) => `${ymd(d)}T${hm.replace(':', '')}00`;
  const plus = (hm, add) => { const m = (minutes(hm) || 0) + add; return { day: Math.floor(m / 1440), hm: `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }; };
  for (const o of expandEvents(ev.data || [], addDaysISO(today, -60), addDaysISO(today, 365))) {
    const e = o.event;
    lines.push('BEGIN:VEVENT', `UID:${o.key.replace(/:/g, '-')}@app-unico`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(e.title)}`);
    if (o.start) {
      const endHm = o.end && o.end > o.start ? { day: 0, hm: o.end } : plus(o.start, 60);
      const endDay = o.end_date !== o.date ? o.end_date : addDaysISO(o.date, endHm.day);
      lines.push(`DTSTART;TZID=${tz}:${dt(o.date, o.start)}`, `DTEND;TZID=${tz}:${dt(endDay, endHm.hm)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${ymd(o.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(o.end_date))}`);
    }
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    if (e.remind_min !== null && e.remind_min !== undefined && o.start) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.remind_min}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  // Tarefas abertas com prazo
  for (const k of tk.data || []) {
    const p = localParts(new Date(k.due_at), tz);
    lines.push('BEGIN:VEVENT', `UID:task-${k.id}@app-unico`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(`☐ ${k.title}`)}`, 'TRANSP:TRANSPARENT');
    if (k.due_all_day) lines.push(`DTSTART;VALUE=DATE:${ymd(p.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(p.date))}`);
    else { const e2 = plus(p.time, 30); lines.push(`DTSTART;TZID=${tz}:${dt(p.date, p.time)}`, `DTEND;TZID=${tz}:${dt(addDaysISO(p.date, e2.day), e2.hm)}`); }
    if (k.notes) lines.push(`DESCRIPTION:${esc(k.notes)}`);
    lines.push('END:VEVENT');
  }
  // Viagens: a viagem inteira como um evento de dia todo, e o roteiro, as reservas e os prazos delas
  const trips = tr.data || [];
  for (const v of trips) {
    if (v.end_date < addDaysISO(today, -60)) continue;
    lines.push('BEGIN:VEVENT', `UID:trip-${v.id}@app-unico`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(`✈️ ${v.name}`)}`, 'TRANSP:TRANSPARENT',
      `DTSTART;VALUE=DATE:${ymd(v.start_date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(v.end_date))}`);
    if (v.destination) lines.push(`LOCATION:${esc(v.destination)}`);
    lines.push('END:VEVENT');
  }
  for (const x of tripAgendaItems(trips, ti.data || [], addDaysISO(today, -60), addDaysISO(today, 365))) {
    if (x.type !== 'trip_item') continue;
    lines.push('BEGIN:VEVENT', `UID:${x.key.replace(/:/g, '-')}@app-unico`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(x.title)}`);
    if (x.start) { const e2 = x.end && minutes(x.end) > minutes(x.start) ? { day: 0, hm: x.end } : plus(x.start, 60); lines.push(`DTSTART;TZID=${tz}:${dt(x.date, x.start)}`, `DTEND;TZID=${tz}:${dt(addDaysISO(x.date, e2.day), e2.hm)}`); }
    else lines.push(`DTSTART;VALUE=DATE:${ymd(x.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(x.date))}`, 'TRANSP:TRANSPARENT');
    if (x.location) lines.push(`LOCATION:${esc(x.location)}`);
    const desc = [x.sub, x.item.code ? `Código: ${x.item.code}` : null, x.item.notes].filter(Boolean).join('\n');
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(lines.map(fold).join('\r\n'));
}
