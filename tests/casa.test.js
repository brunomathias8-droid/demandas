import { test } from 'node:test';
import assert from 'node:assert/strict';
import { habitDue, habitRate, habitStreak, itinerary, toBRL, tripAgendaItems, tripStatus, tripTotals } from '../src/lib/casa.js';

const trip = { id: 'v1', name: 'Lisboa', start_date: '2027-03-10', end_date: '2027-03-14', currency: 'EUR', budget_cents: 1000000 };
const items = [
  { id: 'r1', trip_id: 'v1', kind: 'reserva', title: 'Hotel', date: '2027-03-10', time: '15:00', amount_cents: 50000, currency: 'EUR', rate: 6, paid: false, pay_due: '2027-02-01', cancel_until: '2027-03-01', position: 0 },
  { id: 'r2', trip_id: 'v1', kind: 'reserva', title: 'Voo', date: '2027-03-09', amount_cents: 400000, currency: 'BRL', paid: true, position: 0 },
  { id: 'g1', trip_id: 'v1', kind: 'gasto', title: 'Jantar', date: '2027-03-11', amount_cents: 4000, currency: 'EUR', rate: null, position: 0 },
  { id: 'a1', trip_id: 'v1', kind: 'roteiro', title: 'Museu', date: '2027-03-11', time: '10:00', position: 0 },
  { id: 'm1', trip_id: 'v1', kind: 'mala', title: 'Casaco', done: true, position: 0 },
  { id: 'm2', trip_id: 'v1', kind: 'mala', title: 'Carregador', done: false, position: 1 }
];

test('fase da viagem', () => {
  assert.deepEqual(tripStatus(trip, '2027-03-01'), { phase: 'antes', days: 9 });
  assert.deepEqual(tripStatus(trip, '2027-03-12'), { phase: 'durante', day: 3, total: 5 });
  assert.equal(tripStatus(trip, '2027-03-20').phase, 'depois');
});

test('totais em reais; valor sem cotação fica de fora e é contado', () => {
  assert.equal(toBRL(items[0]), 300000);
  const t = tripTotals(trip, items);
  assert.equal(t.reservas, 700000);
  assert.equal(t.aPagar, 300000);
  assert.equal(t.gasto, 0);
  assert.equal(t.semCotacao, 1);
  assert.equal(t.sobra, 300000);
  assert.deepEqual(t.mala, { feitos: 1, total: 2 });
});

test('roteiro por dia e itens na agenda (dias da viagem, programa e prazos)', () => {
  const days = itinerary(trip, items);
  assert.equal(days.length, 5);
  assert.deepEqual(days[0].items.map((x) => x.title), ['Hotel']);
  assert.deepEqual(days[1].items.map((x) => x.title), ['Museu']);
  const ag = tripAgendaItems([trip], items, '2027-01-01', '2027-03-31');
  assert.equal(ag.filter((x) => x.type === 'trip').length, 5);
  const titles = ag.filter((x) => x.type === 'trip_item').map((x) => x.title);
  assert.ok(titles.includes('Pagar: Hotel'));
  assert.ok(titles.includes('Último dia para cancelar grátis: Hotel'));
  assert.ok(titles.some((t) => t.includes('Voo')));
});

test('hábitos: dias da semana, sequência e taxa', () => {
  const h = { id: 'h1', days: [1, 2, 3, 4, 5], created_at: '2027-01-01T00:00:00Z' }; // dias úteis
  assert.equal(habitDue(h, '2027-01-09'), false); // sábado
  assert.equal(habitDue(h, '2027-01-11'), true); // segunda
  const logs = ['2027-01-07', '2027-01-08', '2027-01-11'].map((date) => ({ habit_id: 'h1', date }));
  // terça 12/01 ainda não marcada não quebra; fim de semana não conta
  assert.equal(habitStreak(h, logs, '2027-01-12'), 3);
  assert.equal(habitStreak(h, logs, '2027-01-13'), 0);
  const r = habitRate(h, logs, '2027-01-11', 7);
  assert.equal(r.ok, 3);
});
