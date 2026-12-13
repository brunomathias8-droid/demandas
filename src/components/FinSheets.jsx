import { useState } from 'react';
import Sheet from './Sheet';
import { useFin } from '../lib/finStore';
import { useStore } from '../lib/store';
import { METHODS, categoriesFor, centsToInput, isoDate, money, monthOf, parseMoney } from '../lib/fin';
import { IconTrash } from './Icons';

/* ------------------------------ pedaços de formulário ------------------------------ */
export function Seg({ label, value, options, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} className={value === id ? 'is-on' : ''} onClick={() => onChange(id)}>{name}</button>
      ))}
    </div>
  );
}

function Pills({ label, value, options, onChange }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className="chips-wrap">
        {options.map((o) => (
          <button key={o.id} type="button" className={`pill pill-sm${value === o.id ? ' is-on' : ''}`} onClick={() => onChange(o.id)}>
            {o.icon ? `${o.icon} ` : ''}{o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function MoneyInput({ id, value, onChange, autoFocus }) {
  return (
    <div className="money-input">
      <span className="money-prefix">R$</span>
      <input id={id} className="input input-lg money" inputMode="decimal" placeholder="0,00" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Field({ label, htmlFor, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}

/* ------------------------------ lançamento ------------------------------ */
export function TxSheet({ tx, defaults = {}, onClose }) {
  const { addTx, updateTx, deleteTx, activeCards } = useFin();
  const { showToast } = useStore();
  const editing = !!tx;
  const src = tx || defaults;
  const [kind, setKind] = useState(src.kind === 'entrada' ? 'entrada' : 'saida');
  const [amount, setAmount] = useState(centsToInput(src.amount_cents));
  const [description, setDescription] = useState(src.description || '');
  const [cat, setCat] = useState(src.category || (src.kind === 'entrada' ? 'salario' : 'outros'));
  const [date, setDate] = useState(src.date || isoDate());
  const [method, setMethod] = useState(src.method || (activeCards.length ? 'cartao' : 'pix'));
  const [cardId, setCardId] = useState(src.card_id || activeCards[0]?.id || null);
  const [installments, setInstallments] = useState(String(src.installments || 1));
  const [paid, setPaid] = useState(src.paid ?? true);
  const [notes, setNotes] = useState(src.notes || '');
  const cents = parseMoney(amount);
  const isCard = kind === 'saida' && method === 'cartao';
  const valid = cents > 0 && (!isCard || cardId);

  const save = () => {
    if (!valid) return;
    const row = {
      kind, amount_cents: cents, description: description.trim(), category: cat, date,
      method: kind === 'entrada' && method === 'cartao' ? 'pix' : method,
      card_id: isCard ? cardId : null, paid: isCard ? true : paid, notes: notes.trim() || null
    };
    if (editing) updateTx(tx.id, row);
    else {
      addTx({ ...defaults, ...row, installments: isCard ? Number(installments) || 1 : null });
      showToast(kind === 'entrada' ? 'Receita lançada' : 'Gasto lançado');
    }
    onClose();
  };

  const methods = kind === 'entrada' ? METHODS.filter((m) => m.id !== 'cartao') : METHODS;
  return (
    <Sheet
      title={editing ? 'Lançamento' : 'Novo lançamento'}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {editing && <button type="button" className="btn btn-ghost" aria-label="Excluir" onClick={() => { deleteTx(tx); onClose(); }}><IconTrash /></button>}
          <button type="button" className="btn btn-primary btn-grow" disabled={!valid} onClick={save}>Salvar</button>
        </div>
      )}
    >
      <Seg label="Tipo" value={kind} options={[['saida', 'Gasto'], ['entrada', 'Receita']]} onChange={(k) => { setKind(k); setCat(k === 'entrada' ? 'salario' : 'outros'); }} />
      <Field label="Valor" htmlFor="tx-amount"><MoneyInput id="tx-amount" value={amount} onChange={setAmount} autoFocus={!editing} /></Field>
      <Field label="Descrição" htmlFor="tx-desc">
        <input id="tx-desc" className="input" placeholder={kind === 'entrada' ? 'Ex.: salário' : 'Ex.: posto, mercado, farmácia'} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Pills label="Categoria" value={cat} options={categoriesFor(kind)} onChange={setCat} />
      <Field label="Data" htmlFor="tx-date"><input id="tx-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Pills label="Forma" value={method} options={methods} onChange={setMethod} />
      {isCard && (
        activeCards.length ? (
          <>
            <Pills label="Cartão" value={cardId} options={activeCards} onChange={setCardId} />
            {!editing && (
              <Field label="Parcelas" htmlFor="tx-inst">
                <input id="tx-inst" className="input input-time" type="number" min="1" max="48" inputMode="numeric" value={installments} onChange={(e) => setInstallments(e.target.value)} />
              </Field>
            )}
          </>
        ) : <div className="hint tone-warn">Cadastre um cartão em Finanças › Cartões.</div>
      )}
      {!isCard && (
        <label className="toggle-row">
          <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          {kind === 'entrada' ? 'Já recebi' : 'Já paguei'}
        </label>
      )}
      <Field label="Notas" htmlFor="tx-notes"><textarea id="tx-notes" className="input notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {tx?.raw_input && <div className="hint">Veio de: “{tx.raw_input.slice(0, 200)}”</div>}
    </Sheet>
  );
}

/* ------------------------------ conta a pagar / receber ------------------------------ */
export function BillSheet({ bill, defaults = {}, onClose }) {
  const { addBill, updateBill, deleteBill, endBill, activeCards } = useFin();
  const { showToast } = useStore();
  const editing = !!bill;
  const src = bill || defaults;
  const [kind, setKind] = useState(src.kind || 'saida');
  const [name, setName] = useState(src.name || '');
  const [amount, setAmount] = useState(centsToInput(src.amount_cents));
  const [recurrence, setRecurrence] = useState(src.recurrence || 'mensal');
  const [dueDay, setDueDay] = useState(String(src.due_day || 10));
  const [dueDate, setDueDate] = useState(src.due_date || isoDate());
  const [cat, setCat] = useState(src.category || (src.kind === 'entrada' ? 'salario' : 'contas'));
  const [method, setMethod] = useState(src.method || 'boleto');
  const [cardId, setCardId] = useState(src.card_id || activeCards[0]?.id || null);
  const [auto, setAuto] = useState(!!src.auto);
  const [barcode, setBarcode] = useState(src.barcode || '');
  const [pix, setPix] = useState(src.pix_code || '');
  const [notes, setNotes] = useState(src.notes || '');
  const cents = parseMoney(amount);
  const day = Math.max(1, Math.min(31, Number(dueDay) || 0));
  const valid = name.trim() && cents !== null && (recurrence === 'unica' ? !!dueDate : day > 0);

  const save = () => {
    if (!valid) return;
    const row = {
      kind, name: name.trim(), amount_cents: cents, recurrence, category: cat,
      due_day: recurrence === 'mensal' ? day : null, due_date: recurrence === 'unica' ? dueDate : null,
      method, card_id: method === 'cartao' ? cardId : null, auto,
      barcode: barcode.replace(/\s+/g, ' ').trim() || null, pix_code: pix.trim() || null, notes: notes.trim() || null
    };
    if (editing) updateBill(bill.id, row);
    else { addBill({ ...defaults, ...row }); showToast(kind === 'entrada' ? 'Receita cadastrada' : 'Conta cadastrada'); }
    onClose();
  };

  return (
    <Sheet
      title={editing ? 'Conta' : 'Nova conta'}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {editing && <button type="button" className="btn btn-ghost" aria-label="Excluir" onClick={() => { deleteBill(bill); onClose(); }}><IconTrash /></button>}
          {editing && bill.recurrence === 'mensal' && !bill.ends_on && (
            <button type="button" className="btn btn-ghost" onClick={() => { endBill(bill); showToast('Conta encerrada a partir do mês que vem'); onClose(); }}>Encerrar</button>
          )}
          <button type="button" className="btn btn-primary btn-grow" disabled={!valid} onClick={save}>Salvar</button>
        </div>
      )}
    >
      <Seg label="Tipo" value={kind} options={[['saida', 'A pagar'], ['entrada', 'A receber']]} onChange={(k) => { setKind(k); setCat(k === 'entrada' ? 'salario' : 'contas'); }} />
      <Field label="Nome" htmlFor="b-name"><input id="b-name" className="input" placeholder={kind === 'entrada' ? 'Ex.: salário' : 'Ex.: luz, aluguel, IPVA'} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Valor" htmlFor="b-amount"><MoneyInput id="b-amount" value={amount} onChange={setAmount} /></Field>
      <Seg label="Repetição" value={recurrence} options={[['mensal', 'Todo mês'], ['unica', 'Uma vez']]} onChange={setRecurrence} />
      {recurrence === 'mensal' ? (
        <Field label="Dia do vencimento" htmlFor="b-day"><input id="b-day" className="input input-time" type="number" min="1" max="31" inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value)} /></Field>
      ) : (
        <Field label="Vencimento" htmlFor="b-date"><input id="b-date" className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
      )}
      <Pills label="Categoria" value={cat} options={categoriesFor(kind)} onChange={setCat} />
      <Pills label="Forma" value={method} options={kind === 'entrada' ? METHODS.filter((m) => m.id !== 'cartao') : METHODS} onChange={setMethod} />
      {method === 'cartao' && activeCards.length > 0 && <Pills label="Cartão" value={cardId} options={activeCards} onChange={setCardId} />}
      {method !== 'cartao' && (
        <label className="toggle-row">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          {kind === 'entrada' ? 'Cai sozinho na conta' : 'Débito automático'}
        </label>
      )}
      {kind === 'saida' && method === 'boleto' && (
        <Field label="Código de barras (opcional)" htmlFor="b-code"><input id="b-code" className="input mono" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value)} /></Field>
      )}
      {kind === 'saida' && method === 'pix' && (
        <Field label="Pix copia e cola ou chave (opcional)" htmlFor="b-pix"><input id="b-pix" className="input mono" value={pix} onChange={(e) => setPix(e.target.value)} /></Field>
      )}
      <Field label="Notas" htmlFor="b-notes"><textarea id="b-notes" className="input notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {editing && bill.ends_on && <div className="hint">Encerrada em {bill.ends_on}. Não aparece nos meses seguintes.</div>}
      {editing && bill.recurrence === 'mensal' && bill.starts_on && <div className="hint">Vale desde {bill.starts_on}.</div>}
      {!editing && recurrence === 'mensal' && <div className="hint">Começa a contar em {monthOf(isoDate())}.</div>}
    </Sheet>
  );
}

/* ------------------------------ cartão ------------------------------ */
export function CardSheet({ card, onClose }) {
  const { addCard, updateCard } = useFin();
  const editing = !!card;
  const [name, setName] = useState(card?.name || '');
  const [limit, setLimit] = useState(centsToInput(card?.limit_cents));
  const [closing, setClosing] = useState(String(card?.closing_day || ''));
  const [due, setDue] = useState(String(card?.due_day || ''));
  const c = Number(closing); const d = Number(due);
  const valid = name.trim() && c >= 1 && c <= 31 && d >= 1 && d <= 31;
  const save = () => {
    if (!valid) return;
    const row = { name: name.trim(), limit_cents: parseMoney(limit) || 0, closing_day: c, due_day: d };
    if (editing) updateCard(card.id, row); else addCard(row);
    onClose();
  };
  return (
    <Sheet
      title={editing ? 'Cartão' : 'Novo cartão'}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {editing && <button type="button" className="btn btn-ghost" onClick={() => { updateCard(card.id, { active: false }); onClose(); }}>Arquivar</button>}
          <button type="button" className="btn btn-primary btn-grow" disabled={!valid} onClick={save}>Salvar</button>
        </div>
      )}
    >
      <Field label="Nome" htmlFor="c-name"><input id="c-name" className="input" placeholder="Ex.: Nubank" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Limite" htmlFor="c-limit"><MoneyInput id="c-limit" value={limit} onChange={setLimit} /></Field>
      <div className="inline-row">
        <label className="muted" htmlFor="c-close">Fecha dia</label>
        <input id="c-close" className="input input-time" type="number" min="1" max="31" inputMode="numeric" value={closing} onChange={(e) => setClosing(e.target.value)} />
        <label className="muted" htmlFor="c-due">Vence dia</label>
        <input id="c-due" className="input input-time" type="number" min="1" max="31" inputMode="numeric" value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      <div className="hint">Compra feita no dia do fechamento ou depois entra na fatura seguinte.</div>
    </Sheet>
  );
}

/* ------------------------------ limite do mês de uma categoria ------------------------------ */
export function BudgetSheet({ row, onClose }) {
  const { setBudget } = useFin();
  const [amount, setAmount] = useState(centsToInput(row.budget || null));
  const cents = parseMoney(amount);
  const save = (v) => { setBudget(row.cat, v); onClose(); };
  return (
    <Sheet
      title={`${row.cat.icon} ${row.cat.name}`}
      onClose={onClose}
      footer={(
        <div className="foot-row">
          {row.budget > 0 && <button type="button" className="btn btn-ghost" onClick={() => save(0)}>Sem limite</button>}
          <button type="button" className="btn btn-primary btn-grow" disabled={cents === null} onClick={() => save(cents)}>Salvar</button>
        </div>
      )}
    >
      <Field label="Limite por mês" htmlFor="bg-amount"><MoneyInput id="bg-amount" value={amount} onChange={setAmount} autoFocus /></Field>
      {row.avg > 0 && (
        <div className="chips-wrap">
          <button type="button" className="pill pill-sm" onClick={() => setAmount(centsToInput(Math.ceil(row.avg / 1000) * 1000))}>Média: {money(row.avg)}</button>
          <button type="button" className="pill pill-sm" onClick={() => setAmount(centsToInput(Math.ceil((row.avg * 0.9) / 1000) * 1000))}>10% abaixo da média</button>
        </div>
      )}
      <div className="hint">Neste mês: {money(row.spent)}. O aviso aparece aos 85% e ao passar do limite.</div>
    </Sheet>
  );
}
