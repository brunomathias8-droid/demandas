// POST /api/notify — chamado a cada minuto pelo agendador do Supabase.
// Envia lembretes vencidos e o resumo da manhã.
import { adminClient, localParts, sendToUser, summarize, vapidKeys, zonedToISO } from './_lib/server.js';
import { expandEvents } from '../src/lib/agenda.js';
import { addDaysISO } from '../src/lib/fin.js';
import { daysBetween, money, upcomingBills } from '../src/lib/fin.js';

/** Aviso antes dos compromissos (remind_min minutos antes do início). */
async function eventAlerts(db, keys, uid, subs, tz, now) {
  const { data: evs, error } = await db.from('events').select('*').eq('user_id', uid).not('remind_min', 'is', null).not('start_time', 'is', null);
  if (error || !evs?.length) return 0;
  const today = localParts(now, tz).date;
  const due = [];
  for (const o of expandEvents(evs, addDaysISO(today, -1), addDaysISO(today, 2))) {
    const start = new Date(zonedToISO(o.date, o.start, tz));
    const at = new Date(+start - (o.event.remind_min || 0) * 60000);
    if (now >= at && now - at < 30 * 60000 && now <= start) due.push({ o, start, key: `event:${o.event.id}:${o.date}` });
  }
  if (!due.length) return 0;
  const { data: sent } = await db.from('fin_alerts_sent').select('key').eq('user_id', uid).in('key', due.map((x) => x.key));
  const done = new Set((sent || []).map((x) => x.key));
  let n = 0;
  for (const x of due.filter((d) => !done.has(d.key))) {
    const mins = Math.round((x.start - now) / 60000);
    const when = mins <= 1 ? 'agora' : mins < 60 ? `em ${mins} min` : mins < 1440 ? `às ${x.o.start}` : `amanhã às ${x.o.start}`;
    await sendToUser(db, keys, subs, { title: x.o.title, body: `${when}${x.o.location ? ` · ${x.o.location}` : ''}`, tag: x.key, url: '/?tab=agenda' });
    await db.from('fin_alerts_sent').upsert({ user_id: uid, key: x.key }, { onConflict: 'user_id,key', ignoreDuplicates: true });
    n++;
  }
  return n;
}

/** Contas que vencem em 3 dias, amanhã, hoje e as atrasadas (uma vez cada). Uma notificação por dia, no horário escolhido. */
async function billAlerts(db, keys, uid, subs, prof, local) {
  const [b, c, t, sent] = await Promise.all([
    db.from('fin_bills').select('*').eq('user_id', uid).eq('active', true),
    db.from('fin_cards').select('*').eq('user_id', uid).eq('active', true),
    db.from('fin_transactions').select('id,date,kind,amount_cents,method,card_id,bill_id,ref_month,paid,category,description').eq('user_id', uid),
    db.from('fin_alerts_sent').select('key').eq('user_id', uid).gte('sent_at', new Date(Date.now() - 70 * 864e5).toISOString())
  ]);
  if (b.error || c.error || t.error) return 0; // financeiro ainda não instalado
  const done = new Set((sent.data || []).map((x) => x.key));
  const items = upcomingBills({ bills: b.data, cards: c.data, txs: t.data }, local.date, 3).filter((x) => !x.auto);
  const due = [];
  for (const x of items) {
    const n = daysBetween(local.date, x.due);
    const stage = n < 0 ? 'late' : n === 0 ? 'd0' : n === 1 ? 'd1' : n === 3 ? 'd3' : null;
    if (!stage) continue;
    const key = `${x.key}:${stage}`;
    if (!done.has(key)) due.push({ ...x, n, key });
  }
  if (!due.length) return 0;
  const when = (n) => (n < 0 ? 'atrasada' : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);
  const line = (x) => `${x.name} ${money(x.left ?? x.amount)} (${when(x.n)})`;
  const late = due.filter((x) => x.n < 0).length; const today = due.filter((x) => x.n === 0).length;
  const title = late ? `${late} ${late === 1 ? 'conta atrasada' : 'contas atrasadas'}` : today ? `${today === 1 ? 'Conta vence' : `${today} contas vencem`} hoje` : 'Contas a vencer';
  const sentN = await sendToUser(db, keys, subs, { title, body: due.slice(0, 5).map(line).join(' · '), tag: 'contas', url: '/?tab=financas' });
  await db.from('fin_alerts_sent').upsert(due.map((x) => ({ user_id: uid, key: x.key })), { onConflict: 'user_id,key', ignoreDuplicates: true });
  return sentN ? due.length : 0;
}

const hhmm = (d, tz) => localParts(d, tz).time.replace(/^0/, '');

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  let db;
  try { db = adminClient(); } catch { return res.status(500).json({ error: 'config' }); }

  // Autorização: segredo gerado no banco (app_secrets.cron_secret)
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const { data: sec } = await db.from('app_secrets').select('value').eq('key', 'cron_secret').maybeSingle();
  if (!sec?.value || token !== sec.value) return res.status(401).json({ error: 'unauthorized' });

  const now = new Date();
  const keys = await vapidKeys(db);
  const { data: subsAll } = await db.from('push_subscriptions').select('*');
  if (!subsAll?.length) return res.status(200).json({ ok: true, users: 0 });

  const subsByUser = {};
  for (const s of subsAll) (subsByUser[s.user_id] ||= []).push(s);
  const userIds = Object.keys(subsByUser);

  const [{ data: profiles }, { data: demands }, { data: openTasks }] = await Promise.all([
    db.from('profiles').select('*').in('user_id', userIds),
    db.from('demands').select('id,name,user_id').in('user_id', userIds),
    db.from('tasks').select('id,user_id,demand_id,title,status,due_at,due_all_day,remind_at,reminded_at').in('user_id', userIds).eq('status', 'open')
  ]);
  const profileOf = Object.fromEntries((profiles || []).map((p) => [p.user_id, p]));
  const demandName = Object.fromEntries((demands || []).map((d) => [d.id, d.name]));
  const tasksByUser = {};
  for (const t of openTasks || []) (tasksByUser[t.user_id] ||= []).push(t);

  let reminders = 0; let mornings = 0; let bills = 0; let events = 0;
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);

  for (const uid of userIds) {
    const prof = profileOf[uid] || { tz: 'America/Fortaleza', morning_enabled: true, morning_time: '07:30' };
    const tz = prof.tz || 'America/Fortaleza';
    const tasks = tasksByUser[uid] || [];
    const sum = summarize(tasks, tz, now);
    const badge = sum.late + sum.today;

    // 1) Lembretes vencidos (até 24 h de atraso), ainda não enviados para este horário
    const due = tasks.filter((t) => t.remind_at
      && new Date(t.remind_at) <= now && new Date(t.remind_at) > dayAgo
      && (!t.reminded_at || new Date(t.reminded_at) < new Date(t.remind_at)));
    for (const t of due) {
      const when = t.due_at && !t.due_all_day ? ` · ${hhmm(new Date(t.due_at), tz)}` : '';
      const sent = await sendToUser(db, keys, subsByUser[uid], {
        title: `${demandName[t.demand_id] || 'Lembrete'}${when}`,
        body: t.title,
        tag: `task-${t.id}`,
        url: `/?task=${t.id}`,
        badge
      });
      await db.from('tasks').update({ reminded_at: now.toISOString() }).eq('id', t.id);
      if (sent) reminders++;
    }

    // 2) Compromissos que vão começar
    try { events += await eventAlerts(db, keys, uid, subsByUser[uid], tz, now); } catch (e) { console.error('agenda', e); }

    // 2b) Contas a vencer, uma vez por dia
    const nowLocal = localParts(now, tz);
    if (nowLocal.time >= (prof.bills_alert_time || '09:00') && prof.last_bills_on !== nowLocal.date) {
      try { bills += await billAlerts(db, keys, uid, subsByUser[uid], prof, nowLocal); } catch (e) { console.error('contas', e); }
      await db.from('profiles').upsert({ user_id: uid, tz, last_bills_on: nowLocal.date }, { onConflict: 'user_id' });
    }

    // 3) Resumo da manhã, uma vez por dia no horário escolhido
    const local = localParts(now, tz);
    if (prof.morning_enabled !== false && local.time >= (prof.morning_time || '07:30')
      && prof.last_morning_on !== local.date && (sum.late || sum.today)) {
      const parts = [];
      if (sum.today) parts.push(`${sum.today} para hoje`);
      if (sum.late) parts.push(`${sum.late} ${sum.late === 1 ? 'atrasada' : 'atrasadas'}`);
      const first = sum.first ? ` Comece por: ${sum.first.title}` : '';
      await sendToUser(db, keys, subsByUser[uid], {
        title: 'Seu dia',
        body: `${parts.join(', ')}.${first}`,
        tag: 'resumo-manha', url: '/', badge
      });
      await db.from('profiles').upsert({ user_id: uid, tz, last_morning_on: local.date }, { onConflict: 'user_id' });
      mornings++;
    } else if (prof.morning_enabled !== false && local.time >= (prof.morning_time || '07:30') && prof.last_morning_on !== local.date) {
      // nada para hoje: marca o dia para não verificar de novo
      await db.from('profiles').upsert({ user_id: uid, tz, last_morning_on: local.date }, { onConflict: 'user_id' });
    }
  }

  return res.status(200).json({ ok: true, users: userIds.length, reminders, mornings, bills, events });
}
