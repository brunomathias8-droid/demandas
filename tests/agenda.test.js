import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaDays, occurrences } from '../src/lib/agenda.js';

test('repetições', () => {
  assert.deepEqual(occurrences({ date: '2026-12-01', repeat: 'semana' }, '2026-12-10', '2026-12-24'), ['2026-12-15', '2026-12-22']);
  assert.deepEqual(occurrences({ date: '2026-01-31', repeat: 'mes' }, '2026-02-01', '2026-03-31'), ['2026-02-28', '2026-03-31']);
  assert.deepEqual(occurrences({ date: '2020-05-10', repeat: 'ano' }, '2026-01-01', '2026-12-31'), ['2026-05-10']);
  assert.deepEqual(occurrences({ date: '2026-12-01', repeat: 'dia', until: '2026-12-03', exceptions: ['2026-12-02'] }, '2026-11-01', '2026-12-31'), ['2026-12-01', '2026-12-03']);
  assert.deepEqual(occurrences({ date: '2026-12-01' }, '2026-12-02', '2026-12-31'), []);
  assert.deepEqual(occurrences({ date: '2026-11-30', end_date: '2026-12-02' }, '2026-12-01', '2026-12-31'), ['2026-11-30']);
});

test('dia junta compromissos, iPhone, tarefas e contas em ordem', () => {
  const days = agendaDays('2026-12-14', '2026-12-15', {
    events: [{ id: 'e1', title: 'Dentista', date: '2026-12-14', start_time: '15:00' }],
    external: [{ key: 'x1', type: 'external', title: 'Reunião', date: '2026-12-14', start: '09:00' }],
    tasks: [{ key: 't1', type: 'task', title: 'Pagar IPVA', date: '2026-12-14', start: null }],
    bills: [{ key: 'b1', type: 'bill', title: 'Luz', date: '2026-12-15' }]
  });
  assert.deepEqual(days[0].items.map((i) => i.title), ['Pagar IPVA', 'Reunião', 'Dentista']);
  assert.equal(days[1].items[0].title, 'Luz');
});
