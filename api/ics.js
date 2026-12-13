// GET /api/ics?t=<código> — calendário de vencimentos para assinar no iPhone (Ajustes › Calendário › Contas › Adicionar conta › Outra › Calendário assinado).
// Só leitura. O código fica em profiles.calendar_token e pode ser trocado no app a qualquer momento.
import { adminClient, localParts } from './_lib/server.js';
import { addMonths, money, monthAgenda, monthOf } from '../src/lib/fin.js';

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
  const [b, c, t] = await Promise.all([
    db.from('fin_bills').select('*').eq('user_id', uid).eq('active', true),
    db.from('fin_cards').select('*').eq('user_id', uid).eq('active', true),
    db.from('fin_transactions').select('id,date,kind,amount_cents,method,card_id,bill_id,ref_month,paid,category,description').eq('user_id', uid)
  ]);
  const data = { bills: b.data || [], cards: c.data || [], txs: t.data || [] };
  const today = localParts(new Date(), prof.tz || 'America/Fortaleza').date;
  const ref0 = monthOf(today);
  const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//App unico//Contas//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Contas', 'X-WR-TIMEZONE:America/Sao_Paulo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'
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
  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(lines.map(fold).join('\r\n'));
}
