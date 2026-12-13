import { useMemo, useState } from 'react';
import { useCasa } from '../lib/casaStore';
import { MALA_PADRAO, RESERVA_TYPES, GASTO_TYPES, itinerary, moneyIn, needsRate, toBRL, tripStatus, tripTotals, typeOf } from '../lib/casa';
import { dayLabel, isoDate, money } from '../lib/fin';
import { Seg } from '../components/FinSheets';
import { IconBack, IconCheck, IconEdit, IconPlus } from '../components/Icons';

const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const wd = (iso) => { const [y, m, d] = iso.split('-').map(Number); return WD[new Date(y, m - 1, d).getDay()]; };
const range = (t) => `${dayLabel(t.start_date)} a ${dayLabel(t.end_date)}${t.end_date.slice(0, 4) !== isoDate().slice(0, 4) ? ` de ${t.end_date.slice(0, 4)}` : ''}`;

export function statusWords(t, today) {
  const s = tripStatus(t, today);
  if (s.phase === 'durante') return `dia ${s.day} de ${s.total}`;
  if (s.phase === 'antes') return s.days === 0 ? 'começa hoje' : s.days === 1 ? 'começa amanhã' : `faltam ${s.days} dias`;
  return 'já foi';
}

function TripCard({ trip, onOpen }) {
  const { items } = useCasa();
  const today = isoDate();
  const tot = tripTotals(trip, items);
  const s = tripStatus(trip, today);
  return (
    <button type="button" className="tx-row" onClick={() => onOpen(trip)}>
      <span className="bill-icon" aria-hidden="true">✈️</span>
      <span className="bill-body">
        <span className="bill-name">{trip.name}</span>
        <span className="bill-sub">{[trip.destination, range(trip)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={`small${s.phase === 'durante' ? ' tone-accent' : ' muted'}`}>{s.phase === 'depois' ? money(tot.total) : statusWords(trip, today)}</span>
    </button>
  );
}

/** Lista de viagens: em andamento, próximas e as que já foram. */
function TripList({ onBack, onOpen, onNew }) {
  const { trips } = useCasa();
  const today = isoDate();
  const now = trips.filter((t) => t.start_date <= today && t.end_date >= today);
  const next = trips.filter((t) => t.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const past = trips.filter((t) => t.end_date < today).sort((a, b) => b.start_date.localeCompare(a.start_date));
  return (
    <div className="screen">
      <header className="screen-head">
        <div className="head-actions"><button type="button" className="icon-btn" aria-label="Voltar" onClick={onBack}><IconBack /></button><h1 className="display">Viagens</h1></div>
        <button type="button" className="icon-btn" aria-label="Nova viagem" onClick={onNew}><IconPlus /></button>
      </header>
      {!trips.length && (
        <div className="empty">
          <div className="empty-title">Nenhuma viagem ainda.</div>
          <p>Cadastre a viagem e vá juntando o roteiro, as reservas, a mala e os gastos. Tudo aparece na agenda e no calendário do iPhone.</p>
          <button type="button" className="btn btn-primary" onClick={onNew}><IconPlus size={18} />Nova viagem</button>
        </div>
      )}
      {[['Agora', now, 'accent'], ['Próximas', next, 'muted'], ['Já foram', past, 'muted']].map(([title, list, tone]) => list.length > 0 && (
        <section key={title} className="section">
          <h2 className={`section-title tone-${tone}`}>{title} <span className="count">{list.length}</span></h2>
          <div className="card list">{list.map((t) => <TripCard key={t.id} trip={t} onOpen={onOpen} />)}</div>
        </section>
      ))}
    </div>
  );
}

function ItemRow({ item, onOpen, showDate }) {
  const res = item.kind === 'reserva';
  const icon = res ? typeOf(RESERVA_TYPES, item.category).icon : item.kind === 'gasto' ? typeOf(GASTO_TYPES, item.category).icon : null;
  const when = [showDate && item.date ? `${wd(item.date)}, ${dayLabel(item.date)}` : null, icon ? item.time : null].filter(Boolean).join(' · ');
  const sub = [when, item.location, res && item.code ? `código ${item.code}` : null,
    res && !item.paid ? (item.pay_due ? `pagar até ${dayLabel(item.pay_due)}` : 'a pagar') : null].filter(Boolean).join(' · ');
  return (
    <button type="button" className="tx-row" onClick={() => onOpen(item)}>
      <span className="bill-icon mono small" aria-hidden="true">{icon || item.time || '•'}</span>
      <span className="bill-body">
        <span className="bill-name">{item.title}</span>
        {sub && <span className={`bill-sub${res && !item.paid ? ' tone-warn' : ''}`}>{sub}</span>}
      </span>
      {item.amount_cents ? (
        <span className="bill-body ta-right" style={{ flex: 'none' }}>
          <span className="bill-amount">{moneyIn(item.amount_cents, item.currency)}</span>
          {item.currency && item.currency !== 'BRL' && <span className="bill-sub">{needsRate(item) ? 'sem cotação' : money(toBRL(item))}</span>}
        </span>
      ) : null}
    </button>
  );
}

function Roteiro({ trip, items, onItem }) {
  const days = itinerary(trip, items);
  const today = isoDate();
  return days.map((d, i) => (
    <section key={d.date} className="section">
      <div className="row-between">
        <h2 className={`section-title ${d.date === today ? 'tone-accent' : 'tone-muted'}`}>Dia {i + 1} · {wd(d.date)}, {dayLabel(d.date)}</h2>
        <button type="button" className="icon-btn" aria-label={`Adicionar programa no dia ${i + 1}`} onClick={() => onItem({ kind: 'roteiro', date: d.date })}><IconPlus size={18} /></button>
      </div>
      {d.items.length ? <div className="card list">{d.items.map((x) => <ItemRow key={x.id} item={x} onOpen={onItem} />)}</div> : <div className="muted small">Livre.</div>}
    </section>
  ));
}

function Mala({ trip, items }) {
  const { addItems, updateItem, deleteItem } = useCasa();
  const [text, setText] = useState('');
  const list = items.filter((x) => x.kind === 'mala').sort((a, b) => a.done - b.done || a.position - b.position);
  const add = (e) => { e.preventDefault(); const t = text.trim(); if (!t) return; addItems([{ trip_id: trip.id, kind: 'mala', title: t, position: list.length }]); setText(''); };
  return (
    <section className="section">
      <form className="quick-add" onSubmit={add}>
        <input className="input" placeholder="Acrescentar item" aria-label="Item da mala" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={!text.trim()}>Pôr</button>
      </form>
      {!list.length && <button type="button" className="btn btn-ghost" onClick={() => addItems(MALA_PADRAO.map((t, i) => ({ trip_id: trip.id, kind: 'mala', title: t, position: i })))}>Começar com uma lista pronta</button>}
      {list.length > 0 && (
        <div className="card list">
          {list.map((x) => (
            <div key={x.id} className={`task-row${x.done ? ' is-done' : ''}`}>
              <button type="button" className="check" aria-pressed={x.done} aria-label={x.done ? `Tirar: ${x.title}` : `Já está na mala: ${x.title}`} onClick={() => updateItem(x.id, { done: !x.done })}>
                <span className="check-box">{x.done && <IconCheck />}</span>
              </button>
              <span className="task-body"><span className="task-title">{x.title}</span></span>
              <button type="button" className="row-x" aria-label={`Apagar ${x.title}`} onClick={() => deleteItem(x)}>×</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Uma viagem: resumo de valores e as abas Roteiro, Reservas, Mala e Gastos. */
function TripDetail({ trip, onBack, onEdit, onItem }) {
  const { items } = useCasa();
  const [tab, setTab] = useState('roteiro');
  const mine = useMemo(() => items.filter((x) => x.trip_id === trip.id), [items, trip.id]);
  const tot = tripTotals(trip, items);
  const today = isoDate();
  const reservas = mine.filter((x) => x.kind === 'reserva').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  const gastos = mine.filter((x) => x.kind === 'gasto').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return (
    <div className="screen">
      <header className="screen-head">
        <div className="head-actions">
          <button type="button" className="icon-btn" aria-label="Voltar para viagens" onClick={onBack}><IconBack /></button>
          <div><div className="eyebrow">{[trip.destination, range(trip), statusWords(trip, today)].filter(Boolean).join(' · ')}</div><h1 className="display">{trip.name}</h1></div>
        </div>
        <button type="button" className="icon-btn" aria-label="Editar viagem" onClick={() => onEdit(trip)}><IconEdit /></button>
      </header>
      <div className="stats">
        <div className="stat"><div className="stat-n money-n">{money(tot.total)}</div><div className="stat-l">custo até agora</div></div>
        <div className="stat"><div className={`stat-n money-n${tot.aPagar ? ' tone-warn' : ''}`}>{money(tot.aPagar)}</div><div className="stat-l">reservas a pagar</div></div>
        <div className="stat">
          {tot.sobra === null
            ? <><div className="stat-n money-n">{tot.mala.feitos}/{tot.mala.total}</div><div className="stat-l">na mala</div></>
            : <><div className={`stat-n money-n${tot.sobra < 0 ? ' tone-warn' : ''}`}>{money(Math.abs(tot.sobra))}</div><div className="stat-l">{tot.sobra < 0 ? 'acima do orçamento' : 'sobra do orçamento'}</div></>}
        </div>
      </div>
      {tot.semCotacao > 0 && <div className="hint tone-warn">{tot.semCotacao === 1 ? '1 valor está' : `${tot.semCotacao} valores estão`} sem cotação e ficam fora do total. Abra e informe quanto vale em reais.</div>}
      <Seg label="Parte da viagem" value={tab} options={[['roteiro', 'Roteiro'], ['reservas', 'Reservas'], ['mala', 'Mala'], ['gastos', 'Gastos']]} onChange={setTab} />
      {tab === 'roteiro' && <Roteiro trip={trip} items={items} onItem={onItem} />}
      {tab === 'reservas' && (
        <section className="section">
          <button type="button" className="btn btn-ghost" onClick={() => onItem({ kind: 'reserva' })}><IconPlus size={18} />Nova reserva</button>
          {reservas.length ? <div className="card list">{reservas.map((x) => <ItemRow key={x.id} item={x} onOpen={onItem} showDate />)}</div>
            : <div className="muted small">Voos, hotéis, carro, ingressos. Com prazo de pagamento e de cancelamento, eles aparecem na agenda.</div>}
        </section>
      )}
      {tab === 'mala' && <Mala trip={trip} items={mine} />}
      {tab === 'gastos' && (
        <section className="section">
          <button type="button" className="btn btn-ghost" onClick={() => onItem({ kind: 'gasto' })}><IconPlus size={18} />Novo gasto</button>
          {gastos.length ? <div className="card list">{gastos.map((x) => <ItemRow key={x.id} item={x} onOpen={onItem} showDate />)}</div>
            : <div className="muted small">Anote os gastos lá na moeda local. Com a cotação, o total aparece em reais, e dá para levar cada um para o financeiro.</div>}
          {gastos.length > 0 && <div className="muted small">Gastos: {money(tot.gasto)} · Reservas: {money(tot.reservas)}</div>}
        </section>
      )}
    </div>
  );
}

export default function Viagens({ tripId, setTripId, onBack, onNewTrip, onEditTrip, onItem }) {
  const { trips } = useCasa();
  const trip = trips.find((t) => t.id === tripId);
  if (trip) return <TripDetail trip={trip} onBack={() => setTripId(null)} onEdit={onEditTrip} onItem={(it) => onItem(trip, it)} />;
  return <TripList onBack={onBack} onOpen={(t) => setTripId(t.id)} onNew={onNewTrip} />;
}
