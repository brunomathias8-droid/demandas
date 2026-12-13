import { useEffect, useMemo, useState } from 'react';
import { useAgenda } from '../lib/agendaStore';
import { useFin } from '../lib/finStore';
import { useCasa } from '../lib/casaStore';
import { tripAgendaItems } from '../lib/casa';
import { useStore } from '../lib/store';
import { agendaDays } from '../lib/agenda';
import { addDaysISO, addMonths, isoDate, monthAgenda, monthOf, money } from '../lib/fin';
import { toDateInput, toTimeInput } from '../lib/dates';
import { IconBack, IconChevron, IconPlus } from '../components/Icons';

const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dayTitle = (iso, today) => {
  const [y, m, d] = iso.split('-').map(Number); const wd = WD[new Date(y, m - 1, d).getDay()];
  const base = `${wd}, ${d} ${MES[m - 1]}`;
  if (iso === today) return `Hoje · ${base}`;
  if (iso === addDaysISO(today, 1)) return `Amanhã · ${base}`;
  return base;
};

/** Tarefas abertas com prazo e contas a pagar viram itens da agenda. */
export function useAgendaItems(from, to) {
  const { tasks, demandById } = useStore();
  const fin = useFin();
  const ag = useAgenda();
  const casa = useCasa();
  useEffect(() => { ag.loadExternal(from, to); }, [from, to, ag.calendars]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const taskItems = tasks.filter((t) => t.status === 'open' && t.due_at).map((t) => ({
      key: `t:${t.id}`, type: 'task', task: t, date: toDateInput(t.due_at), start: t.due_all_day ? null : toTimeInput(t.due_at),
      title: t.title, color: demandById[t.demand_id]?.color
    }));
    const data = { bills: fin.bills, txs: fin.txs, cards: fin.activeCards };
    const refs = []; for (let r = monthOf(from); r <= monthOf(to); r = addMonths(r, 1)) refs.push(r);
    const billItems = refs.flatMap((r) => monthAgenda(r, data))
      .filter((x) => x.status !== 'pago' && !(x.type === 'bill' && x.method === 'cartao') && x.due >= from && x.due <= to)
      .map((x) => ({ key: `b:${x.key}`, type: 'bill', bill: x, date: x.due, start: null, title: x.name, amount: x.left ?? x.amount, income: x.income }));
    const extra = tripAgendaItems(casa.trips, casa.items, from, to);
    return agendaDays(from, to, { events: ag.events, external: ag.external.items, tasks: taskItems, bills: billItems, extra });
  }, [from, to, tasks, demandById, fin.bills, fin.txs, fin.activeCards, ag.events, ag.external.items, casa.trips, casa.items]);
}

export function AgendaRow({ item, onOpen }) {
  const time = item.start ? `${item.start}${item.end ? `–${item.end}` : ''}` : item.type === 'bill' ? '' : 'dia todo';
  const color = item.type === 'event' ? 'var(--accent)' : item.type.startsWith('trip') ? '#2FD4E6' : item.color || 'var(--muted)';
  const sub = item.sub ? item.sub : item.type === 'external' ? item.calendar : item.type === 'task' ? 'tarefa' : item.type === 'bill' ? (item.income ? 'a receber' : 'a pagar') : item.event?.repeat ? 'repete' : '';
  return (
    <button type="button" className={`ag-row ag-${item.type}`} onClick={() => onOpen(item)}>
      <span className="ag-time mono">{item.type === 'bill' ? '💳' : time}</span>
      <span className="ag-bar" style={{ background: color }} aria-hidden="true" />
      <span className="bill-body">
        <span className="bill-name">{item.title}</span>
        <span className="bill-sub">{[sub, item.location].filter(Boolean).join(' · ')}</span>
      </span>
      {item.type === 'bill' && <span className={`bill-amount${item.income ? ' tone-accent' : ''}`}>{money(item.amount)}</span>}
    </button>
  );
}

export default function Agenda({ onNewEvent, onOpenItem, onTrips }) {
  const today = isoDate();
  const [from, setFrom] = useState(today);
  const to = addDaysISO(from, 13);
  const days = useAgendaItems(from, to);
  const { external, calendars } = useAgenda();
  const [showEmpty, setShowEmpty] = useState(false);
  const list = showEmpty ? days : days.filter((d) => d.items.length || d.date === today);

  return (
    <div className="screen">
      <header className="screen-head">
        <h1 className="display">Agenda</h1>
        <div className="head-actions">
          <button type="button" className="pill pill-sm" onClick={onTrips}>✈️ Viagens</button>
          <button type="button" className="icon-btn" aria-label="Novo compromisso" onClick={() => onNewEvent({ date: from > today ? from : today })}><IconPlus /></button>
        </div>
      </header>
      <div className="month-bar">
        <button type="button" className="icon-btn" aria-label="Duas semanas antes" onClick={() => setFrom(addDaysISO(from, -14))}><IconBack size={20} /></button>
        <button type="button" className="month-name no-cap" onClick={() => setFrom(today)}>{from === today ? 'Próximas 2 semanas' : `${dayTitle(from, today)} a ${dayTitle(to, today)}`}</button>
        <button type="button" className="icon-btn" aria-label="Duas semanas depois" onClick={() => setFrom(addDaysISO(from, 14))}><IconChevron size={20} /></button>
      </div>
      <input className="input search-in" type="date" aria-label="Ir para o dia" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      {external.errors.length > 0 && <div className="hint tone-warn">Não consegui ler: {external.errors.map((e) => `${e.name} (${e.error})`).join(', ')}. Confira em Ajustes.</div>}
      {!calendars.length && <div className="hint">Para ver aqui o calendário do iPhone, ligue em Ajustes › Calendários do iPhone.</div>}
      {list.map((d) => (
        <section key={d.date} className="section">
          <h2 className={`section-title ${d.date === today ? 'tone-accent' : 'tone-muted'}`}>{dayTitle(d.date, today)}</h2>
          {d.items.length ? (
            <div className="card list">{d.items.map((it) => <AgendaRow key={`${it.key}:${d.date}`} item={it} onOpen={(x) => onOpenItem(x, d.date)} />)}</div>
          ) : <div className="muted small">Nada marcado.</div>}
        </section>
      ))}
      <button type="button" className="link-btn" onClick={() => setShowEmpty(!showEmpty)}>{showEmpty ? 'Esconder dias vazios' : 'Mostrar dias vazios'}</button>
    </div>
  );
}
