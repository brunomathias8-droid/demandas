import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useStore } from './store';

// Viagens, compras da casa e hábitos. Mesmo jeito dos outros stores: muda na tela na hora e grava no Supabase;
// sem conta, fica no aparelho.

const Ctx = createContext(null);
export const useCasa = () => useContext(Ctx);

const LOCAL_KEY = 'app.casa.v1';
const TABLES = { trips: 'trips', items: 'trip_items', shopping: 'shopping', habits: 'habits' };
const EMPTY = { trips: [], items: [], shopping: [], habits: [], logs: [] };
const DEFAULTS = {
  trips: { destination: null, currency: 'BRL', budget_cents: null, notes: null },
  items: { date: null, time: null, end_date: null, end_time: null, category: null, code: null, location: null, amount_cents: null, currency: null, rate: null, paid: false, pay_due: null, cancel_until: null, done: false, position: 0, tx_id: null, notes: null },
  shopping: { qty: null, list: 'mercado', done: false, done_at: null },
  habits: { icon: null, days: [0, 1, 2, 3, 4, 5, 6], active: true, position: 0 }
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const clean = (row) => { const { user_id, ...rest } = row; return rest; };

export function CasaProvider({ children }) {
  const { cloud, session, showToast } = useStore();
  const [data, setData] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const fail = useCallback((err) => { console.error(err); showToast('Não consegui salvar. Verifique a conexão.'); }, [showToast]);

  useEffect(() => {
    if (cloud) return;
    try { const j = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); setData({ ...EMPTY, ...j }); } catch { /* */ }
    setReady(true);
  }, [cloud]);
  useEffect(() => {
    if (cloud || !ready) return;
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch { /* sem espaço */ }
  }, [cloud, ready, data]);

  const fetchAll = useCallback(async () => {
    if (!cloud || !session) return;
    const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
    const [t, i, s, h, l] = await Promise.all([
      supabase.from('trips').select('*').order('start_date'),
      supabase.from('trip_items').select('*').order('position'),
      supabase.from('shopping').select('*').order('created_at'),
      supabase.from('habits').select('*').order('position'),
      supabase.from('habit_logs').select('habit_id,date').gte('date', since)
    ]);
    const err = [t, i, s, h, l].find((r) => r.error);
    if (err) { console.error(err.error); return; } // tabelas ainda não criadas (SQL 007): fica vazio
    setData({ trips: t.data, items: i.data, shopping: s.data, habits: h.data, logs: l.data });
    setReady(true);
  }, [cloud, session]);

  useEffect(() => {
    if (!cloud) return;
    if (!session) { setData(EMPTY); return; }
    fetchAll();
    const onVis = () => { if (document.visibilityState === 'visible') fetchAll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [cloud, session, fetchAll]);

  const insert = useCallback(async (kind, rows) => {
    const list = rows.map((r) => ({ id: uid(), created_at: new Date().toISOString(), ...DEFAULTS[kind], ...r }));
    setData((d) => ({ ...d, [kind]: [...d[kind], ...list] }));
    if (cloud) {
      const { error } = await supabase.from(TABLES[kind]).insert(list.map(clean));
      if (error) { const ids = new Set(list.map((x) => x.id)); setData((d) => ({ ...d, [kind]: d[kind].filter((x) => !ids.has(x.id)) })); fail(error); return []; }
    }
    return list;
  }, [cloud, fail]);

  const update = useCallback(async (kind, id, patch) => {
    let before;
    setData((d) => ({ ...d, [kind]: d[kind].map((x) => (x.id === id ? ((before = x), { ...x, ...patch }) : x)) }));
    if (cloud) {
      const { error } = await supabase.from(TABLES[kind]).update(patch).eq('id', id);
      if (error) { setData((d) => ({ ...d, [kind]: d[kind].map((x) => (x.id === id && before ? before : x)) })); fail(error); }
    }
  }, [cloud, fail]);

  const remove = useCallback(async (kind, rows, label) => {
    const ids = new Set(rows.map((r) => r.id));
    // excluir a viagem leva junto os itens dela
    const kids = kind === 'trips' ? data.items.filter((x) => ids.has(x.trip_id)) : [];
    setData((d) => ({ ...d, [kind]: d[kind].filter((x) => !ids.has(x.id)), items: kind === 'trips' ? d.items.filter((x) => !ids.has(x.trip_id)) : d.items }));
    const restore = async () => {
      setData((d) => ({ ...d, [kind]: [...d[kind], ...rows], items: kind === 'trips' ? [...d.items, ...kids] : d.items }));
      if (cloud) {
        const { error } = await supabase.from(TABLES[kind]).upsert(rows.map(clean));
        if (!error && kids.length) await supabase.from('trip_items').upsert(kids.map(clean));
        if (error) fail(error);
      }
    };
    if (label) showToast(label, { label: 'Desfazer', fn: restore });
    if (cloud) {
      const { error } = await supabase.from(TABLES[kind]).delete().in('id', [...ids]);
      if (error) { restore(); fail(error); }
    }
  }, [cloud, fail, showToast, data.items]);

  /** Marca ou desmarca o hábito num dia. */
  const toggleHabit = useCallback(async (habit, date) => {
    const on = data.logs.some((l) => l.habit_id === habit.id && l.date === date);
    setData((d) => ({ ...d, logs: on ? d.logs.filter((l) => !(l.habit_id === habit.id && l.date === date)) : [...d.logs, { habit_id: habit.id, date }] }));
    if (cloud) {
      const q = on
        ? supabase.from('habit_logs').delete().eq('habit_id', habit.id).eq('date', date)
        : supabase.from('habit_logs').insert({ habit_id: habit.id, date });
      const { error } = await q;
      if (error) { fail(error); fetchAll(); }
    }
  }, [cloud, data.logs, fail, fetchAll]);

  const addTrip = useCallback(async (t) => (await insert('trips', [t]))[0], [insert]);
  const addItems = useCallback((rows) => insert('items', rows), [insert]);
  const addShopping = useCallback((rows) => insert('shopping', rows), [insert]);
  const toggleShopping = useCallback((s) => update('shopping', s.id, { done: !s.done, done_at: s.done ? null : new Date().toISOString() }), [update]);
  const clearBought = useCallback((list) => {
    const rows = data.shopping.filter((s) => s.done && s.list === list);
    if (rows.length) remove('shopping', rows, `${rows.length} ${rows.length === 1 ? 'item tirado' : 'itens tirados'} da lista`);
  }, [data.shopping, remove]);

  const value = {
    ready, ...data, refresh: fetchAll,
    addTrip, updateTrip: (id, p) => update('trips', id, p), deleteTrip: (t) => remove('trips', [t], 'Viagem excluída'),
    addItems, updateItem: (id, p) => update('items', id, p), deleteItem: (i) => remove('items', [i], 'Item excluído'),
    addShopping, toggleShopping, updateShopping: (id, p) => update('shopping', id, p), deleteShopping: (s) => remove('shopping', [s]), clearBought,
    addHabit: (h) => insert('habits', [h]), updateHabit: (id, p) => update('habits', id, p), deleteHabit: (h) => remove('habits', [h], 'Hábito excluído'),
    toggleHabit
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
