import { useMemo, useState } from 'react';
import { useFin } from '../lib/finStore';
import {
  addMonths, budgetRows, category, currentInvoiceRef, dayLabel, forecast, invoice, isoDate, limitUsed, methodName,
  monthAgenda, monthLabel, monthOf, monthShort, money, cashMonth
} from '../lib/fin';
import BillRow from '../components/BillRow';
import { BudgetSheet, Seg } from '../components/FinSheets';
import { IconBack, IconChevron, IconPlus } from '../components/Icons';

const TABS = [['resumo', 'Resumo'], ['contas', 'Contas'], ['extrato', 'Extrato'], ['cartoes', 'Cartões']];

function MonthBar({ ref_, setRef }) {
  return (
    <div className="month-bar">
      <button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => setRef(addMonths(ref_, -1))}><IconBack size={20} /></button>
      <button type="button" className="month-name" onClick={() => setRef(monthOf(isoDate()))}>{monthLabel(ref_)}</button>
      <button type="button" className="icon-btn" aria-label="Próximo mês" onClick={() => setRef(addMonths(ref_, 1))}><IconChevron size={20} /></button>
    </div>
  );
}

function Group({ title, tone, items, onOpen, today }) {
  if (!items.length) return null;
  const total = items.reduce((a, x) => a + (x.left ?? x.amount), 0);
  return (
    <section className="section">
      <h2 className={`section-title tone-${tone || 'muted'}`}>{title} <span className="count">{money(total)}</span></h2>
      <div className="card list">{items.map((x) => <BillRow key={x.key} item={x} onOpen={onOpen} today={today} />)}</div>
    </section>
  );
}

function Summary({ ref_, data, today, onNewTx, onGoTab, cardsById }) {
  const fin = useFin();
  const f = useMemo(() => forecast(ref_, data, today), [ref_, data, today]);
  const rows = useMemo(() => budgetRows(ref_, data.txs, cardsById), [ref_, data.txs, cardsById, fin.categories]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editing, setEditing] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const alerts = rows.filter((r) => r.status === 'passou' || r.status === 'perto');
  const list = showAll ? rows : rows.slice(0, 7);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.spent, r.budget)));
  return (
    <>
      <div className="stats">
        <div className="stat"><div className="stat-n money-n tone-accent">{money(f.summary.income)}</div><div className="stat-l">entrou</div></div>
        <div className="stat"><div className="stat-n money-n">{money(f.summary.expense)}</div><div className="stat-l">saiu</div></div>
        <div className="stat"><div className={`stat-n money-n${f.balance < 0 ? ' tone-warn' : ''}`}>{money(f.balance)}</div><div className="stat-l">saldo previsto</div></div>
      </div>
      <button type="button" className="card fin-callout" onClick={() => onGoTab('contas')}>
        <span><strong>{money(f.toPay)}</strong> ainda a pagar{f.toReceive ? <> · <strong>{money(f.toReceive)}</strong> a receber</> : null}</span>
        <IconChevron size={16} />
      </button>
      {alerts.length > 0 && (
        <div className="card fin-callout tone-warn-box">
          <span>{alerts.map((r) => `${r.cat.name} ${r.status === 'passou' ? 'passou do limite' : `em ${Math.round(r.pct * 100)}%`}`).join(' · ')}</span>
        </div>
      )}
      {rows.length > 0 ? (
        <section className="section">
          <h2 className="section-title tone-muted">Orçamento do mês <span className="count">toque para pôr limite</span></h2>
          <div className="card cat-bars">
            {list.map((r) => (
              <button key={r.cat.id} type="button" className={`cat-bar as-btn is-${r.status}`} onClick={() => setEditing(r)}>
                <div className="cat-bar-top">
                  <span>{r.cat.icon} {r.cat.name}</span>
                  <span className="mono">{money(r.spent)}{r.budget ? <span className="muted"> / {money(r.budget)}</span> : null}</span>
                </div>
                <div className="cat-bar-track">
                  <span style={{ width: `${Math.max(2, Math.min(100, (r.spent / (r.budget || max)) * 100))}%` }} />
                </div>
                {r.avg > 0 && <div className="muted small">média {money(r.avg)}</div>}
              </button>
            ))}
          </div>
          {rows.length > 7 && <button type="button" className="link-btn" onClick={() => setShowAll(!showAll)}>{showAll ? 'Mostrar menos' : `Ver todas (${rows.length})`}</button>}
        </section>
      ) : (
        <div className="empty">
          <div className="empty-title">Nada lançado em {monthLabel(ref_)}.</div>
          <p>Toque no botão do centro e mande a foto de uma nota, ou lance aqui.</p>
          <button type="button" className="btn btn-primary" onClick={onNewTx}><IconPlus size={18} />Lançar</button>
        </div>
      )}
      {editing && <BudgetSheet row={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Bills({ ref_, data, today, onOpenItem, onNewBill, bills }) {
  const ag = useMemo(() => monthAgenda(ref_, data, today), [ref_, data, today]);
  const late = ag.filter((x) => x.status === 'vencido' && !x.income);
  const toPay = ag.filter((x) => x.status === 'pendente' && !x.income);
  const toReceive = ag.filter((x) => x.status !== 'pago' && x.income);
  const done = ag.filter((x) => x.status === 'pago');
  const fixed = bills.filter((b) => b.recurrence === 'mensal' && b.active && (!b.ends_on || b.ends_on >= ref_)).sort((a, b) => (a.due_day || 0) - (b.due_day || 0));
  return (
    <>
      <div className="row-end"><button type="button" className="btn btn-soft" onClick={onNewBill}><IconPlus size={18} />Nova conta</button></div>
      {!ag.length && <div className="empty"><div className="empty-title">Nenhuma conta em {monthLabel(ref_)}.</div><p>Cadastre as contas fixas (aluguel, luz, internet) e os boletos. O app avisa antes de vencer.</p></div>}
      <Group title="Atrasadas" tone="warn" items={late} onOpen={onOpenItem} today={today} />
      <Group title="A pagar" tone="accent" items={toPay} onOpen={onOpenItem} today={today} />
      <Group title="A receber" items={toReceive} onOpen={onOpenItem} today={today} />
      <Group title="Pagas e recebidas" items={done} onOpen={onOpenItem} today={today} />
      {fixed.length > 0 && (
        <section className="section">
          <h2 className="section-title tone-muted">Contas fixas <span className="count">{fixed.length}</span></h2>
          <div className="card list">
            {fixed.map((b) => (
              <button key={b.id} type="button" className="tx-row" onClick={() => onOpenItem({ type: 'bill', bill: b })}>
                <span className="bill-icon" aria-hidden="true">{category(b.category).icon}</span>
                <span className="bill-body"><span className="bill-name">{b.name}</span><span className="bill-sub">dia {b.due_day} · {b.auto ? 'automático' : methodName(b.method)}</span></span>
                <span className={`bill-amount${b.kind === 'entrada' ? ' tone-accent' : ''}`}>{money(b.amount_cents)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Statement({ ref_, txs, cardsById, onOpenTx }) {
  const [filter, setFilter] = useState('todos');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return txs
      .filter((t) => t.kind !== 'fatura' && cashMonth(t, cardsById) === ref_)
      .filter((t) => filter === 'todos' || (filter === 'cartao' ? t.method === 'cartao' : t.kind === filter))
      .filter((t) => !s || `${t.description || ''} ${category(t.category).name}`.toLowerCase().includes(s))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [txs, cardsById, ref_, filter, q]);
  const byDay = useMemo(() => {
    const m = new Map();
    for (const t of list) { if (!m.has(t.date)) m.set(t.date, []); m.get(t.date).push(t); }
    return [...m.entries()];
  }, [list]);
  return (
    <>
      <Seg label="Filtro" value={filter} options={[['todos', 'Tudo'], ['saida', 'Gastos'], ['entrada', 'Receitas'], ['cartao', 'Cartão']]} onChange={setFilter} />
      <input className="input search-in" type="search" placeholder="Buscar no mês" aria-label="Buscar no mês" value={q} onChange={(e) => setQ(e.target.value)} />
      {!list.length && <div className="empty"><div className="empty-title">Nenhum lançamento.</div></div>}
      {byDay.map(([day, items]) => (
        <section key={day} className="section">
          <h2 className="section-title tone-muted">{dayLabel(day)}</h2>
          <div className="card list">
            {items.map((t) => (
              <button key={t.id} type="button" className="tx-row" onClick={() => onOpenTx(t)}>
                <span className="bill-icon" aria-hidden="true">{category(t.category).icon}</span>
                <span className="bill-body">
                  <span className="bill-name">{t.description || category(t.category).name}</span>
                  <span className="bill-sub">
                    {t.method === 'cartao' ? `${cardsById[t.card_id]?.name || 'Cartão'}` : methodName(t.method)}
                    {!t.paid && t.method !== 'cartao' ? ' · agendado' : ''}
                    {t.source && !['manual', 'importado'].includes(t.source) ? ` · por ${t.source}` : ''}
                  </span>
                </span>
                <span className={`bill-amount${t.kind === 'entrada' ? ' tone-accent' : ''}`}>{t.kind === 'entrada' ? '+' : '−'}{money(t.amount_cents)}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function Cards({ cards, txs, today, onOpenTx, onEditCard, onNewCard, onOpenItem }) {
  if (!cards.length) {
    return (
      <div className="empty">
        <div className="empty-title">Nenhum cartão.</div>
        <p>Cadastre seus cartões com o dia de fechamento e de vencimento. As compras caem na fatura certa sozinhas.</p>
        <button type="button" className="btn btn-primary" onClick={onNewCard}><IconPlus size={18} />Novo cartão</button>
      </div>
    );
  }
  return (
    <>
      <div className="row-end"><button type="button" className="btn btn-soft" onClick={onNewCard}><IconPlus size={18} />Novo cartão</button></div>
      {cards.map((c) => {
        const cur = currentInvoiceRef(c, today);
        const prev = invoice(c, addMonths(cur, -1), txs, today);
        const f = prev.left > 0 ? prev : invoice(c, cur, txs, today);
        const used = limitUsed(c, txs);
        const next = [1, 2, 3].map((i) => invoice(c, addMonths(f.ref, i), txs, today)).filter((x) => x.total);
        const item = { key: `card:${c.id}:${f.ref}`, type: 'invoice', id: c.id, ref: f.ref, card: c, invoice: f, name: `Fatura ${c.name}`, icon: '💳', amount: f.total, left: f.left, due: f.due, income: false, method: 'boleto', status: f.status === 'paga' ? 'pago' : f.status === 'vencida' ? 'vencido' : 'pendente' };
        return (
          <section key={c.id} className="section">
            <button type="button" className="section-title as-btn tone-accent" onClick={() => onEditCard(c)}>{c.name} <span className="count">fecha {c.closing_day} · vence {c.due_day}</span></button>
            <div className="card card-pad">
              <div className="inv-top">
                <div>
                  <div className="eyebrow">Fatura de {monthShort(f.ref)} · {f.status}</div>
                  <div className="inv-total">{money(f.total)}</div>
                  <div className="muted small">vence {dayLabel(f.due)}{f.paid ? ` · pago ${money(f.paid)}` : ''}</div>
                </div>
              </div>
              {c.limit_cents > 0 && (
                <div className="limit">
                  <div className="cat-bar-track"><span style={{ width: `${Math.min(100, (used / c.limit_cents) * 100)}%` }} /></div>
                  <div className="muted small">Usado {money(used)} · disponível {money(Math.max(0, c.limit_cents - used))}</div>
                </div>
              )}
              {f.total > 0 && f.left > 0 && f.status !== 'aberta' && <BillRow item={item} onOpen={onOpenItem} today={today} />}
              {next.length > 0 && <div className="muted small">Próximas: {next.map((x) => `${monthShort(x.ref)} ${money(x.total)}`).join(' · ')}</div>}
            </div>
            {f.purchases.length > 0 && (
              <div className="card list">
                {f.purchases.slice(0, 30).map((t) => (
                  <button key={t.id} type="button" className="tx-row" onClick={() => onOpenTx(t)}>
                    <span className="bill-icon" aria-hidden="true">{category(t.category).icon}</span>
                    <span className="bill-body"><span className="bill-name">{t.description || category(t.category).name}</span><span className="bill-sub">{dayLabel(t.date)}</span></span>
                    <span className="bill-amount">{money(t.amount_cents)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

export default function Finance({ onNewTx, onOpenTx, onNewBill, onOpenBill, onNewCard, onEditCard }) {
  const fin = useFin();
  const today = isoDate();
  const [tab, setTab] = useState('resumo');
  const [ref_, setRef] = useState(monthOf(today));
  const data = useMemo(() => ({ bills: fin.bills, txs: fin.txs, cards: fin.activeCards }), [fin.bills, fin.txs, fin.activeCards]);

  const openItem = (item) => {
    if (item.type === 'bill') onOpenBill(item.bill);
    else if (item.type === 'tx') onOpenTx(item.tx);
    else if (item.type === 'invoice') setTab('cartoes');
  };

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h1 className="display">Finanças</h1>
        </div>
        <button type="button" className="icon-btn" aria-label="Novo lançamento" onClick={() => onNewTx({})}><IconPlus /></button>
      </header>
      <Seg label="Seção" value={tab} options={TABS} onChange={setTab} />
      {tab !== 'cartoes' && <MonthBar ref_={ref_} setRef={setRef} />}
      {!fin.ready && <div className="splash-inline"><div className="spinner" /></div>}
      {fin.ready && tab === 'resumo' && <Summary ref_={ref_} data={data} today={today} cardsById={fin.cardsById} onNewTx={() => onNewTx({})} onGoTab={setTab} />}
      {fin.ready && tab === 'contas' && <Bills ref_={ref_} data={data} today={today} bills={fin.bills} onOpenItem={openItem} onNewBill={() => onNewBill({})} />}
      {fin.ready && tab === 'extrato' && <Statement ref_={ref_} txs={fin.txs} cardsById={fin.cardsById} onOpenTx={onOpenTx} />}
      {fin.ready && tab === 'cartoes' && <Cards cards={fin.activeCards} txs={fin.txs} today={today} onOpenTx={onOpenTx} onEditCard={onEditCard} onNewCard={onNewCard} onOpenItem={openItem} />}
    </div>
  );
}
