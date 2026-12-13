import { useState } from 'react';
import { useCasa } from '../lib/casaStore';
import { habitDue, habitRate, habitStreak } from '../lib/casa';
import { addDaysISO, isoDate } from '../lib/fin';
import { Seg } from '../components/FinSheets';
import { IconBack, IconCheck, IconTrash } from '../components/Icons';

const WD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WD_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Lista de compras: mercado e coisas para a casa. Toque marca como comprado. */
function Compras() {
  const { shopping, addShopping, toggleShopping, deleteShopping, clearBought } = useCasa();
  const [list, setList] = useState('mercado');
  const [text, setText] = useState('');
  const mine = shopping.filter((s) => s.list === list);
  const open = mine.filter((s) => !s.done);
  const bought = mine.filter((s) => s.done);
  const add = (e) => {
    e.preventDefault();
    // aceita vários de uma vez, separados por vírgula ou linha: "leite, pão, 2 kg de arroz"
    const parts = text.split(/[,\n]/).map((t) => t.trim()).filter(Boolean);
    const known = new Set(open.map((s) => s.title.toLowerCase()));
    const rows = parts.filter((t) => !known.has(t.toLowerCase())).map((title) => ({ title, list }));
    if (rows.length) addShopping(rows);
    setText('');
  };
  const row = (s) => (
    <div key={s.id} className={`task-row${s.done ? ' is-done' : ''}`}>
      <button type="button" className="check" aria-pressed={s.done} aria-label={s.done ? `Voltar para a lista: ${s.title}` : `Comprado: ${s.title}`} onClick={() => toggleShopping(s)}>
        <span className="check-box">{s.done && <IconCheck />}</span>
      </button>
      <span className="task-body"><span className="task-title">{s.title}</span></span>
      <button type="button" className="row-x" aria-label={`Apagar ${s.title}`} onClick={() => deleteShopping(s)}>×</button>
    </div>
  );
  return (
    <>
      <Seg label="Lista" value={list} options={[['mercado', 'Mercado'], ['casa', 'Para a casa']]} onChange={setList} />
      <form className="quick-add" onSubmit={add}>
        <input className="input" placeholder={list === 'mercado' ? 'Ex.: leite, pão, café' : 'Ex.: lâmpada, cortina'} aria-label="Item para comprar" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={!text.trim()}>Pôr</button>
      </form>
      {open.length > 0 ? <div className="card list">{open.map(row)}</div> : <div className="muted small">Lista vazia. Escreva vários itens separados por vírgula.</div>}
      {bought.length > 0 && (
        <section className="section">
          <div className="row-between">
            <h2 className="section-title tone-muted">Comprados <span className="count">{bought.length}</span></h2>
            <button type="button" className="link-btn" onClick={() => clearBought(list)}>Limpar</button>
          </div>
          <div className="card list">{bought.map(row)}</div>
        </section>
      )}
    </>
  );
}

/** Marcar os hábitos de hoje (ou de ontem, que muitas vezes fica para depois). */
export function HabitsToday({ compact }) {
  const { habits, logs, toggleHabit } = useCasa();
  const today = isoDate();
  const [day, setDay] = useState(today);
  const due = habits.filter((h) => habitDue(h, day));
  if (compact && !habits.some((h) => habitDue(h, today))) return null;
  return (
    <>
      {!compact && (
        <Seg label="Dia" value={day} options={[[addDaysISO(today, -1), 'Ontem'], [today, 'Hoje']]} onChange={setDay} />
      )}
      {due.length ? (
        <div className="habit-grid">
          {due.map((h) => {
            const on = logs.some((l) => l.habit_id === h.id && l.date === day);
            const streak = habitStreak(h, logs, today);
            return (
              <button key={h.id} type="button" className={`habit${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleHabit(h, day)}>
                <span className="habit-icon" aria-hidden="true">{h.icon || (on ? '✓' : '○')}</span>
                <span className="habit-name">{h.title}</span>
                {streak > 1 && <span className="habit-streak">{streak} dias seguidos</span>}
              </button>
            );
          })}
        </div>
      ) : !compact && <div className="muted small">Nenhum hábito para este dia.</div>}
    </>
  );
}

function Habitos() {
  const { habits, logs, addHabit, updateHabit, deleteHabit } = useCasa();
  const today = isoDate();
  const [text, setText] = useState('');
  const [icon, setIcon] = useState('');
  const add = (e) => { e.preventDefault(); const t = text.trim(); if (!t) return; addHabit({ title: t, icon: icon.trim() || null, position: habits.length }); setText(''); setIcon(''); };
  const toggleDay = (h, d) => {
    const days = h.days || [0, 1, 2, 3, 4, 5, 6];
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
    if (next.length) updateHabit(h.id, { days: next });
  };
  return (
    <>
      <HabitsToday />
      <section className="section">
        <h2 className="section-title tone-muted">Meus hábitos</h2>
        <form className="quick-add" onSubmit={add}>
          <input className="input input-emoji" placeholder="🙂" aria-label="Ícone (opcional)" maxLength={4} value={icon} onChange={(e) => setIcon(e.target.value)} />
          <input className="input" placeholder="Ex.: beber 2 litros de água, ler 10 páginas" aria-label="Novo hábito" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={!text.trim()}>Criar</button>
        </form>
        {habits.length > 0 && (
          <div className="card list">
            {habits.map((h) => {
              const r = habitRate(h, logs, today, 30);
              const days = h.days || [0, 1, 2, 3, 4, 5, 6];
              return (
                <div key={h.id} className="habit-row">
                  <div className="row-between">
                    <span className="bill-name">{h.icon ? `${h.icon} ` : ''}{h.title}</span>
                    <button type="button" className="icon-btn" aria-label={`Excluir ${h.title}`} onClick={() => deleteHabit(h)}><IconTrash size={16} /></button>
                  </div>
                  <div className="row-between">
                    <div className="wd-pick" role="group" aria-label="Dias da semana">
                      {WD.map((l, i) => <button key={i} type="button" aria-label={WD_LONG[i]} aria-pressed={days.includes(i)} className={days.includes(i) ? 'is-on' : ''} onClick={() => toggleDay(h, i)}>{l}</button>)}
                    </div>
                    <span className="muted small">{r.due ? `${r.pct}% em 30 dias` : ''}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

export default function Casa({ onBack, initialTab = 'compras' }) {
  const [tab, setTab] = useState(initialTab);
  return (
    <div className="screen">
      <header className="screen-head">
        <div className="head-actions"><button type="button" className="icon-btn" aria-label="Voltar" onClick={onBack}><IconBack /></button><h1 className="display">Casa e rotina</h1></div>
      </header>
      <Seg label="Parte" value={tab} options={[['compras', 'Compras'], ['habitos', 'Hábitos']]} onChange={setTab} />
      {tab === 'compras' ? <Compras /> : <Habitos />}
    </div>
  );
}
