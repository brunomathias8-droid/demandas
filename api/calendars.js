// GET /api/calendars?from=AAAA-MM-DD&to=AAAA-MM-DD — eventos dos calendários de fora (iCloud, Google, Outlook) no intervalo.
// O app manda o login (Bearer). O servidor busca cada endereço .ics, abre as repetições e devolve no fuso da pessoa.
import { adminClient, getUser, localParts } from './_lib/server.js';
import { parseCalendar, toHttps } from './_lib/ics.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function handler(req, res) {
  try {
    const user = await getUser(req);
    if (!user?.id) return res.status(401).json({ error: 'Faça login novamente.' });
    const url = new URL(req.url, 'http://x');
    const from = url.searchParams.get('from'); const to = url.searchParams.get('to');
    if (!DATE.test(from || '') || !DATE.test(to || '') || to < from) return res.status(400).json({ error: 'Intervalo inválido.' });
    const db = adminClient();
    const [{ data: cals }, { data: prof }] = await Promise.all([
      db.from('calendars').select('*').eq('user_id', user.id).eq('active', true),
      db.from('profiles').select('tz').eq('user_id', user.id).maybeSingle()
    ]);
    const tz = prof?.tz || 'America/Fortaleza';
    const items = []; const errors = [];
    await Promise.all((cals || []).map(async (c) => {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
        const r = await fetch(toHttps(c.url), { signal: ctl.signal, headers: { 'User-Agent': 'app-agenda/1.0' } }).finally(() => clearTimeout(t));
        if (!r.ok) throw new Error(`O endereço respondeu ${r.status}`);
        const text = await r.text();
        if (!text.includes('BEGIN:VCALENDAR')) throw new Error('O endereço não é um calendário (.ics)');
        items.push(...parseCalendar(text, from, to, tz, c));
        await db.from('calendars').update({ last_ok: new Date().toISOString(), last_error: null }).eq('id', c.id);
      } catch (e) {
        const msg = e.name === 'AbortError' ? 'O calendário demorou para responder' : e.message;
        errors.push({ id: c.id, name: c.name, error: msg });
        await db.from('calendars').update({ last_error: String(msg).slice(0, 200) }).eq('id', c.id);
      }
    }));
    res.setHeader('Cache-Control', 'private, max-age=120');
    return res.status(200).json({ items, errors, tz, today: localParts(new Date(), tz).date });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Não consegui ler os calendários agora.' });
  }
}
