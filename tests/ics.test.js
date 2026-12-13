import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseCalendar } from '../api/_lib/ics.js';

test('calendário do iPhone: repetição, exceção, dia todo e fuso', () => {
  const text = fs.readFileSync(new URL('./fixtures/exemplo.ics', import.meta.url), 'utf8');
  const items = parseCalendar(text, '2026-12-07', '2026-12-31', 'America/Sao_Paulo');
  const reun = items.filter((i) => i.title === 'Reunião semanal');
  assert.deepEqual(reun.map((i) => i.date), ['2026-12-08', '2026-12-22', '2026-12-29']); // 15/12 cancelada
  assert.equal(reun[0].start, '09:00');
  const natal = items.find((i) => i.title === 'Natal');
  assert.equal(natal.date, '2026-12-24'); assert.equal(natal.end_date, '2026-12-25'); assert.equal(natal.start, null);
  const jantar = items.find((i) => i.title === 'Jantar');
  assert.equal(jantar.start, '19:30'); assert.equal(jantar.location, 'Centro');
});
