import assert from 'node:assert/strict';
import test from 'node:test';
import {
  camposDoForm, dataBr, filtrarManutencoes, formVazio, hojeIso, manutencaoDoDocumento, ordenarManutencoes, validarManutencao,
  type ManutencaoAlmoxarifado,
} from '../src/features/almoxarifado/manutencoesDominio';
import {
  aberta, abertasPorPessoa, fraseMovimentacao, hojeIso as hojeMov, limitesDoDia, motivoLimpo, movimentacaoDoDocumento, pessoasDaTela, tempoDentro,
  validarMotivo, type Movimentacao,
} from '../src/features/almoxarifado/movimentacaoDominio';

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

// Almoxarifado › Movimentação (2026-12-11; The Manuscript, almoxarifado-movimentacoes.md).
const mv = (id: string, pessoaId: string, nome: string, entrou: Date | null, extra: Partial<Movimentacao> = {}): Movimentacao =>
  ({ id, pessoa: { id: pessoaId, nome }, entrouEm: entrou, entradaPor: null, saiuEm: null, saidaPor: null, motivo: '', ...extra });

test('movimentação: the sentence says when the person came in and, once closed, when they left and why', () => {
  const aberto = mv('a', '1', 'Fulano', new Date(2026, 11, 11, 8, 5));
  assert.equal(fraseMovimentacao(aberto), 'Fulano entrou no almoxarifado às 08:05 11/12.');
  const fechado = { ...aberto, saiuEm: new Date(2026, 11, 11, 9, 40), motivo: 'Buscar luvas' };
  assert.equal(fraseMovimentacao(fechado), 'Fulano entrou no almoxarifado às 08:05 11/12, saiu às 09:40 11/12. O motivo foi Buscar luvas');
  assert.equal(tempoDentro(fechado), '1 h 35 min');
  assert.equal(tempoDentro(aberto, new Date(2026, 11, 11, 8, 17)), '12 min');
});

test('movimentação: documents become visits; Firestore timestamps and missing fields are tolerated', () => {
  const t = { toDate: () => new Date(2026, 11, 11, 7, 0) };
  const m = movimentacaoDoDocumento('x', { pessoa: { id: '9', nome: 'Ana' }, entrouEm: t, saiuEm: null, entradaPor: { uid: 'u', nome: 'Jorge' }, motivo: '' });
  assert.deepEqual(m.pessoa, { id: '9', nome: 'Ana' });
  assert.equal(m.entrouEm?.getHours(), 7);
  assert.equal(aberta(m), true);
  assert.deepEqual(m.entradaPor, { uid: 'u', nome: 'Jorge' });
  assert.equal(movimentacaoDoDocumento('y', {}).pessoa.nome, '');
});

test('movimentação: the reason is required, trimmed and up to 500 characters', () => {
  assert.equal(validarMotivo('   '), 'Escreva o motivo.');
  assert.equal(validarMotivo('x'.repeat(501)), 'O motivo tem no máximo 500 caracteres.');
  assert.equal(validarMotivo(' Buscar luvas '), null);
  assert.equal(motivoLimpo(' Buscar luvas '), 'Buscar luvas');
});

test('movimentação: people inside come first (by entry time), then by name; people inside but out of the board stay', () => {
  const abertas = abertasPorPessoa([
    mv('a', '2', 'Bruno', new Date(2026, 11, 11, 9, 0)),
    mv('b', '9', 'Saiu do quadro', new Date(2026, 11, 11, 8, 0)),
    mv('c', '3', 'Carla', new Date(2026, 11, 11, 7, 0), { saiuEm: new Date(2026, 11, 11, 7, 30), motivo: 'x' }),
  ]);
  const pessoas = [{ id: '3', nome: 'Carla' }, { id: '1', nome: 'Ágata' }, { id: '2', nome: 'Bruno' }];
  assert.deepEqual(pessoasDaTela(pessoas, abertas).map((p) => p.nome), ['Saiu do quadro', 'Bruno', 'Ágata', 'Carla']);
  assert.deepEqual(pessoasDaTela(pessoas, abertas, 'agata').map((p) => p.nome), ['Ágata']);
});

test('movimentação: two open visits of the same person point to the oldest; a day covers local midnight to midnight', () => {
  const abertas = abertasPorPessoa([mv('nova', '1', 'Ana', new Date(2026, 11, 11, 10, 0)), mv('velha', '1', 'Ana', new Date(2026, 11, 10, 10, 0))]);
  assert.equal(abertas.get('1')?.id, 'velha');
  const { inicio, fim } = limitesDoDia('2026-12-31');
  assert.deepEqual([inicio.getFullYear(), inicio.getMonth(), inicio.getDate(), inicio.getHours()], [2026, 11, 31, 0]);
  assert.deepEqual([fim.getFullYear(), fim.getMonth(), fim.getDate()], [2027, 0, 1]);
  assert.equal(hojeMov(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
