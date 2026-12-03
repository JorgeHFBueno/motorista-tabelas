import assert from 'node:assert/strict';
import test from 'node:test';
import {
  camposDoForm, dataBr, filtrarManutencoes, formVazio, hojeIso, manutencaoDoDocumento, ordenarManutencoes, validarManutencao,
  type ManutencaoAlmoxarifado,
} from '../src/features/almoxarifado/manutencoesDominio';

// Almoxarifado › Manutenções (2026-12-02; The Manuscript, almoxarifado-manutencoes.md).
const agora = new Date(2026, 11, 2, 10, 0);
const m = (id: string, numeroItem: string, data: string, extra: Partial<ManutencaoAlmoxarifado> = {}): ManutencaoAlmoxarifado =>
  ({ id, numeroItem, nomeItem: 'Furadeira', descricao: 'Troca da escova', data, emUsoPor: '', criadoPor: null, atualizadoPor: null, ...extra });

test('almoxarifado: a new form starts today and empty', () => {
  assert.deepEqual(formVazio(agora), { numeroItem: '', nomeItem: '', descricao: '', data: '2026-12-02', emUsoPor: '' });
  assert.equal(hojeIso(agora), '2026-12-02');
});

test('almoxarifado: validation asks for every field but "Em uso por", within limits, and no future date', () => {
  const ok = { numeroItem: ' 012 ', nomeItem: 'Furadeira', descricao: 'Troca da escova', data: '2026-12-01', emUsoPor: '' };
  assert.equal(validarManutencao(ok, agora), null);
  assert.equal(validarManutencao({ ...ok, data: '2026-12-02' }, agora), null);
  assert.match(validarManutencao({ ...ok, numeroItem: '  ' }, agora) ?? '', /número/);
  assert.match(validarManutencao({ ...ok, numeroItem: 'x'.repeat(41) }, agora) ?? '', /número/);
  assert.match(validarManutencao({ ...ok, nomeItem: '' }, agora) ?? '', /nome/);
  assert.match(validarManutencao({ ...ok, descricao: ' ' }, agora) ?? '', /o que foi feito/i);
  assert.match(validarManutencao({ ...ok, descricao: 'x'.repeat(2001) }, agora) ?? '', /o que foi feito/i);
  assert.match(validarManutencao({ ...ok, data: '' }, agora) ?? '', /quando/);
  assert.match(validarManutencao({ ...ok, data: '2026-12-03' }, agora) ?? '', /futuro/);
  assert.deepEqual(camposDoForm(ok), { ...ok, numeroItem: '012' });
  assert.equal(validarManutencao({ ...ok, emUsoPor: 'x'.repeat(201) }, agora)?.includes('Em uso por'), true);
  assert.equal(camposDoForm({ ...ok, emUsoPor: '  Ana   Lima ' }).emUsoPor, 'Ana Lima');
});

test('almoxarifado: newest first, then by item number (numeric)', () => {
  const lista = ordenarManutencoes([m('a', '10', '2026-11-30'), m('b', '9', '2026-12-01'), m('c', '2', '2026-11-30')]);
  assert.deepEqual(lista.map((x) => x.id), ['b', 'c', 'a']);
});

test('almoxarifado: search ignores case and accents over number, name, what was done and who uses it', () => {
  const lista = [m('a', 'FER-01', '2026-12-01', { nomeItem: 'Betoneira', descricao: 'Troca da correia' }), m('b', 'FER-02', '2026-12-01', { emUsoPor: 'João Silva' })];
  assert.deepEqual(filtrarManutencoes(lista, 'joao').map((x) => x.id), ['b']);
  assert.deepEqual(filtrarManutencoes(lista, 'betoneira').map((x) => x.id), ['a']);
  assert.deepEqual(filtrarManutencoes(lista, 'fer-02').map((x) => x.id), ['b']);
  assert.deepEqual(filtrarManutencoes(lista, 'escova').map((x) => x.id), ['b']);
  assert.equal(filtrarManutencoes(lista, '  ').length, 2);
});

test('almoxarifado: a document is read defensively; dates show as dd/mm/aaaa', () => {
  const lido = manutencaoDoDocumento('x', { numeroItem: '7', nomeItem: 'Esmerilhadeira', descricao: 'Disco', data: '01/12/2026', criadoPor: { uid: 'u', nome: 'Ana' } });
  assert.equal(lido.data, '');
  assert.equal(lido.emUsoPor, '');
  assert.deepEqual(lido.criadoPor, { uid: 'u', nome: 'Ana' });
  assert.equal(lido.atualizadoPor, null);
  assert.equal(dataBr('2026-12-01'), '01/12/2026');
  assert.equal(dataBr(''), '—');
});
