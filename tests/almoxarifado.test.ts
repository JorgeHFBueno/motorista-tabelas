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
import {
  abertasPorMaquina, chaveNumero, devolver, filtrarMaquinas, fraseRetirada, inativar, manutencoesDaMaquina, maquinasDaTela, retirar,
  retiradasDaMaquina, situacaoMaquina, validarFim, validarRetirada, type Estado,
} from '../src/features/almoxarifado/maquinasDominio';
import { estadoExemplo } from '../src/features/almoxarifado/maquinasExemplo';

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

// Almoxarifado › Máquinas (2026-12-11): esqueleto sem gravação (The Manuscript, 19_ALMOXARIFADO.md#máquinas).
const hora = new Date(2026, 11, 11, 10, 0);
const eu = { uid: 'u1', nome: 'Almoxarife' };
const base = (): Estado => estadoExemplo(hora);

test('máquinas: a withdrawal opens a record, and the return closes the same record once', () => {
  const r1 = retirar(base(), { id: 'n1', maquinaId: 'ex-2', pessoa: { id: '9', nome: '  Ana   Souza ' }, finalidade: ' Quebrar piso ', por: eu, agora: hora });
  assert.ok('estado' in r1);
  const aberta1 = abertasPorMaquina(r1.estado.retiradas).get('ex-2');
  assert.equal(aberta1?.id, 'n1');
  assert.equal(aberta1?.pessoa.nome, 'Ana Souza');
  assert.equal(aberta1?.finalidade, 'Quebrar piso');
  assert.equal(situacaoMaquina(r1.estado.maquinas.find((m) => m.id === 'ex-2')!, aberta1).tipo, 'em-uso');

  const depois = new Date(hora.getTime() + 3_600_000);
  const r2 = devolver(r1.estado, { retiradaId: 'n1', observacao: ' ok ', por: eu, agora: depois });
  assert.ok('estado' in r2);
  assert.equal(r2.estado.retiradas.length, r1.estado.retiradas.length, 'the return does not create a new record');
  const fechada = r2.estado.retiradas.find((r) => r.id === 'n1')!;
  assert.equal(fechada.devolvidaEm, depois);
  assert.equal(fechada.observacao, 'ok');
  assert.equal(abertasPorMaquina(r2.estado.retiradas).has('ex-2'), false);
  assert.deepEqual(devolver(r2.estado, { retiradaId: 'n1', observacao: '', por: eu, agora: depois }), { erro: 'Esta retirada já foi devolvida.' });
  assert.match(fraseRetirada(fechada), /^Ana Souza pegou às 10:00 11\/12, devolveu às 11:00 11\/12\. Finalidade: Quebrar piso$/);
});

test('máquinas: one open withdrawal per machine; inactive machines cannot be withdrawn; person and purpose are required', () => {
  const p = { id: '', nome: 'Beto' };
  assert.match((retirar(base(), { id: 'n', maquinaId: 'ex-1', pessoa: p, finalidade: 'x', por: eu, agora: hora }) as { erro: string }).erro, /já está retirada/);
  assert.match((retirar(base(), { id: 'n', maquinaId: 'ex-8', pessoa: p, finalidade: 'x', por: eu, agora: hora }) as { erro: string }).erro, /inativa/);
  assert.match(validarRetirada('  ', 'x') ?? '', /quem/);
  assert.match(validarRetirada('Beto', ' ') ?? '', /finalidade/);
  assert.match(validarRetirada('Beto', 'x'.repeat(501)) ?? '', /finalidade/);
  assert.equal(validarRetirada('Beto', 'Cortar'), null);
});

test('máquinas: inactivating asks for destination, description and a non-future date, and refuses a machine in use', () => {
  const dados = { maquinaId: 'ex-3', destino: 'Venda', descricao: 'Vendida ao fulano', data: '2026-12-10', por: eu, hoje: '2026-12-11' };
  const r = inativar(base(), dados);
  assert.ok('estado' in r);
  const m = r.estado.maquinas.find((x) => x.id === 'ex-3')!;
  assert.deepEqual(m.fim, { destino: 'Venda', descricao: 'Vendida ao fulano', data: '2026-12-10', por: eu });
  assert.equal(situacaoMaquina(m, undefined).texto, 'Inativa · Venda');
  assert.match((inativar(base(), { ...dados, maquinaId: 'ex-1' }) as { erro: string }).erro, /retirada/);
  assert.match((inativar(base(), { ...dados, maquinaId: 'ex-8' }) as { erro: string }).erro, /já está inativa/);
  assert.match(validarFim('Sumiu', 'x', '2026-12-10', '2026-12-11') ?? '', /destino/);
  assert.match(validarFim('Outro', ' ', '2026-12-10', '2026-12-11') ?? '', /que fim/);
  assert.match(validarFim('Outro', 'x', '2026-12-12', '2026-12-11') ?? '', /futuro/);
  assert.match(validarFim('Outro', 'x', '', '2026-12-11') ?? '', /data/);
});

test('máquinas: maintenance records link by item number (case, spaces and leading zeros ignored); unknown numbers become machines', () => {
  const manut = [
    m('a', 'ex-001', '2026-12-01'), m('b', ' EX-001 ', '2026-12-05'), m('c', '012', '2026-11-01', { nomeItem: 'Lixadeira velha' }),
    m('d', '12', '2026-12-03', { nomeItem: 'Lixadeira' }), m('e', '  ', '2026-12-03'),
  ];
  const { maquinas } = base();
  assert.deepEqual(manutencoesDaMaquina(manut, maquinas[0]).map((x) => x.id), ['b', 'a']);
  assert.equal(chaveNumero('0012'), '12');
  const tela = maquinasDaTela(maquinas, manut);
  const extras = tela.filter((x) => x.doRegistroDeManutencoes);
  assert.deepEqual(extras.map((x) => [x.numero, x.nome]), [['12', 'Lixadeira']]);
  assert.deepEqual(manutencoesDaMaquina(manut, extras[0]).map((x) => x.id), ['d', 'c']);
});

test('máquinas: the list shows machines in use first, hides inactive ones unless asked, and searches who has it', () => {
  const { maquinas, retiradas } = base();
  const abertas = abertasPorMaquina(retiradas);
  const lista = filtrarMaquinas(maquinas, abertas, '', false);
  assert.deepEqual(lista.slice(0, 2).map((x) => x.id), ['ex-1', 'ex-5']);
  assert.equal(lista.some((x) => x.id === 'ex-8'), false);
  assert.equal(filtrarMaquinas(maquinas, abertas, '', true).at(-1)?.id, 'ex-8');
  assert.deepEqual(filtrarMaquinas(maquinas, abertas, 'exemplo b', false).map((x) => x.id), ['ex-5']);
  assert.deepEqual(filtrarMaquinas(maquinas, abertas, 'BETONEIRA', true).map((x) => x.id), ['ex-8']);
  assert.deepEqual(retiradasDaMaquina(retiradas, 'ex-1').map((r) => r.id), ['rx-1', 'rx-3']);
});
