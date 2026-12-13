import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { useStore } from './store';

// Agenda: compromissos do app e calendários de fora (iPhone/iCloud, Google, Outlook).
// Mesmo jeito dos outros stores: muda na tela na hora e grava no Supabase; sem conta, fica no aparelho.

const Ctx = createContext(null);
export const useAgenda = () => useContext(Ctx);

const LOCAL_KEY = 'app.agenda.v1';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const clean = (row) => { const { user_id, ...rest } = row; return rest; };
const EVENT = { title: '', date: null, end_date: null, start_time: null, end_time: null, location: null, notes: null, repeat: '', until: null, exceptions: [], remind_min: null, demand_id: null, source: 'manual' };

export function AgendaProvider({ children }) {
  const { cloud, session, showToast } = useStore();
  const [events, setEvents] = useState([]);
  const [calendars, setCalendars] = useState([]);
  const [external, setExternal] = useState({ items: [], errors: [], range: null, loading: false });
  const [ready, setReady] = useState(false);
  const extReq = useRef(0);

  const fail = useCallback((err) => { console.error(err); showToast('Não consegui salvar. Verifique a conexão.'); }, [showToast]);

  useEffect(() => {
    if (cloud) return;
    try { const j = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); setEvents(j.events || []); } catch { /* */ }
    setReady(true);
  }, [cloud]);
  useEffect(() => {
    if (cloud || !ready) return;
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ events })); } catch { /* */ }
  }, [cloud, ready, events]);

  const fetchAll = useCallback(async () => {
    if (!cloud || !session) return;
    const [e, c] = await Promise.all([
      supabase.from('events').select('*').order('date'),
      supabase.from('calendars').select('*').order('created_at')
    ]);
    if (!e.error) setEvents(e.data);
    if (!c.error) setCalendars(c.data);
    setReady(true);
  }, [cloud, session]);

  useEffect(() => {
    if (!cloud) return;
    if (!session) { setEvents([]); setCalendars([]); return; }
    fetchAll();
    const onVis = () => { if (document.visibilityState === 'visible') fetchAll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [cloud, session, fetchAll]);

  /** Eventos dos calendários de fora no intervalo (lidos pelo servidor). */
  const loadExternal = useCallback(async (from, to, { force } = {}) => {
    if (!cloud || !session || !calendars.some((c) => c.active)) { setExternal({ items: [], errors: [], range: null, loading: false }); return; }
    const key = `${from}|${to}`;
    if (!force && external.range === key) return;
    const n = ++extReq.current;
    setExternal((x) => ({ ...x, loading: true }));
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch(`/api/calendars?from=${from}&to=${to}`, { headers: { Authorization: `Bearer ${data.session?.access_token}` } });
      const j = await r.json();
      if (n !== extReq.current) return;
      setExternal({ items: j.items || [], errors: j.errors || [], range: key, loading: false });
    } catch {
      if (n === extReq.current) setExternal((x) => ({ ...x, loading: false, errors: [{ name: 'Calendários', error: 'Sem conexão' }] }));
    }
  }, [cloud, session, calendars, external.range]);

  const addEvent = useCallback(async (ev) => {
    const row = { id: uid(), created_at: new Date().toISOString(), ...EVENT, ...ev };
    setEvents((p) => [...p, row]);
    if (cloud) {
      const { error } = await supabase.from('events').insert(clean(row));
      if (error) { setEvents((p) => p.filter((x) => x.id !== row.id)); fail(error); }
    }
    return row;
  }, [cloud, fail]);

  const updateEvent = useCallback(async (id, patch) => {
    let before;
    setEvents((p) => p.map((x) => (x.id === id ? ((before = x), { ...x, ...patch }) : x)));
    if (cloud) {
      const { error } = await supabase.from('events').update(patch).eq('id', id);
      if (error) { setEvents((p) => p.map((x) => (x.id === id && before ? before : x))); fail(error); }
    }
  }, [cloud, fail]);

  const deleteEvent = useCallback(async (ev) => {
    setEvents((p) => p.filter((x) => x.id !== ev.id));
    const restore = async () => {
      setEvents((p) => [...p, ev]);
      if (cloud) { const { error } = await supabase.from('events').upsert(clean(ev)); if (error) fail(error); }
    };
    showToast('Compromisso excluído', { label: 'Desfazer', fn: restore });
    if (cloud) { const { error } = await supabase.from('events').delete().eq('id', ev.id); if (error) { restore(); fail(error); } }
  }, [cloud, fail, showToast]);

  /** Tira só um dia de um compromisso que se repete. */
  const skipOccurrence = useCallback((ev, day) => {
    updateEvent(ev.id, { exceptions: [...(ev.exceptions || []), day] });
    showToast('Removido só deste dia', { label: 'Desfazer', fn: () => updateEvent(ev.id, { exceptions: ev.exceptions || [] }) });
  }, [updateEvent, showToast]);

  const addCalendar = useCallback(async (c) => {
    const { data, error } = await supabase.from('calendars').insert({ name: c.name, url: c.url, color: c.color || '#5B9CFF' }).select('*').single();
    if (error) { fail(error); return null; }
    setCalendars((p) => [...p, data]); setExternal((x) => ({ ...x, range: null }));
    return data;
  }, [fail]);
  const removeCalendar = useCallback(async (c) => {
    setCalendars((p) => p.filter((x) => x.id !== c.id)); setExternal((x) => ({ ...x, range: null }));
    const { error } = await supabase.from('calendars').delete().eq('id', c.id);
    if (error) fail(error);
  }, [fail]);

  const value = {
    ready, events, calendars, external, loadExternal,
    addEvent, updateEvent, deleteEvent, skipOccurrence, addCalendar, removeCalendar, refresh: fetchAll
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
