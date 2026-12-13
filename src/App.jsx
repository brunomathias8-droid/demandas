import { useEffect, useMemo, useState } from 'react';
import { bucketize } from './lib/dates';
import { saveProfile } from './lib/push';
import { useStore } from './lib/store';
import Today from './screens/Today';
import Demands from './screens/Demands';
import DemandDetail from './screens/DemandDetail';
import Inbox from './screens/Inbox';
import Search from './screens/Search';
import Settings from './screens/Settings';
import Login from './screens/Login';
import TaskSheet from './components/TaskSheet';
import DemandSheet from './components/DemandSheet';
import Capture from './components/Capture';
import Finance from './screens/Finance';
import Agenda from './screens/Agenda';
import EventSheet from './components/EventSheet';
import ExternalSheet from './components/ExternalSheet';
import { BillSheet, CardSheet, TxSheet } from './components/FinSheets';
import Viagens from './screens/Viagens';
import Casa from './screens/Casa';
import { TripItemSheet, TripSheet } from './components/TripSheets';
import { IconCalendar, IconGrid, IconPlus, IconSun, IconWallet } from './components/Icons';

const THEME_COLOR = { escuro: '#0D0E11', calmo: '#F6F6F3', quente: '#F3ECE2' };
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export default function App() {
  const store = useStore();
  const { cloud, session, authReady, loading, tasks, toast, hideToast } = store;

  const [theme, setTheme] = useState(() => read('demandas.theme', 'escuro'));
  const [name, setName] = useState(() => read('demandas.name', 'Bruno'));
  const [tab, setTab] = useState(() => (['financas', 'agenda', 'viagens', 'casa'].includes(new URLSearchParams(location.search).get('tab')) ? new URLSearchParams(location.search).get('tab') : 'hoje'));
  const [detail, setDetail] = useState(undefined); // undefined = fechado; null = "sem demanda"; id
  const [settings, setSettings] = useState(false);
  const [taskSheet, setTaskSheet] = useState(null);
  const [demandSheet, setDemandSheet] = useState(null);
  const [capture, setCapture] = useState(null);
  const [txSheet, setTxSheet] = useState(null);
  const [billSheet, setBillSheet] = useState(null);
  const [cardSheet, setCardSheet] = useState(null);
  const [eventSheet, setEventSheet] = useState(null);
  const [extSheet, setExtSheet] = useState(null);
  const [tripId, setTripId] = useState(null);
  const [casaTab, setCasaTab] = useState('compras');
  const [tripSheet, setTripSheet] = useState(null);
  const [tripItemSheet, setTripItemSheet] = useState(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
    write('demandas.theme', theme);
  }, [theme]);
  useEffect(() => { write('demandas.name', name); }, [name]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, detail, settings, tripId]);

  // Selo no ícone: atrasadas + hoje
  const badgeCount = useMemo(() => { const b = bucketize(tasks); return b.late.length + b.today.length; }, [tasks]);
  useEffect(() => {
    try {
      if (badgeCount > 0) navigator.setAppBadge?.(badgeCount);
      else navigator.clearAppBadge?.();
    } catch { /* sem suporte */ }
  }, [badgeCount]);

  // Fuso do usuário para os avisos do servidor (uma vez por sessão)
  useEffect(() => {
    if (cloud && session) saveProfile({}).catch(() => {});
  }, [cloud, session?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Abrir um item a partir da notificação (?task=id)
  const [pendingTask, setPendingTask] = useState(() => new URLSearchParams(location.search).get('task'));
  useEffect(() => {
    const onMsg = (e) => {
      if (e.data?.type === 'open-url') {
        const t = new URL(e.data.url, location.origin).searchParams.get('tab');
        if (t === 'financas' || t === 'agenda') { setTab(t); setDetail(undefined); setSettings(false); }
        const id = new URL(e.data.url, location.origin).searchParams.get('task');
        if (id) setPendingTask(id);
      }
    };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, []);
  useEffect(() => {
    if (!pendingTask || loading) return;
    const t = tasks.find((x) => x.id === pendingTask);
    if (t) { setTaskSheet({ task: t }); setDetail(undefined); setSettings(false); }
    setPendingTask(null);
    if (location.search) history.replaceState(null, '', location.pathname);
  }, [pendingTask, loading, tasks]);

  if (cloud && !authReady) return <div className="splash" aria-busy="true" />;
  if (cloud && !session) return <Login />;
  if (loading) return <div className="splash" aria-busy="true"><div className="spinner" /></div>;

  const inboxCount = tasks.filter((t) => t.status === 'inbox').length;
  const openTask = (task) => setTaskSheet({ task });
  const newTask = (defaults = {}) => setTaskSheet({ defaults });
  const go = (t) => { setTab(t); setDetail(undefined); setSettings(false); };

  const openAgendaItem = (item, day) => {
    if (item.type === 'event') setEventSheet({ event: item.event, day });
    else if (item.type === 'task') openTask(item.task);
    else if (item.type === 'trip') { setTripId(item.trip.id); go('viagens'); }
    else if (item.type === 'trip_item') setTripItemSheet({ trip: item.trip, item: item.item });
    else if (item.type === 'bill') { if (item.bill.type === 'bill') setBillSheet({ bill: item.bill.bill }); else if (item.bill.type === 'tx') setTxSheet({ tx: item.bill.tx }); else go('financas'); }
    else setExtSheet(item);
  };

  let screen;
  if (settings) {
    screen = <Settings theme={theme} setTheme={setTheme} name={name} setName={setName} onBack={() => setSettings(false)} />;
  } else if (detail !== undefined) {
    screen = (
      <DemandDetail
        demandId={detail}
        onBack={() => setDetail(undefined)}
        onOpenTask={openTask}
        onNewTask={newTask}
        onEdit={(d) => setDemandSheet({ demand: d })}
      />
    );
  } else if (tab === 'hoje') {
    screen = (
      <Today
        onOpenTask={openTask} onNewTask={newTask} onGoInbox={() => go('entrada')} onSettings={() => setSettings(true)}
        onSearch={() => go('buscar')} onOpenBill={(b) => setBillSheet({ bill: b })} onOpenTx={(t) => setTxSheet({ tx: t })}
        onGoFinance={() => go('financas')} onOpenAgendaItem={openAgendaItem} onGoAgenda={() => go('agenda')} userName={name.trim()}
        onGoTrips={(id) => { setTripId(id || null); go('viagens'); }} onGoCasa={(t) => { setCasaTab(t || 'compras'); go('casa'); }}
      />
    );
  } else if (tab === 'agenda') {
    screen = <Agenda onNewEvent={(d) => setEventSheet({ defaults: d })} onOpenItem={openAgendaItem} onTrips={() => { setTripId(null); go('viagens'); }} />;
  } else if (tab === 'viagens') {
    screen = (
      <Viagens
        tripId={tripId} setTripId={setTripId} onBack={() => go('hoje')}
        onNewTrip={() => setTripSheet({})} onEditTrip={(t) => setTripSheet({ trip: t })}
        onItem={(trip, it) => setTripItemSheet(it.id ? { trip, item: it } : { trip, defaults: it })}
      />
    );
  } else if (tab === 'casa') {
    screen = <Casa key={casaTab} initialTab={casaTab} onBack={() => go('hoje')} />;
  } else if (tab === 'financas') {
    screen = (
      <Finance
        onNewTx={(d) => setTxSheet({ defaults: d })} onOpenTx={(t) => setTxSheet({ tx: t })}
        onNewBill={(d) => setBillSheet({ defaults: d })} onOpenBill={(b) => setBillSheet({ bill: b })}
        onNewCard={() => setCardSheet({})} onEditCard={(c) => setCardSheet({ card: c })}
      />
    );
  } else if (tab === 'demandas') {
    screen = <Demands onOpenDemand={(id) => setDetail(id)} onNewDemand={() => setDemandSheet({})} onGoInbox={() => go('entrada')} />;
  } else if (tab === 'entrada') {
    screen = <Inbox onOpenTask={openTask} />;
  } else {
    screen = <Search onOpenTask={openTask} />;
  }

  const fabDefaults = detail ? { demand_id: detail } : {};
  const navItem = (id, label, Icon, badge) => (
    <button type="button" className={`nav-item${tab === id && detail === undefined && !settings ? ' is-on' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
      <Icon />
      <span>{label}</span>
      {badge > 0 && <span className="nav-badge" aria-label={`${badge} itens`}>{badge}</span>}
    </button>
  );

  return (
    <div className="app">
      <main className="main">{screen}</main>

      <nav className="tabbar" aria-label="Navegação principal">
        {navItem('hoje', 'Hoje', IconSun)}
        {navItem('agenda', 'Agenda', IconCalendar)}
        <button type="button" className="fab" aria-label="Adicionar: falar, escrever ou mandar foto" onClick={() => setCapture({ demandHint: detail || null })}>
          <IconPlus size={28} />
        </button>
        {navItem('demandas', 'Tarefas', IconGrid, inboxCount)}
        {navItem('financas', 'Finanças', IconWallet)}
      </nav>

      {capture && (
        <Capture
          demandHint={capture.demandHint}
          onClose={() => setCapture(null)}
          onManual={() => { setCapture(null); newTask(fabDefaults); }}
          onManualTx={() => { setCapture(null); setTxSheet({ defaults: {} }); }}
          onManualEvent={() => { setCapture(null); setEventSheet({ defaults: {} }); }}
        />
      )}
      {taskSheet && <TaskSheet key={taskSheet.task?.id || 'new'} task={taskSheet.task} defaults={taskSheet.defaults} onClose={() => setTaskSheet(null)} />}
      {txSheet && <TxSheet key={txSheet.tx?.id || 'new-tx'} tx={txSheet.tx} defaults={txSheet.defaults} onClose={() => setTxSheet(null)} />}
      {billSheet && <BillSheet key={billSheet.bill?.id || 'new-bill'} bill={billSheet.bill} defaults={billSheet.defaults} onClose={() => setBillSheet(null)} />}
      {eventSheet && <EventSheet key={eventSheet.event?.id || 'new-ev'} event={eventSheet.event} day={eventSheet.day} defaults={eventSheet.defaults} onClose={() => setEventSheet(null)} />}
      {extSheet && <ExternalSheet item={extSheet} onClose={() => setExtSheet(null)} />}
      {tripSheet && <TripSheet trip={tripSheet.trip} onClose={() => setTripSheet(null)} onCreated={(t) => { setTripId(t.id); go('viagens'); }} />}
      {tripItemSheet && <TripItemSheet key={tripItemSheet.item?.id || 'new-ti'} trip={tripItemSheet.trip} item={tripItemSheet.item} defaults={tripItemSheet.defaults} onClose={() => setTripItemSheet(null)} />}
      {cardSheet && <CardSheet card={cardSheet.card} onClose={() => setCardSheet(null)} />}
      {demandSheet && <DemandSheet demand={demandSheet.demand} onClose={() => setDemandSheet(null)} onDeleted={() => setDetail(undefined)} />}

      {toast && (
        <div className="toast" role="status" key={toast.key}>
          <span>{toast.msg}</span>
          {toast.action && (
            <button type="button" className="toast-btn" onClick={() => { toast.action.fn(); hideToast(); }}>{toast.action.label}</button>
          )}
        </div>
      )}
    </div>
  );
}
