import { useState } from 'react';
import Sheet from './Sheet';
import { useAgenda } from '../lib/agendaStore';
import { useStore } from '../lib/store';
import { REPEATS } from '../lib/agenda';
import { isoDate } from '../lib/fin';
import { IconTrash } from './Icons';

const REMINDERS = [[null, 'Sem aviso'], [0, 'Na hora'], [15, '15 min antes'], [60, '1 h antes'], [1440, '1 dia antes']];

/** Criar ou editar um compromisso. "day" é o dia da ocorrência tocada (para tirar só aquele dia de uma repetição). */
export default function EventSheet({ event, day, defaults = {}, onClose }) {
  const { addEvent, updateEvent, deleteEvent, skipOccurrence } = useAgenda();
  const { activeDemands, showToast } = useStore();
  const editing = !!event;
  const src = event || defaults;
  const [title, setTitle] = useState(src.title || '');
  const [date, setDate] = useState(src.date || isoDate());
  const [allDay, setAllDay] = useState(editing ? !src.start_time : false);
  const [start, setStart] = useState(src.start_time || '09:00');
  const [end, setEnd] = useState(src.end_time || '');
  const [endDate, setEndDate] = useState(src.end_date || '');
  const [location, setLocation] = useState(src.location || '');
  const [repeat, setRepeat] = useState(src.repeat || '');
  const [until, setUntil] = useState(src.until || '');
  const [remind, setRemind] = useState(editing ? src.remind_min ?? null : 60);
  const [demandId, setDemandId] = useState(src.demand_id ?? null);
  const [notes, setNotes] = useState(src.notes || '');
  const valid = title.trim() && date && (allDay || /^\d{2}:\d{2}$/.test(start));

  const save = () => {
    if (!valid) return;
    const row = {
      title: title.trim(), date, start_time: allDay ? null : start, end_time: allDay || !end ? null : end,
      end_date: endDate && endDate > date ? endDate : null, location: location.trim() || null, notes: notes.trim() || null,
      repeat, until: repeat && until ? until : null, remind_min: remind, demand_id: demandId
    };
    if (editing) updateEvent(event.id, row); else { addEvent(row); showToast('Compromisso criado'); }
    onClose();
  };

  return (
    <Sheet
      title={editing ? 'Compromisso' : 'Novo compromisso'}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {editing && <button type="button" className="btn btn-ghost" aria-label="Excluir" onClick={() => { deleteEvent(event); onClose(); }}><IconTrash /></button>}
          {editing && event.repeat && day && <button type="button" className="btn btn-ghost" onClick={() => { skipOccurrence(event, day); onClose(); }}>Só este dia</button>}
          <button type="button" className="btn btn-primary btn-grow" disabled={!valid} onClick={save}>Salvar</button>
        </div>
      )}
    >
      <div className="field">
        <label className="sr-only" htmlFor="ev-title">Título</label>
        <input id="ev-title" className="input input-lg" placeholder="Ex.: dentista, reunião com o fornecedor" autoFocus={!editing} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="cap-grid">
        <div className="field"><label className="field-label" htmlFor="ev-date">Dia</label><input id="ev-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label className="field-label" htmlFor="ev-end-date">Até (opcional)</label><input id="ev-end-date" className="input" type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} /></div>
      </div>
      <label className="toggle-row"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />Dia todo</label>
      {!allDay && (
        <div className="inline-row">
          <label className="muted" htmlFor="ev-start">Das</label>
          <input id="ev-start" className="input input-time" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          <label className="muted" htmlFor="ev-end">às</label>
          <input id="ev-end" className="input input-time" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      )}
      <div className="field">
        <div className="field-label">Aviso</div>
        <div className="chips-wrap">
          {REMINDERS.map(([v, l]) => <button key={l} type="button" className={`pill pill-sm${remind === v ? ' is-on' : ''}`} onClick={() => setRemind(v)}>{l}</button>)}
        </div>
      </div>
      <div className="field">
        <div className="field-label">Repetir</div>
        <div className="chips-wrap">
          {REPEATS.map(([v, l]) => <button key={v || 'nao'} type="button" className={`pill pill-sm${repeat === v ? ' is-on' : ''}`} onClick={() => setRepeat(v)}>{l}</button>)}
        </div>
        {repeat && <div className="inline-row"><label className="muted" htmlFor="ev-until">Até</label><input id="ev-until" className="input" type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></div>}
      </div>
      <div className="field"><label className="field-label" htmlFor="ev-loc">Local</label><input id="ev-loc" className="input" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
      {activeDemands.length > 0 && (
        <div className="field">
          <div className="field-label">Assunto</div>
          <div className="chips-scroll">
            <button type="button" className={`pill pill-sm${demandId === null ? ' is-on' : ''}`} onClick={() => setDemandId(null)}>Pessoal</button>
            {activeDemands.map((d) => (
              <button key={d.id} type="button" className={`pill pill-sm${demandId === d.id ? ' is-on' : ''}`} style={{ '--c': d.color }} onClick={() => setDemandId(d.id)}><span className="dot" />{d.name}</button>
            ))}
          </div>
        </div>
      )}
      <div className="field"><label className="field-label" htmlFor="ev-notes">Notas</label><textarea id="ev-notes" className="input notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
    </Sheet>
  );
}
