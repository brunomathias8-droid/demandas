import test from 'node:test';
import assert from 'node:assert/strict';
import { mapRitmo } from '../src/lib/ritmo.js';
import { budgetRows, expandInstallments, finToRecord, setUserCategories } from '../src/lib/fin.js';

const boot = {
  casa: { categorias: [{ id: 'mercado', nome: 'Mercado', ic: '🛒', tipo: 'saida', grupo: 'essencial', orc: 150000 }, { id: 'pets', nome: 'Pets', ic: '🐶', tipo: 'saida', orc: 0 }] },
  cartoes: [{ id: 'K1', nome: 'Nubank', limite: 500000, fecha: 3, vence: 10, ativo: true }],
  contas: [
    { id: 'C1', nome: 'Luz', tipo: 'saida', v: 18000, vence: 8, cat: 'contas', forma: 'boleto', ativa: true, em: '2026-03-02T10:00:00Z' },
    { id: 'C2', nome: 'Tesouro', tipo: 'aporte', v: 50000, vence: 5, ativa: true }
  ],
  lancamentos: [
    { id: 'L1', dia: '2026-12-05', tipo: 'saida', v: 10000, desc: 'Mercado', cat: 'mercado', forma: 'cartao', cartao: 'K1', pago: true, parc: '1/2', grupo: 'G1' },
    { id: 'L2', dia: '2027-01-05', tipo: 'saida', v: 10000, desc: 'Mercado', cat: 'mercado', forma: 'cartao', cartao: 'K1', pago: true, parc: '2/2', grupo: 'G1' },
    { id: 'L3', dia: '2026-12-08', tipo: 'saida', v: 18500, desc: 'Luz', cat: 'contas', forma: 'boleto', pago: true, conta: 'C1', ref: '2026-12' },
    { id: 'L4', dia: '2026-12-10', tipo: 'fatura', v: 5000, cartao: 'K1', ref: '2026-12', pago: true },
    { id: 'L5', dia: '2026-12-10', tipo: 'aporte', v: 50000 },
    { id: 'L6', dia: '2026-12-11', tipo: 'saida', v: 100, excluido: true }
  ]
};

test('RitMo: cartões, contas, lançamentos e categorias', () => {
  const m = mapRitmo(boot);
  assert.equal(m.cards.length, 1);
  assert.equal(m.bills.length, 1); // aporte fica de fora
  assert.equal(m.bills[0].starts_on, '2026-03');
  assert.equal(m.txs.length, 4);
  assert.equal(m.skipped, 1);
  const [a, b] = m.txs.filter((t) => t.group_id);
  assert.equal(a.group_id, b.group_id);
  assert.equal(a.card_id, m.cards[0].id);
  const luz = m.txs.find((t) => t.import_ref === 'ritmo:L3');
  assert.equal(luz.bill_id, m.bills[0].id); assert.equal(luz.ref_month, '2026-12');
  assert.deepEqual(m.categories.map((c) => c.key), ['mercado', 'pets']);
});

test('RitMo: importar de novo reaproveita os ids', () => {
  const first = mapRitmo(boot);
  const again = mapRitmo(boot, { cards: first.cards, bills: first.bills, txs: first.txs });
  assert.equal(again.cards[0].id, first.cards[0].id);
  assert.equal(again.txs[0].id, first.txs[0].id);
});

test('foto de nota vira gasto; boleto vira conta', () => {
  const g = finToRecord({ tipo: 'gasto', descricao: 'Posto', amount_cents: 8590, date: '2026-12-13', category: 'transporte', method: 'cartao', card_id: 'k', installments: 1 }, { source: 'foto', today: '2026-12-13' });
  assert.equal(g.table, 'txs'); assert.equal(g.row.paid, true); assert.equal(g.row.card_id, 'k');
  const b = finToRecord({ tipo: 'conta_pagar', descricao: 'IPVA', amount_cents: 123456, date: '2026-12-20', category: 'impostos', method: null, barcode: '8364', monthly: false }, { source: 'foto', today: '2026-12-13' });
  assert.equal(b.table, 'bills'); assert.equal(b.row.recurrence, 'unica'); assert.equal(b.row.due_date, '2026-12-20'); assert.equal(b.row.method, 'boleto');
  const futuro = finToRecord({ tipo: 'gasto', descricao: 'Pix agendado', amount_cents: 100, date: '2026-12-20', method: 'pix' }, { today: '2026-12-13' });
  assert.equal(futuro.row.paid, false);
});

test('parcelas e orçamento', () => {
  const rows = expandInstallments({ amount_cents: 1000, method: 'cartao', installments: 3, date: '2026-12-13', description: 'Tênis' });
  assert.equal(rows.length, 3); assert.equal(rows[2].description, 'Tênis (3/3)');
  setUserCategories([{ key: 'mercado', name: 'Mercado', budget_cents: 10000 }]);
  const txs = [{ date: '2026-12-02', kind: 'saida', amount_cents: 9000, category: 'mercado', method: 'pix', paid: true }];
  const r = budgetRows('2026-12', txs, {}).find((x) => x.cat.id === 'mercado');
  assert.equal(r.status, 'perto');
  setUserCategories([]);
});
