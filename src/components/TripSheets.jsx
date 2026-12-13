import { useState } from 'react';
import Sheet from './Sheet';
import { Seg } from './FinSheets';
import { useCasa } from '../lib/casaStore';
import { useFin } from '../lib/finStore';
import { useStore } from '../lib/store';
import { CURRENCIES, GASTO_TYPES, RESERVA_TYPES, moneyIn, toBRL } from '../lib/casa';
import { centsToInput, isoDate, money, parseMoney } from '../lib/fin';
import { IconTrash } from './Icons';

function Field({ label, htmlFor, children }) {
  return <div className="field"><label className="field-label" htmlFor={htmlFor}>{label}</label>{children}</div>;
}

function CurrencyPills({ value, onChange }) {
  return (
    <div className="chips-wrap">
      {CURRENCIES.map((c) => <button key={c} type="button" className={`pill pill-sm${value === c ? ' is-on' : ''}`} onClick={() => onChange(c)}>{c}</button>)}
    </div>
  );
}

/* ------------------------------ viagem ------------------------------ */
export function TripSheet({ trip, onClose, onCreated }) {
  const { addTrip, updateTrip, deleteTrip } = useCasa();
  const editing = !!trip;
  const src = trip || {};
  const [name, setName] = useState(src.name || '');
  const [destination, setDestination] = useState(src.destination || '');
  const [start, setStart] = useState(src.start_date || '');
  const [end, setEnd] = useState(src.end_date || '');
  const [currency, setCurrency] = useState(src.currency || 'BRL');
  const [budget, setBudget] = useState(centsToInput(src.budget_cents));
  const [notes, setNotes] = useState(src.notes || '');
  const valid = name.trim() && start && end && end >= start;

  const save = async () => {
    if (!valid) return;
    const row = { name: name.trim(), destination: destination.trim() || null, start_date: start, end_date: end, currency, budget_cents: parseMoney(budget) || null, notes: notes.trim() || null };
    if (editing) updateTrip(trip.id, row);
    else { const t = await addTrip(row); if (t && onCreated) onCreated(t); }
    onClose();
  };

  return (
    <Sheet
      title={editing ? 'Viagem' : 'Nova viagem'}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {editing && <button type="button" className="btn btn-ghost" aria-label="Excluir viagem" onClick={() => { deleteTrip(trip); onClose(); }}><IconTrash /></button>}
          <button type="button" className="btn btn-primary btn-grow" disabled={!valid} onClick={save}>Salvar</button>
        </div>
      )}
    >
      <div className="field">
        <label className="sr-only" htmlFor="tr-name">Nome</label>
        <input id="tr-name" className="input input-lg" placeholder="Ex.: Férias em Portugal" autoFocus={!editing} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <Field label="Para onde" htmlFor="tr-dest"><input id="tr-dest" className="input" placeholder="Cidades ou país" value={destination} onChange={(e) => setDestination(e.target.value)} /></Field>
      <div className="cap-grid">
        <Field label="Ida" htmlFor="tr-start"><input id="tr-start" className="input" type="date" value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); }} /></Field>
        <Field label="Volta" htmlFor="tr-end"><input id="tr-end" className="input" type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
      </div>
      <div className="field"><div className="field-label">Moeda dos gastos lá</div><CurrencyPills value={currency} onChange={setCurrency} /></div>
      <Field label="Orçamento total em reais (opcional)" htmlFor="tr-budget">
        <div className="money-input"><span className="money-prefix">R$</span><input id="tr-budget" className="input money" inputMode="decimal" placeholder="0,00" value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
      </Field>
      <Field label="Notas" htmlFor="tr-notes"><textarea id="tr-notes" className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
    </Sheet>
  );
}

/* ------------------------------ item da viagem ------------------------------ */
const TITLES = { roteiro: 'Programa do dia', reserva: 'Reserva', mala: 'Item da mala', gasto: 'Gasto' };
const PLACEHOLDER = { roteiro: 'Ex.: museu, jantar, passeio de barco', reserva: 'Ex.: voo GRU → LIS, hotel no centro', mala: 'Ex.: casaco', gasto: 'Ex.: almoço, táxi' };

export function TripItemSheet({ trip, item, defaults = {}, onClose }) {
  const { addItems, updateItem, deleteItem } = useCasa();
  const { addTx } = useFin();
  const { showToast } = useStore();
  const editing = !!item;
  const src = item || defaults;
  const kind = src.kind || 'roteiro';
  const [title, setTitle] = useState(src.title || '');
  const [date, setDate] = useState(src.date || (kind === 'gasto' ? (isoDate() >= trip.start_date && isoDate() <= trip.end_date ? isoDate() : trip.start_date) : ''));
  const [time, setTime] = useState(src.time || '');
  const [endDate, setEndDate] = useState(src.end_date || '');
  const [endTime, setEndTime] = useState(src.end_time || '');
  const [category, setCategory] = useState(src.category || (kind === 'reserva' ? 'hospedagem' : kind === 'gasto' ? 'comida' : null));
  const [code, setCode] = useState(src.code || '');
  const [location, setLocation] = useState(src.location || '');
  const [amount, setAmount] = useState(centsToInput(src.amount_cents));
  const [currency, setCurrency] = useState(src.currency || (kind === 'gasto' ? trip.currency : 'BRL'));
  const [rate, setRate] = useState(src.rate ? String(src.rate).replace('.', ',') : '');
  const [paid, setPaid] = useState(!!src.paid);
  const [payDue, setPayDue] = useState(src.pay_due || '');
  const [cancelUntil, setCancelUntil] = useState(src.cancel_until || '');
  const [notes, setNotes] = useState(src.notes || '');
  const valid = title.trim() && (kind !== 'gasto' || parseMoney(amount));
  const money$ = kind === 'reserva' || kind === 'gasto';
  const foreign = currency !== 'BRL';

  const row = () => ({
    trip_id: trip.id, kind, title: title.trim(),
    date: kind === 'mala' ? null : date || null, time: kind === 'roteiro' || kind === 'reserva' ? time || null : null,
    end_date: kind === 'reserva' && endDate ? endDate : null, end_time: kind === 'reserva' && endTime ? endTime : null,
    category: kind === 'reserva' || kind === 'gasto' ? category : null, code: kind === 'reserva' ? code.trim() || null : null,
    location: kind === 'roteiro' || kind === 'reserva' ? location.trim() || null : null,
    amount_cents: money$ ? parseMoney(amount) || null : null, currency: money$ ? currency : null,
    rate: money$ && foreign && rate ? Number(rate.replace(',', '.')) || null : null,
    paid: kind === 'reserva' ? paid : kind === 'gasto', pay_due: kind === 'reserva' && !paid ? payDue || null : null,
    cancel_until: kind === 'reserva' ? cancelUntil || null : null, notes: notes.trim() || null
  });

  const save = async () => {
    if (!valid) return null;
    const r = row();
    if (editing) { updateItem(item.id, r); return { ...item, ...r }; }
    const [saved] = await addItems([r]);
    return saved;
  };

  /** Leva o gasto (ou a reserva paga) para o extrato do financeiro, em reais. */
  const toFinance = async () => {
    const it = await save(); if (!it) return;
    const cents = toBRL(it);
    if (!cents) { showToast('Informe a cotação em reais para lançar.'); return; }
    const [tx] = await addTx({ kind: 'saida', amount_cents: cents, description: `${trip.name}: ${it.title}`, category: 'viagens', date: it.date || isoDate(), method: 'debito', source: 'viagem' });
    if (tx) { updateItem(it.id, { tx_id: tx.id }); showToast('Lançado no financeiro como débito. Se foi no cartão, ajuste no extrato.'); }
    onClose();
  };

  const types = kind === 'reserva' ? RESERVA_TYPES : GASTO_TYPES;
  const brl = foreign && parseMoney(amount) && Number(rate.replace(',', '.')) > 0 ? Math.round(parseMoney(amount) * Number(rate.replace(',', '.'))) : null;

  return (
    <Sheet
      title={editing ? TITLES[kind] : `Novo: ${TITLES[kind].toLowerCase()}`}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {editing && <button type="button" className="btn btn-ghost" aria-label="Excluir" onClick={() => { deleteItem(item); onClose(); }}><IconTrash /></button>}
          {money$ && !src.tx_id && (kind === 'gasto' || paid) && <button type="button" className="btn btn-ghost" disabled={!valid} onClick={toFinance}>Lançar no financeiro</button>}
          <button type="button" className="btn btn-primary btn-grow" disabled={!valid} onClick={async () => { await save(); onClose(); }}>Salvar</button>
        </div>
      )}
    >
      <div className="field">
        <label className="sr-only" htmlFor="ti-title">Título</label>
        <input id="ti-title" className="input input-lg" placeholder={PLACEHOLDER[kind]} autoFocus={!editing} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      {(kind === 'reserva' || kind === 'gasto') && (
        <div className="field">
          <div className="field-label">Tipo</div>
          <div className="chips-wrap">{types.map((t) => <button key={t.id} type="button" className={`pill pill-sm${category === t.id ? ' is-on' : ''}`} onClick={() => setCategory(t.id)}>{t.icon} {t.name}</button>)}</div>
        </div>
      )}
      {money$ && (
        <>
          <div className="field"><div className="field-label">Moeda</div><CurrencyPills value={currency} onChange={setCurrency} /></div>
          <div className={foreign ? 'cap-grid' : ''}>
            <Field label={`Valor (${currency})`} htmlFor="ti-amount"><input id="ti-amount" className="input money-plain" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
            {foreign && <Field label={`R$ por 1 ${currency}`} htmlFor="ti-rate"><input id="ti-rate" className="input" inputMode="decimal" placeholder="Ex.: 6,20" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>}
          </div>
          {foreign && <div className="muted small">{brl ? `Em reais: ${money(brl)}` : 'Com a cotação, o total da viagem fica em reais. Use a do cartão ou a do dia.'}</div>}
        </>
      )}
      {kind !== 'mala' && (
        <div className="cap-grid">
          <Field label={kind === 'reserva' ? 'Começa em' : 'Dia'} htmlFor="ti-date"><input id="ti-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          {(kind === 'roteiro' || kind === 'reserva') && <Field label="Hora" htmlFor="ti-time"><input id="ti-time" className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>}
        </div>
      )}
      {kind === 'reserva' && (
        <>
          <div className="cap-grid">
            <Field label="Termina em" htmlFor="ti-end-date"><input id="ti-end-date" className="input" type="date" min={date} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
            <Field label="Hora" htmlFor="ti-end-time"><input id="ti-end-time" className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></Field>
          </div>
          <Field label="Código da reserva" htmlFor="ti-code"><input id="ti-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
          <Seg label="Pagamento" value={paid ? 'pago' : 'apagar'} options={[['apagar', 'A pagar'], ['pago', 'Já paguei']]} onChange={(v) => setPaid(v === 'pago')} />
          <div className="cap-grid">
            {!paid && <Field label="Pagar até" htmlFor="ti-pay"><input id="ti-pay" className="input" type="date" value={payDue} onChange={(e) => setPayDue(e.target.value)} /></Field>}
            <Field label="Cancela grátis até" htmlFor="ti-cancel"><input id="ti-cancel" className="input" type="date" value={cancelUntil} onChange={(e) => setCancelUntil(e.target.value)} /></Field>
          </div>
        </>
      )}
      {(kind === 'roteiro' || kind === 'reserva') && <Field label="Onde" htmlFor="ti-loc"><input id="ti-loc" className="input" placeholder="Endereço ou nome do lugar" value={location} onChange={(e) => setLocation(e.target.value)} /></Field>}
      {src.tx_id && <div className="muted small">Já lançado no financeiro ({moneyIn(toBRL(src), 'BRL')}).</div>}
      {kind !== 'mala' && <Field label="Notas" htmlFor="ti-notes"><textarea id="ti-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>}
    </Sheet>
  );
}
