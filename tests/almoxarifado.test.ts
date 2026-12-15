import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEM_FILTROS, avancarEtapa, camposDoForm, dataBr, externaVazia, filtrarManutencoes, formVazio, hojeIso, manutencaoDoDocumento, manutencaoParaForm,
  oficinasUsadas, ordenarManutencoes, percentualDoNovo, quando, textoManutencao, validarManutencao, valorDoCampo, voltarEtapa,
  type Externa, type ExternaForm, type ManutencaoAlmoxarifado,
} from '../src/features/almoxarifado/manutencoesDominio';
import {
  aberta, abertasPorPessoa, fraseMovimentacao, hojeIso as hojeMov, limitesDoDia, motivoLimpo, movimentacaoDoDocumento, pessoasDaTela, tempoDentro,
  validarMotivo, type Movimentacao,
} from '../src/features/almoxarifado/movimentacaoDominio';
import {
  abertasPorMaquina, ativa, camposDoErp, chaveNumero, devolver, filtrarMaquinas, fraseRetirada, inativar, manutencoesDaMaquina, maquinaDoErp,
  maquinasDaTela, pessoasDaRetirada, retirar, retiradasDaMaquina, situacaoMaquina, totalGastos, validarFim, validarRetirada, type Estado,
  type MaquinaErp, type Retirada,
} from '../src/features/almoxarifado/maquinasDominio';

// Almoxarifado › Manutenções (2026-12-02; The Manuscript, almoxarifado-manutencoes.md).
const agora = new Date(2026, 11, 2, 10, 0);
const m = (id: string, numeroItem: string, data: string, extra: Partial<ManutencaoAlmoxarifado> = {}): ManutencaoAlmoxarifado =>
  ({ id, numeroItem, nomeItem: 'Furadeira', descricao: 'Troca da escova', data, emUsoPor: '', externa: null, criadoPor: null, atualizadoPor: null, ...extra });

test('almoxarifado: a new form starts today and empty', () => {
  assert.deepEqual(formVazio(agora), { numeroItem: '', nomeItem: '', descricao: '', data: '2026-12-02', emUsoPor: '', externa: null });
  assert.equal(hojeIso(agora), '2026-12-02');
});

test('almoxarifado: validation asks for every field but "Em uso por", within limits, and no future date', () => {
  const ok = { numeroItem: ' 012 ', nomeItem: 'Furadeira', descricao: 'Troca da escova', data: '2026-12-01', emUsoPor: '', externa: null };
  assert.equal(validarManutencao(ok, agora), null);
  assert.equal(validarManutencao({ ...ok, data: '2026-12-02' }, agora), null);
  assert.match(validarManutencao({ ...ok, numeroItem: '  ' }, agora) ?? '', /número/);
  assert.match(validarManutencao({ ...ok, numeroItem: 'x'.repeat(41) }, agora) ?? '', /número/);
  assert.match(validarManutencao({ ...ok, nomeItem: '' }, agora) ?? '', /nome/);
  assert.match(validarManutencao({ ...ok, descricao: ' ' }, agora) ?? '', /o que foi feito/i);
  assert.match(validarManutencao({ ...ok, descricao: 'x'.repeat(2001) }, agora) ?? '', /o que foi feito/i);
  assert.match(validarManutencao({ ...ok, data: '' }, agora) ?? '', /quando/);
  assert.match(validarManutencao({ ...ok, data: '2026-12-03' }, agora) ?? '', /futuro/);
  // A interna não leva a chave `externa` para o documento.
  assert.deepEqual(camposDoForm(ok), { numeroItem: '012', nomeItem: 'Furadeira', descricao: 'Troca da escova', data: '2026-12-01', emUsoPor: '' });
  assert.equal(validarManutencao({ ...ok, emUsoPor: 'x'.repeat(201) }, agora)?.includes('Em uso por'), true);
  assert.equal(camposDoForm({ ...ok, emUsoPor: '  Ana   Lima ' }).emUsoPor, 'Ana Lima');
});

const ext = (extra: Partial<Externa> = {}): Externa => ({
  status: 'aguardando', problema: 'Parou', oficina: '', enviadoEm: '', orcamento: null, concluidoEm: '', compradoEm: '', precoNovo: null, ...extra,
});

test('almoxarifado externa: each stage asks for its own fields, dates in order', () => {
  const form = (externa: ExternaForm, descricao = '') => ({ numeroItem: '1', nomeItem: 'Martelo', descricao, data: '2026-11-20', emUsoPor: '', externa });
  const erro = (externa: ExternaForm, descricao = '') => validarManutencao(form(externa, descricao), agora) ?? '';
  const nova = { ...externaVazia(), problema: 'Fumaceou' };
  assert.equal(erro(nova), '');
  assert.match(erro(externaVazia()), /problema/);
  assert.match(erro({ ...nova, orcamento: 'abc' }), /orçamento/);
  assert.match(erro({ ...nova, precoNovo: '-5' }), /preço/);
  assert.match(erro({ ...nova, compradoEm: '2026-12-03' }), /compra/);

  const enviado = avancarEtapa(nova, 'enviado', agora);
  assert.deepEqual([enviado.status, enviado.enviadoEm], ['enviado', '2026-12-02']);
  assert.match(erro(enviado), /oficina/);
  const naOficina = { ...enviado, oficina: ' FOCKINK ' };
  assert.equal(erro(naOficina), '');
  assert.match(erro({ ...naOficina, enviadoEm: '2026-11-19' }), /antes/);
  assert.match(erro({ ...naOficina, enviadoEm: '2026-12-03' }), /futuro/);

  const reparado = avancarEtapa({ ...naOficina, enviadoEm: '2026-11-25' }, 'reparado', agora);
  assert.equal(reparado.concluidoEm, '2026-12-02');
  assert.match(erro(reparado), /o que foi feito/);
  assert.equal(erro(reparado, 'Rolamento'), '');
  assert.match(erro({ ...reparado, concluidoEm: '2026-11-24' }, 'Rolamento'), /etapa anterior/);
  assert.match(erro({ ...reparado, concluidoEm: '' }, 'Rolamento'), /devolução/);
  assert.match(erro(avancarEtapa(nova, 'lixo', agora)), /motivo/);
  assert.equal(erro(avancarEtapa(nova, 'lixo', agora), 'Quebrou o eixo'), '');

  // Voltar desfaz uma etapa por vez e guarda a oficina.
  const volta = voltarEtapa(reparado);
  assert.deepEqual([volta.status, volta.concluidoEm, volta.enviadoEm], ['enviado', '', '2026-11-25']);
  assert.deepEqual(voltarEtapa(volta), { ...nova, oficina: ' FOCKINK ' });
  assert.equal(voltarEtapa(avancarEtapa(nova, 'lixo', agora)).status, 'aguardando');
});

test('almoxarifado externa: values in reais go and come back; unknown stage reads as waiting', () => {
  assert.equal(valorDoCampo(' '), null);
  assert.equal(valorDoCampo('1.742,20'), 1742.2);
  assert.equal(valorDoCampo('111.72'), 111.72);
  assert.equal(valorDoCampo('R$ 4.100'), 4100);
  assert.ok(Number.isNaN(valorDoCampo('abc')));
  const doc = { numeroItem: '42200', nomeItem: 'Bomba', descricao: '', data: '2026-11-20', emUsoPor: '', externa: ext({ status: 'enviado', oficina: 'FOCKINK', enviadoEm: '2026-11-21', orcamento: 1742.2, precoNovo: 4100 }) };
  const lido = manutencaoDoDocumento('x', doc);
  assert.deepEqual(lido.externa, doc.externa);
  assert.equal(manutencaoParaForm(lido).externa?.orcamento, '1.742,20');
  assert.deepEqual(camposDoForm(manutencaoParaForm(lido)), doc);
  assert.equal(manutencaoDoDocumento('y', { externa: { status: 'toString' } }).externa?.status, 'aguardando');
  assert.equal(manutencaoDoDocumento('z', {}).externa, null);
  assert.equal(percentualDoNovo(1742.2, 4100), 42);
  assert.equal(percentualDoNovo(10, 0), null);
  assert.equal(percentualDoNovo(null, 10), null);
});

test('almoxarifado externa: the list uses the stage date, and filters by place, status and shop', () => {
  const lista = [
    m('int', '1', '2026-11-10'),
    m('cop', '2', '2026-11-01', { descricao: '', externa: ext({ status: 'enviado', oficina: 'COPARE', enviadoEm: '2026-11-20' }) }),
    m('foc', '3', '2026-11-01', { descricao: 'Rolamento', externa: ext({ status: 'reparado', oficina: 'Fockink', enviadoEm: '2026-11-02', concluidoEm: '2026-11-05' }) }),
    m('cop2', '4', '2026-11-03', { descricao: '', externa: ext({ status: 'lixo', oficina: 'copare ' }) }),
  ];
  assert.deepEqual(ordenarManutencoes(lista).map((x) => x.id), ['cop', 'int', 'foc', 'cop2']);
  assert.equal(quando(lista[2]), '2026-11-05');
  assert.equal(textoManutencao(lista[0]), 'Troca da escova');
  assert.equal(textoManutencao(lista[2]), 'Parou\nFeito: Rolamento');
  assert.equal(textoManutencao({ descricao: 'Eixo quebrado', externa: ext({ status: 'lixo' }) }), 'Parou\nDescarte: Eixo quebrado');
  // Etapa desfeita: o texto guardado só volta a aparecer quando terminar de novo.
  assert.equal(textoManutencao({ descricao: 'Rolamento', externa: ext({ status: 'enviado' }) }), 'Parou');
  const ids = (f: Partial<typeof SEM_FILTROS>, busca = '') => filtrarManutencoes(lista, busca, { ...SEM_FILTROS, ...f }).map((x) => x.id);
  assert.equal(ids({}).length, 4);
  assert.deepEqual(ids({ onde: 'internas' }), ['int']);
  assert.deepEqual(ids({ onde: 'externas' }), ['cop', 'foc', 'cop2']);
  assert.deepEqual(ids({ status: 'enviado' }), ['cop']);
  assert.deepEqual(ids({ oficina: 'COPARE' }), ['cop', 'cop2']);
  assert.deepEqual(ids({}, 'fockink'), ['foc']);
  assert.deepEqual(oficinasUsadas(lista), ['COPARE', 'Fockink']);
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

// Almoxarifado › Máquinas (2026-12-11): máquinas, pessoas e gastos do ERP; retiradas e fim ainda em memória
// (The Manuscript, 19_ALMOXARIFADO.md#almoxarifadomaquinas).
const hora = new Date(2026, 11, 11, 10, 0);
const eu = { uid: 'u1', nome: 'Almoxarife' };
const erp = (codigo: string, nome: string, extra: Partial<MaquinaErp> = {}): MaquinaErp => ({
  codigo, nome, situacao: 0, situacaoVinculo: 0, centroCusto: '8 - MAQUINAS', centrosLigados: '8', ultimaAlteracao: '2026-08-21T14:14',
  aquisicao: { data: null, empresa: null, nota: null, fornecedor: null, valor: null },
  notas: { quantidade: 2, primeira: '2026-08-21', ultima: '2026-09-30', gasto: 2707.47 }, ...extra,
});
const ret = (id: string, maquinaId: string, nome: string, horasAtras: number, devolvida: boolean): Retirada => ({
  id, maquinaId, pessoa: { id: '', nome }, finalidade: 'x', retiradaEm: new Date(hora.getTime() - horasAtras * 3_600_000), retiradaPor: null,
  devolvidaEm: devolvida ? hora : null, devolucaoPor: null, observacao: '',
});
const base = (): Estado => ({
  maquinas: [
    erp('42', 'GERADOR 25991'), erp('206', 'BATE-ESTACA'), erp('43', 'GERADOR 25992'), erp('168', 'ROMPEDOR'),
    erp('99', 'BETONEIRA VELHA', { situacao: 1 }),
  ].map(maquinaDoErp),
  retiradas: [ret('r1', '42', 'ANA', 2, false), ret('r2', '43', 'BRUNO SOUZA', 26, false), ret('r3', '42', 'CARLA', 50, true)],
});

test('máquinas: an ERP machine uses the subcentro code as id and number; situação other than 0 is inactive', () => {
  const [m] = base().maquinas;
  assert.deepEqual([m.id, m.numero, m.nome, m.fim], ['42', '42', 'GERADOR 25991', null]);
  const velha = base().maquinas.find((x) => x.id === '99')!;
  assert.equal(ativa(velha), false);
  assert.equal(situacaoMaquina(velha, undefined).texto, 'Inativa no ERP');
  const campos = new Map(camposDoErp(m.erp!));
  assert.equal(campos.get('Situação no ERP'), 'Ativa');
  assert.equal(campos.get('Valor da compra'), 'não informado no ERP');
  assert.equal(campos.get('Última alteração no ERP'), '21/08/2026 14:14');
  assert.equal(campos.get('Primeira nota'), '21/08/2026');
  assert.match(campos.get('Gasto nas notas') ?? '', /2\.707,47/);
});

test('máquinas: the withdrawal list suggests active ERP people by name; gastos total the result', () => {
  const p = (id: string, nome: string, ativo: boolean) => ({ id, nome, funcionario: true, ativo, notasAlmox12m: 0, ultimaNotaAlmox: null });
  assert.deepEqual(pessoasDaRetirada([p('2', 'BRUNO', true), p('1', 'ANA', true), p('3', 'ANTIGO', false)]), [{ id: '1', nome: 'ANA' }, { id: '2', nome: 'BRUNO' }]);
  const g = (valor: number) => ({ data: null, empresa: '', conta: '', contaDescricao: '', natureza: '', numeroNota: '', fornecedor: '', valor });
  assert.equal(totalGastos([g(285.1), g(-729.9), g(-0.1)]), -444.9);
});

test('máquinas: a withdrawal opens a record, and the return closes the same record once', () => {
  const r1 = retirar(base(), { id: 'n1', maquinaId: '206', pessoa: { id: '9', nome: '  Ana   Souza ' }, finalidade: ' Quebrar piso ', por: eu, agora: hora });
  assert.ok('estado' in r1);
  const aberta1 = abertasPorMaquina(r1.estado.retiradas).get('206');
  assert.equal(aberta1?.id, 'n1');
  assert.equal(aberta1?.pessoa.nome, 'Ana Souza');
  assert.equal(aberta1?.finalidade, 'Quebrar piso');
  assert.equal(situacaoMaquina(r1.estado.maquinas.find((m) => m.id === '206')!, aberta1).tipo, 'em-uso');

  const depois = new Date(hora.getTime() + 3_600_000);
  const r2 = devolver(r1.estado, { retiradaId: 'n1', observacao: ' ok ', por: eu, agora: depois });
  assert.ok('estado' in r2);
  assert.equal(r2.estado.retiradas.length, r1.estado.retiradas.length, 'the return does not create a new record');
  const fechada = r2.estado.retiradas.find((r) => r.id === 'n1')!;
  assert.equal(fechada.devolvidaEm, depois);
  assert.equal(fechada.observacao, 'ok');
  assert.equal(abertasPorMaquina(r2.estado.retiradas).has('206'), false);
  assert.deepEqual(devolver(r2.estado, { retiradaId: 'n1', observacao: '', por: eu, agora: depois }), { erro: 'Esta retirada já foi devolvida.' });
  assert.match(fraseRetirada(fechada), /^Ana Souza pegou às 10:00 11\/12, devolveu às 11:00 11\/12\. Finalidade: Quebrar piso$/);
});

test('máquinas: one open withdrawal per machine; inactive machines cannot be withdrawn; person and purpose are required', () => {
  const p = { id: '', nome: 'Beto' };
  assert.match((retirar(base(), { id: 'n', maquinaId: '42', pessoa: p, finalidade: 'x', por: eu, agora: hora }) as { erro: string }).erro, /já está retirada/);
  assert.match((retirar(base(), { id: 'n', maquinaId: '99', pessoa: p, finalidade: 'x', por: eu, agora: hora }) as { erro: string }).erro, /inativa/);
  assert.match(validarRetirada('  ', 'x') ?? '', /quem/);
  assert.match(validarRetirada('Beto', ' ') ?? '', /finalidade/);
  assert.match(validarRetirada('Beto', 'x'.repeat(501)) ?? '', /finalidade/);
  assert.equal(validarRetirada('Beto', 'Cortar'), null);
});

test('máquinas: inactivating asks for destination, description and a non-future date, and refuses a machine in use', () => {
  const dados = { maquinaId: '168', destino: 'Venda', descricao: 'Vendida ao fulano', data: '2026-12-10', por: eu, hoje: '2026-12-11' };
  const r = inativar(base(), dados);
  assert.ok('estado' in r);
  const m = r.estado.maquinas.find((x) => x.id === '168')!;
  assert.deepEqual(m.fim, { destino: 'Venda', descricao: 'Vendida ao fulano', data: '2026-12-10', por: eu });
  assert.equal(situacaoMaquina(m, undefined).texto, 'Inativa · Venda');
  assert.match((inativar(base(), { ...dados, maquinaId: '42' }) as { erro: string }).erro, /retirada/);
  assert.match((inativar(r.estado, dados) as { erro: string }).erro, /já está inativa/);
  assert.ok('estado' in inativar(base(), { ...dados, maquinaId: '99' }), 'a machine inactive in the ERP can still record its end');
  assert.match(validarFim('Sumiu', 'x', '2026-12-10', '2026-12-11') ?? '', /destino/);
  assert.match(validarFim('Outro', ' ', '2026-12-10', '2026-12-11') ?? '', /que fim/);
  assert.match(validarFim('Outro', 'x', '2026-12-12', '2026-12-11') ?? '', /futuro/);
  assert.match(validarFim('Outro', 'x', '', '2026-12-11') ?? '', /data/);
});

test('máquinas: maintenance records link by number (case, spaces and leading zeros ignored); numbers not in the ERP become machines', () => {
  const manut = [
    m('a', '042', '2026-12-01'), m('b', ' 42 ', '2026-12-05'), m('c', 'ex-12', '2026-11-01', { nomeItem: 'Lixadeira velha' }),
    m('d', 'EX-12', '2026-12-03', { nomeItem: 'Lixadeira' }), m('e', '  ', '2026-12-03'),
  ];
  const { maquinas } = base();
  assert.deepEqual(manutencoesDaMaquina(manut, maquinas[0]).map((x) => x.id), ['b', 'a']);
  assert.equal(chaveNumero('0012'), '12');
  const tela = maquinasDaTela(maquinas, manut);
  const extras = tela.filter((x) => x.doRegistroDeManutencoes);
  assert.deepEqual(extras.map((x) => [x.numero, x.nome]), [['EX-12', 'Lixadeira']]);
  assert.equal(extras[0].erp, undefined);
  assert.deepEqual(manutencoesDaMaquina(manut, extras[0]).map((x) => x.id), ['d', 'c']);
});

test('máquinas: the list shows machines in use first, hides inactive ones unless asked, and searches who has it', () => {
  const { maquinas, retiradas } = base();
  const abertas = abertasPorMaquina(retiradas);
  const lista = filtrarMaquinas(maquinas, abertas, '', false);
  assert.deepEqual(lista.slice(0, 2).map((x) => x.id), ['42', '43']);
  assert.equal(lista.some((x) => x.id === '99'), false);
  assert.equal(filtrarMaquinas(maquinas, abertas, '', true).at(-1)?.id, '99');
  assert.deepEqual(filtrarMaquinas(maquinas, abertas, 'bruno souza', false).map((x) => x.id), ['43']);
  assert.deepEqual(filtrarMaquinas(maquinas, abertas, 'BETONEIRA', true).map((x) => x.id), ['99']);
  assert.deepEqual(retiradasDaMaquina(retiradas, '42').map((r) => r.id), ['r1', 'r3']);
});
