import { supabase } from './supabase';
import { toISO } from './dates';

const WEEK_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const pad = (n) => String(n).padStart(2, '0');

export const MAX_SECONDS = 180;

export function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const opts = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  return opts.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export async function sendCapture({ text, audio, mime, file, demands, cards = [] }) {
  if (!supabase) throw new Error('A captura inteligente precisa da conta conectada.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Faça login novamente.');
  const now = new Date();
  const body = {
    text: text || undefined,
    audio: audio || undefined,
    mime: mime || undefined,
    file: file || undefined,
    cards: cards.map((c) => ({ id: c.id, name: c.name })),
    today: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    nowLocal: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    weekday: WEEK_LONG[now.getDay()],
    demands: demands.map((d) => ({ id: d.id, name: d.name, description: d.description || '', keywords: d.keywords || [] }))
  };
  let r;
  try {
    r = await fetch('/api/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('Sem conexão. Verifique a internet e tente de novo.');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Não consegui processar agora. Tente de novo.');
  return j;
}

// Lembrete padrão para não deixar passar: no horário do prazo, ou às 9:00 do dia do prazo.
export function defaultReminder(item, now = new Date()) {
  if (item.remind_at) {
    const [d, t] = item.remind_at.split('T');
    return toISO(d, t);
  }
  if (!item.due_date) return null;
  const iso = toISO(item.due_date, item.due_time || '09:00');
  return new Date(iso) > now ? iso : null;
}

export function itemToTask(item, { transcript, source }) {
  return {
    title: item.title.trim(),
    demand_id: item.demand_id,
    kind: item.kind,
    notes: item.notes || null,
    due_at: item.due_date ? toISO(item.due_date, item.due_time || null) : null,
    due_all_day: !item.due_time,
    remind_at: item.reminderOff ? null : defaultReminder(item),
    source,
    raw_input: transcript || null
  };
}

/* ------------------------------ foto ou PDF ------------------------------ */
const MAX_SIDE = 1800;
export const MAX_PDF_BYTES = 3 * 1024 * 1024;

/** Foto → JPEG reduzido (lado maior até 1800 px), em base64. PDF vai como está. */
export async function prepareFile(file) {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_PDF_BYTES) throw new Error('PDF muito grande. Mande um de até 3 MB ou uma foto.');
    return { data: await blobToBase64(file), mime: 'application/pdf', preview: null };
  }
  if (!file.type.startsWith('image/')) throw new Error('Mande uma foto ou um PDF.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale); const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    return { data: await blobToBase64(blob), mime: 'image/jpeg', preview: URL.createObjectURL(blob) };
  } catch {
    throw new Error('Não consegui abrir esta imagem. Tente tirar a foto de novo.');
  } finally { URL.revokeObjectURL(url); }
}

/** Item financeiro sugerido pela IA → lançamento (gasto/receita) ou conta (a pagar/receber). */
export function finToRecord(f, { transcript, source }) {
  const today = new Date(); const pad2 = (n) => String(n).padStart(2, '0');
  const todayISO = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
  const date = f.date || todayISO;
  const notes = [f.items ? `Itens: ${f.items}` : null].filter(Boolean).join('\n') || null;
  if (f.tipo === 'gasto' || f.tipo === 'receita') {
    const kind = f.tipo === 'receita' ? 'entrada' : 'saida';
    const method = f.method === 'cartao' && kind === 'entrada' ? 'pix' : (f.method || 'pix');
    return {
      table: 'txs',
      row: {
        kind, amount_cents: f.amount_cents, description: f.descricao, category: f.category, date, method,
        card_id: method === 'cartao' ? f.card_id : null, installments: method === 'cartao' ? f.installments : null,
        paid: method === 'cartao' ? true : date <= todayISO, source, raw_input: transcript || null, notes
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
      due_date: f.monthly ? null : date, barcode: f.barcode, pix_code: f.pix, notes, source
    }
  };
}
