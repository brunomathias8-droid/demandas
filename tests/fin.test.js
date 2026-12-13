// node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceRef, invoice, monthSummary, monthAgenda, upcomingBills, forecast, parseMoney, splitInstallments, installmentDates, dayOfMonth } from '../src/lib/fin.js';

const card = { id: 'k1', name: 'Nubank', closing_day: 3, due_day: 10, active: true };
const cardLate = { id: 'k2', name: 'Inter', closing_day: 25, due_day: 5, active: true };

test('fatura: compra antes e no dia do fechamento', () => {
  assert.equal(invoiceRef(card, '2026-12-02'), '2026-12');
  assert.equal(invoiceRef(card, '2026-12-03'), '2027-01');
  assert.equal(invoiceRef(cardLate, '2026-12-24'), '2027-01');
  assert.equal(invoiceRef(cardLate, '2026-12-25'), '2027-02');
});

test('dinheiro em texto vira centavos', () => {
  assert.equal(parseMoney('85'), 8500);
  assert.equal(parseMoney('85,9'), 8590);
  assert.equal(parseMoney('R$ 1.234,56'), 123456);
  assert.equal(parseMoney('1234.56'), 123456);
  assert.equal(parseMoney('1.500'), 150000);
  assert.equal(parseMoney('abc'), null);
});

test('parcelas', () => {
  assert.deepEqual(splitInstallments(1000, 3), [334, 333, 333]);
  assert.deepEqual(installmentDates('2026-01-31', 3), ['2026-01-31', '2026-02-28', '2026-03-31']);
  assert.equal(dayOfMonth('2026-02', 31), '2026-02-28');
});

const txs = [
  { id: 't1', date: '2026-12-05', kind: 'saida', amount_cents: 10000, category: 'mercado', method: 'cartao', card_id: 'k1', paid: true },
  { id: 't2', date: '2026-12-01', kind: 'saida', amount_cents: 5000, category: 'delivery', method: 'cartao', card_id: 'k1', paid: true },
  { id: 't3', date: '2026-12-05', kind: 'entrada', amount_cents: 500000, category: 'salario', method: 'pix', paid: true },
  { id: 't4', date: '2026-12-08', kind: 'saida', amount_cents: 20000, category: 'contas', method: 'pix', bill_id: 'b1', ref_month: '2026-12', paid: true },
  { id: 't5', date: '2026-12-10', kind: 'fatura', amount_cents: 5000, method: 'pix', card_id: 'k1', ref_month: '2026-12', paid: true }
];
const bills = [
  { id: 'b1', name: 'Luz', kind: 'saida', amount_cents: 18000, category: 'contas', method: 'boleto', recurrence: 'mensal', due_day: 8, starts_on: '2026-12', active: true },
  { id: 'b2', name: 'Aluguel', kind: 'saida', amount_cents: 200000, category: 'moradia', method: 'pix', recurrence: 'mensal', due_day: 15, starts_on: '2026-12', active: true },
  { id: 'b3', name: 'IPTU', kind: 'saida', amount_cents: 30000, category: 'impostos', method: 'boleto', recurrence: 'unica', due_date: '2026-12-11', active: true }
];
const cardsById = { k1: card };

test('regime de caixa: compra no cartão conta no mês da fatura; pagar fatura não é despesa', () => {
  const dez = monthSummary('2026-12', txs, cardsById);
  assert.equal(dez.expense, 5000 + 20000);
  assert.equal(dez.income, 500000);
  const jan = monthSummary('2027-01', txs, cardsById);
  assert.equal(jan.expense, 10000);
});

test('fatura paga e fatura aberta', () => {
  const f = invoice(card, '2026-12', txs, '2026-12-13');
  assert.equal(f.total, 5000); assert.equal(f.status, 'paga');
  const j = invoice(card, '2027-01', txs, '2026-12-13');
  assert.equal(j.total, 10000); assert.equal(j.status, 'aberta');
});

test('agenda do mês e contas da semana', () => {
  const data = { bills, txs, cards: [card] };
  const ag = monthAgenda('2026-12', data, '2026-12-13');
  const by = Object.fromEntries(ag.map((x) => [x.name, x.status]));
  assert.equal(by.Luz, 'pago');
  assert.equal(by.IPTU, 'vencido');
  assert.equal(by.Aluguel, 'pendente');
  const up = upcomingBills(data, '2026-12-13', 7).map((x) => x.name);
  assert.ok(up.includes('IPTU') && up.includes('Aluguel'));
  assert.ok(!up.includes('Luz'));
  assert.equal(up[0], 'IPTU');
  const fc = forecast('2026-12', data, '2026-12-13');
  assert.equal(fc.balance, 500000 - 25000 - 200000 - 30000);
});
