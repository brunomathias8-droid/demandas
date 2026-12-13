import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { bucketize, dayDiff, greeting, todayLabel } from '../lib/dates';
import TaskRow from '../components/TaskRow';
import BillRow from '../components/BillRow';
import { AgendaRow, useAgendaItems } from './Agenda';
import { useFin } from '../lib/finStore';
import { isoDate, money, upcomingBills } from '../lib/fin';
import { IconGear, IconPlus, IconSearch } from '../components/Icons';
import { useCasa } from '../lib/casaStore';
import { daysBetween } from '../lib/fin';
import { HabitsToday } from './Casa';
import { statusWords } from './Viagens';

/** Atalhos para as partes que não estão na barra de baixo, e a viagem que está perto. */
function Shortcuts({ onGoTrips, onGoCasa }) {
  const { trips, shopping, habits } = useCasa();
  const today = isoDate();
  const trip = trips.filter((t) => t.end_date >= today && daysBetween(today, t.start_date) <= 30).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const toBuy = shopping.filter((s) => !s.done && s.list === 'mercado').length;
  return (
    <>
      <div className="chips-wrap">
        <button type="button" className="pill pill-sm" onClick={() => onGoTrips()}>✈️ Viagens</button>
        <button type="button" className="pill pill-sm" onClick={() => onGoCasa('compras')}>🛒 Compras{toBuy ? ` · ${toBuy}` : ''}</button>
        <button type="button" className="pill pill-sm" onClick={() => onGoCasa('habitos')}>🔁 Hábitos</button>
      </div>
      {trip && (
        <button type="button" className="card fin-callout" onClick={() => onGoTrips(trip.id)}>
          <span>✈️ <strong>{trip.name}</strong></span><span className="tone-accent small">{statusWords(trip, today)}</span>
        </button>
      )}
      {habits.length > 0 && (
        <section className="section">
          <button type="button" className="section-title as-btn tone-muted" onClick={() => onGoCasa('habitos')}>Hábitos de hoje</button>
          <HabitsToday compact />
        </section>
      )}
    </>
  );
}

/** Compromissos de hoje (do app e do iPhone). */
function TodayAgenda({ onOpen, onGoAgenda }) {
  const today = isoDate();
  const days = useAgendaItems(today, today);
  const items = days[0]?.items.filter((x) => x.type === 'event' || x.type === 'external') || [];
  if (!items.length) return null;
  return (
    <section className="section">
      <button type="button" className="section-title as-btn tone-accent" onClick={onGoAgenda}>Agenda de hoje <span className="count">{items.length}</span></button>
      <div className="card list">{items.map((x) => <AgendaRow key={x.key} item={x} onOpen={(it) => onOpen(it, today)} />)}</div>
    </section>
  );
}

/** Contas atrasadas e as que vencem nos próximos 7 dias, no topo do dia. */
function BillsWeek({ onOpenBill, onOpenTx, onGoFinance }) {
  const fin = useFin();
  const today = isoDate();
  const items = useMemo(() => upcomingBills({ bills: fin.bills, txs: fin.txs, cards: fin.activeCards }, today, 7), [fin.bills, fin.txs, fin.activeCards, today]);
  if (!items.length) return null;
  const late = items.filter((x) => x.status === 'vencido').length;
  const total = items.reduce((a, x) => a + (x.left ?? x.amount), 0);
  const open = (x) => { if (x.type === 'bill') onOpenBill(x.bill); else if (x.type === 'tx') onOpenTx(x.tx); else onGoFinance(); };
  return (
    <section className="section">
      <button type="button" className={`section-title as-btn tone-${late ? 'warn' : 'accent'}`} onClick={onGoFinance}>
        {late ? 'Contas atrasadas e da semana' : 'Contas da semana'} <span className="count">{money(total)}</span>
      </button>
      <div className="card list">{items.map((x) => <BillRow key={x.key} item={x} onOpen={open} today={today} />)}</div>
    </section>
  );
}

function Section({ title, tone, tasks, onOpen, collapsible, initiallyOpen = true }) {
  const [open, setOpen] = useState(initiallyOpen);
  if (!tasks.length) return null;
  return (
    <section className="section">
      {collapsible ? (
        <button type="button" className={`section-title as-btn tone-${tone || 'muted'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          {title} <span className="count">{tasks.length}</span><span className={`caret${open ? ' up' : ''}`} aria-hidden="true">›</span>
        </button>
      ) : (
        <h2 className={`section-title tone-${tone || 'muted'}`}>{title} <span className="count">{tasks.length}</span></h2>
      )}
      {open && (
        <div className="card list">
          {tasks.map((t) => <TaskRow key={t.id} task={t} onOpen={onOpen} />)}
        </div>
      )}
    </section>
  );
}

export default function Today({ onOpenTask, onNewTask, onGoInbox, onSettings, onSearch, onOpenBill, onOpenTx, onGoFinance, onOpenAgendaItem, onGoAgenda, userName, onGoTrips, onGoCasa }) {
  const { tasks } = useStore();
  const now = new Date();
  const b = useMemo(() => bucketize(tasks, now), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const doneToday = useMemo(() => tasks.filter((t) => t.status === 'done' && t.completed_at && dayDiff(t.completed_at, now) === 0), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const inboxCount = tasks.filter((t) => t.status === 'inbox').length;
  const nothing = !b.late.length && !b.today.length && !b.next.length && !b.nodate.length && !b.later.length;

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <div className="eyebrow">{todayLabel(now)}</div>
          <h1 className="display">{greeting(now)}{userName ? `, ${userName}` : ''}</h1>
        </div>
        <div className="head-actions">
          <button type="button" className="icon-btn" aria-label="Buscar" onClick={onSearch}><IconSearch /></button>
          <button type="button" className="icon-btn" aria-label="Ajustes" onClick={onSettings}><IconGear /></button>
        </div>
      </header>

      <div className="stats">
        <div className="stat">
          <div className={`stat-n${b.late.length ? ' tone-warn' : ''}`}>{b.late.length}</div>
          <div className="stat-l">{b.late.length === 1 ? 'atrasada' : 'atrasadas'}</div>
        </div>
        <div className="stat">
          <div className="stat-n">{b.today.length}</div>
          <div className="stat-l">para hoje</div>
        </div>
        <button type="button" className="stat stat-accent" onClick={onGoInbox}>
          <div className="stat-n tone-accent">{inboxCount}</div>
          <div className="stat-l">na entrada</div>
        </button>
      </div>

      <Shortcuts onGoTrips={onGoTrips} onGoCasa={onGoCasa} />
      <TodayAgenda onOpen={onOpenAgendaItem} onGoAgenda={onGoAgenda} />
      <BillsWeek onOpenBill={onOpenBill} onOpenTx={onOpenTx} onGoFinance={onGoFinance} />

      {nothing ? (
        <div className="empty">
          <div className="empty-title">Tudo em dia.</div>
          <p>Quando lembrar de algo, toque no botão do centro e registre na hora.</p>
          <button type="button" className="btn btn-primary" onClick={() => onNewTask({})}><IconPlus size={18} />Novo item</button>
        </div>
      ) : (
        <>
          <Section title="Atrasadas" tone="warn" tasks={b.late} onOpen={onOpenTask} />
          <Section title="Hoje" tone="accent" tasks={b.today} onOpen={onOpenTask} />
          <Section title="Próximos 7 dias" tasks={b.next} onOpen={onOpenTask} />
          <Section title="Sem data" tasks={b.nodate} onOpen={onOpenTask} collapsible initiallyOpen={b.nodate.length <= 5} />
          <Section title="Mais adiante" tasks={b.later} onOpen={onOpenTask} collapsible initiallyOpen={false} />
        </>
      )}
      <Section title="Concluídas hoje" tasks={doneToday} onOpen={onOpenTask} collapsible initiallyOpen={false} />
    </div>
  );
}
