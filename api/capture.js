// POST /api/capture
// Recebe texto, áudio ou um arquivo (foto de nota, boleto, PDF) do app.
// Transcreve o áudio e separa em tarefas (por demanda) e movimentos financeiros (gastos, receitas, contas).
import { getUser } from './_lib/server.js';
import { MAX_TEXT, classifyAll, friendly, transcribe } from './_lib/ai.js';


const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  try {
    const user = await getUser(req);
    if (!user?.id) return res.status(401).json({ error: 'Faça login novamente.' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const demands = list(body.demands, 50).map((d) => ({
      id: String(d.id), name: String(d.name || '').slice(0, 60),
      description: String(d.description || '').slice(0, 300),
      keywords: list(d.keywords, 30).map((k) => String(k).slice(0, 40))
    }));
    const cards = list(body.cards, 20).map((c) => ({ id: String(c.id), name: String(c.name || '').slice(0, 60) }));
    const file = body.file && typeof body.file.data === 'string' ? { data: body.file.data, mime: String(body.file.mime || '') } : null;

    let transcript = typeof body.text === 'string' ? body.text.trim() : '';
    if (!transcript && body.audio) transcript = await transcribe(body.audio, body.mime);
    if (!transcript && !file) return res.status(200).json({ transcript: '', items: [], fin: [], events: [] });
    transcript = transcript.slice(0, MAX_TEXT);

    const nowLocal = String(body.nowLocal || '').slice(0, 40) || new Date().toISOString();
    const weekday = String(body.weekday || '').slice(0, 20);
    const todayISO = /^\d{4}-\d{2}-\d{2}$/.test(body.today || '') ? body.today : new Date().toISOString().slice(0, 10);
    try {
      const { items, fin, events } = await classifyAll({ text: transcript, file, demands, cards, nowLocal, weekday, todayISO });
      return res.status(200).json({ transcript, items, fin, events });
    } catch (e) {
      console.error('classify', e);
      return res.status(200).json({ transcript, items: [], fin: [], events: [], error: friendly(e) });
    }
  } catch (e) {
    console.error(e);
    return res.status(e.code === 'too_big' ? 413 : 500).json({ error: friendly(e) });
  }
}
