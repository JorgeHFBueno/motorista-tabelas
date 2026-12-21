import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diaDaSemana, diasDoMes, lerMes, noMecanicoHoje, periodoDaRevisao, somarMes, tituloMes,
} from '../src/features/cronograma-mecanica/cronogramaMecanicaDominio';
import {
  SEM_FILTROS, camposDoForm, diasAberta, erroDoForm, filtrar, formVazio, linhasDaLista, montarLinhas, ordenarLinhas, porDia,
  analiseDoMes, mesDoCodigo, porStatus, porVeiculo, programadasParaComecar, proximaOrdem, tarefaDoDocumento, tarefaTravada,
  tarefasParaConcluir, textoCodigo, tocaMes, veiculoTravado, type Tarefa,
} from '../src/features/cronograma-mecanica/tarefasDominio';
import { lerRevisao } from '../src/features/revisao/domain/documento';

const HOJE = '2026-12-17';

// Manutenção como lida do Firestore (manutencoes-v2), só com o que o cronograma usa.
const revisao = (id: string, veiculo: string, datas: { parada?: string; entrada?: string; retorno?: string }, extra: Record<string, unknown> = {}) =>
  lerRevisao(id, {
    item_frota_id: `v-${veiculo}`,
    item_frota_snapshot: { identificador: veiculo, nome: `Veículo ${veiculo}`, categoria: 'PLACA' },
    abertaEm: new Date(2026, 11, 1, 9),
    tipo: 'preventiva',
    motivo: ' Troca de óleo ',
    datas,
    ...extra,
  });

test('meses: lê, soma, lista os dias e dá o título', () => {
  assert.equal(lerMes('2026-12'), '2026-12');
  assert.equal(lerMes('2026-13'), null);
  assert.equal(lerMes('dez'), null);
  assert.equal(somarMes('2026-12', 1), '2027-01');
  assert.equal(somarMes('2026-01', -1), '2025-12');
  assert.equal(diasDoMes('2026-02').length, 28);
  assert.equal(diasDoMes('2028-02').at(-1), '2028-02-29');
  assert.equal(diaDaSemana('2026-12-17'), 4);
  assert.equal(tituloMes('2026-03'), 'março de 2026');
});

test('período: entrada, senão parada, senão o dia em que abriu; aberta vai até hoje', () => {
  assert.deepEqual(periodoDaRevisao(revisao('a', 'AAA', { entrada: '2026-12-03', retorno: '2026-12-05' }), HOJE), { inicio: '2026-12-03', fim: '2026-12-05', aberta: false });
  assert.deepEqual(periodoDaRevisao(revisao('b', 'AAA', { parada: '2026-12-02' }), HOJE), { inicio: '2026-12-02', fim: HOJE, aberta: true });
  assert.deepEqual(periodoDaRevisao(revisao('c', 'AAA', {}), HOJE), { inicio: '2026-12-01', fim: HOJE, aberta: true });
  // Volta antes da ida (dado errado) e ida no futuro ainda aberta: o período fica num dia só.
  assert.equal(periodoDaRevisao(revisao('d', 'AAA', { entrada: '2026-12-10', retorno: '2026-12-08' }), HOJE).fim, '2026-12-10');
  assert.equal(periodoDaRevisao(revisao('e', 'AAA', { entrada: '2026-12-20' }), HOJE).fim, '2026-12-20');
});

test('no mecânico hoje: veículos com manutenção aberta que já começou, sem repetir', () => {
  const revisoes = [
    revisao('a', 'AAA', { entrada: '2026-12-10' }),
    revisao('b', 'AAA', { entrada: '2026-12-12' }),
    revisao('c', 'BBB', { entrada: '2026-12-20' }),
    revisao('d', 'CCC', { entrada: '2026-12-01', retorno: '2026-12-02' }),
  ];
  assert.equal(noMecanicoHoje(revisoes, HOJE), 1);
});

// Tarefa como lida do Firestore (mecanica-tarefas).
const tarefa = (id: string, extra: Record<string, unknown> = {}): Tarefa => tarefaDoDocumento(id, {
  nome: `Tarefa ${id}`,
  veiculo: { id: 'v-AAA', categoria: 'PLACA', identificador: 'AAA', nome: 'Caminhão A' },
  status: 'aguardando',
  aberta: true,
  criadoEm: new Date(2026, 11, 1, 9),
  ...extra,
});

test('tarefa: lê o documento e ignora valores fora da lista', () => {
  const t = tarefaDoDocumento('t1', {
    nome: 'baixar câmbio', status: 'xyz', prioridade: 'urgente', categoria: 'freios', data: '2026-12-20', manutencaoId: '',
    mecanicos: [{ uid: 'u1', nome: 'Welinton' }, { nome: 'sem uid' }], origem: 'friday',
    friday: { itemId: 10, pessoas: ['Welinton'], sessoes: [{ inicio: '2026-11-20T12:00:00Z', fim: null, por: 'u1' }, { fim: 'x' }] },
  });
  assert.equal(t.status, 'aguardando');
  assert.equal(t.prioridade, null);
  assert.equal(t.categoria, 'freios');
  assert.equal(t.manutencaoId, null);
  assert.deepEqual(t.mecanicos, [{ uid: 'u1', nome: 'Welinton' }]);
  assert.equal(t.veiculo, null);
  assert.equal(t.origem, 'friday');
  assert.deepEqual(t.friday?.sessoes, [{ inicio: '2026-11-20T12:00:00Z', fim: null, por: 'u1' }]);
});

test('formulário: precisa do que fazer; Feito guarda o dia e reabrir limpa', () => {
  assert.equal(erroDoForm(formVazio()), 'Diga o que fazer.');
  assert.equal(erroDoForm({ ...formVazio(), nome: 'x', data: '2026-13-01' }), 'Data inválida.');
  assert.equal(erroDoForm({ ...formVazio(), nome: '  trocar óleo ' }), null);
  const feita = camposDoForm({ ...formVazio(), nome: ' trocar óleo ', status: 'feito' }, HOJE, null);
  assert.deepEqual([feita.nome, feita.aberta, feita.concluidaEm, feita.data], ['trocar óleo', false, HOJE, null]);
  const jaFeita = tarefa('t', { status: 'feito', concluidaEm: '2026-12-10' });
  assert.equal(camposDoForm({ ...formVazio(), nome: 'x', status: 'feito' }, HOJE, jaFeita).concluidaEm, '2026-12-10');
  const reaberta = camposDoForm({ ...formVazio(), nome: 'x', status: 'parado' }, HOJE, jaFeita);
  assert.deepEqual([reaberta.aberta, reaberta.concluidaEm], [true, null]);
});

test('linhas: a tarefa mostra a manutenção dela; manutenção sem tarefa é não programada', () => {
  const tarefas = [
    tarefa('t1', { manutencaoId: 'r1', prioridade: 'alta' }), // manutenção aberta
    tarefa('t2', { manutencaoId: 'r2' }), // o app fechou
    tarefa('t3', { manutencaoId: 'r-nao-enviada' }), // começada, ainda no aparelho
    tarefa('t4', { status: 'parado', data: '2026-12-22' }),
  ];
  const manutencoes = [
    revisao('r1', 'AAA', { entrada: '2026-12-15' }),
    revisao('r2', 'AAA', { entrada: '2026-12-05', retorno: '2026-12-08' }),
    revisao('r3', 'BBB', { entrada: '2026-12-16' }, { criadoPor: { uid: 'u', nome: 'Welinton' } }),
  ];
  const linhas = montarLinhas(tarefas, manutencoes, HOJE);
  const por = Object.fromEntries(linhas.map((l) => [l.chave, l]));
  assert.deepEqual([por['t-t1'].status, por['t-t1'].dia, por['t-t1'].aberta], ['manutencao', '2026-12-15', true]);
  assert.deepEqual([por['t-t2'].status, por['t-t2'].concluidaEm, por['t-t2'].aberta], ['feito', '2026-12-08', false]);
  assert.deepEqual([por['t-t3'].status, por['t-t3'].dia], ['manutencao', null]);
  assert.deepEqual([por['t-t4'].status, por['t-t4'].dia, por['t-t4'].desde], ['parado', '2026-12-22', '2026-12-01']);
  const r3 = por['m-r3'];
  assert.deepEqual([r3.programada, r3.status, r3.nome, r3.veiculo?.identificador, r3.mecanicos, r3.desde], [false, 'manutencao', 'Troca de óleo', 'BBB', ['Welinton'], '2026-12-16']);
  assert.equal(linhas.length, 5);
  assert.deepEqual(tarefasParaConcluir(linhas), [{ id: 't2', concluidaEm: '2026-12-08' }]);
});

test('período e filtros: aberta aparece em todo mês até hoje; filtros combinam', () => {
  const linhas = montarLinhas([
    tarefa('velha', { criadoEm: new Date(2026, 8, 3) }),
    tarefa('feita', { status: 'feito', aberta: false, criadoEm: new Date(2026, 9, 1), concluidaEm: '2026-10-05', prioridade: 'critica' }),
    tarefa('futura', { criadoEm: new Date(2026, 11, 1), data: '2027-01-10', categoria: 'pneus' }),
  ], [revisao('r9', 'BBB', { entrada: '2026-12-10' })], HOJE);
  const no = (mes: string) => linhas.filter((l) => tocaMes(l, mes, HOJE)).map((l) => l.chave).sort();
  assert.deepEqual(no('2026-09'), ['t-velha']);
  assert.deepEqual(no('2026-10'), ['t-feita', 't-velha']);
  assert.deepEqual(no('2026-12'), ['m-r9', 't-futura', 't-velha']);
  assert.deepEqual(no('2027-01'), ['t-futura']);
  assert.deepEqual(filtrar(linhas, { ...SEM_FILTROS, programada: 'nao_programadas' }).map((l) => l.chave), ['m-r9']);
  assert.deepEqual(filtrar(linhas, { ...SEM_FILTROS, categoria: 'pneus' }).map((l) => l.chave), ['t-futura']);
  assert.deepEqual(filtrar(linhas, { ...SEM_FILTROS, busca: 'caminhao a', status: 'feito' }).map((l) => l.chave), ['t-feita']);
  // Lista: sem Feitos, as abertas de qualquer época (ou, com mês, as que existiram nele); com Feitos, o mês inteiro.
  const da = (feitos: boolean, mes: string | null) => linhasDaLista(linhas, { feitos, mes }, HOJE).map((l) => l.chave).sort();
  assert.deepEqual(da(false, null), ['m-r9', 't-futura', 't-velha']);
  assert.deepEqual(da(false, '2026-10'), ['t-velha']);
  assert.deepEqual(da(true, '2026-10'), ['t-feita', 't-velha']);
  assert.deepEqual(da(true, '2026-11'), ['t-velha']);
});

test('em aberto, grupos e calendário', () => {
  const linhas = montarLinhas([
    tarefa('a', { prioridade: 'baixa', criadoEm: new Date(2026, 11, 1) }),
    tarefa('b', { prioridade: 'critica', criadoEm: new Date(2026, 11, 10), data: '2026-12-18' }),
    tarefa('c', { criadoEm: new Date(2026, 10, 1) }),
    tarefa('d', { status: 'feito', aberta: false, concluidaEm: '2026-12-03', veiculo: null }),
  ], [revisao('r1', 'BBB', { entrada: '2026-12-18' })], HOJE);
  // Padrão: abertas da Crítica à sem prioridade (a mais antiga primeiro), feitas no fim.
  assert.deepEqual(ordenarLinhas(linhas, null, HOJE).map((l) => l.chave), ['t-b', 't-a', 't-c', 'm-r1', 't-d']);
  // Pelo cabeçalho: vazios sempre no fim, empate pela padrão.
  assert.deepEqual(ordenarLinhas(linhas, { coluna: 'abertaHa', direcao: 'desc' }, HOJE).map((l) => l.chave), ['t-c', 't-a', 't-b', 'm-r1', 't-d']);
  assert.deepEqual(ordenarLinhas(linhas, { coluna: 'prioridade', direcao: 'desc' }, HOJE).map((l) => l.chave), ['t-a', 't-b', 't-c', 'm-r1', 't-d']);
  assert.deepEqual(ordenarLinhas(linhas, { coluna: 'data', direcao: 'asc' }, HOJE).map((l) => l.chave), ['t-b', 'm-r1', 't-a', 't-c', 't-d']);
  assert.deepEqual(ordenarLinhas(linhas, { coluna: 'feitaEm', direcao: 'asc' }, HOJE).map((l) => l.chave)[0], 't-d');
  assert.deepEqual(proximaOrdem(null, 'data'), { coluna: 'data', direcao: 'asc' });
  assert.deepEqual(proximaOrdem({ coluna: 'data', direcao: 'asc' }, 'data'), { coluna: 'data', direcao: 'desc' });
  assert.equal(proximaOrdem({ coluna: 'data', direcao: 'desc' }, 'data'), null);
  assert.deepEqual(proximaOrdem({ coluna: 'data', direcao: 'desc' }, 'status'), { coluna: 'status', direcao: 'asc' });
  assert.equal(diasAberta(linhas.find((l) => l.chave === 't-c')!, HOJE), 46);
  assert.deepEqual(porVeiculo(linhas, '2026-12').map((g) => [g.rotulo, g.abertas, g.feitasNoMes, g.total]), [['AAA', 3, 0, 3], ['BBB', 1, 0, 1], ['Sem veículo', 0, 1, 1]]);
  assert.deepEqual(porStatus(linhas, '2026-12').map((g) => [g.rotulo, g.total]), [['Em manutenção', 1], ['Aguardando a vez', 3], ['Feito', 1]]);
  const dias = porDia(linhas, '2026-12');
  assert.deepEqual([...dias.keys()], ['2026-12-18']);
  assert.deepEqual(dias.get('2026-12-18')!.map((l) => l.chave), ['t-b', 'm-r1']);
});

test('programadas para começar no app: abertas, sem manutenção e com veículo, a mais urgente primeiro', () => {
  const lista = programadasParaComecar([
    tarefa('sem-veiculo', { veiculo: null }),
    tarefa('comecada', { manutencaoId: 'r1' }),
    tarefa('feita', { status: 'feito' }),
    tarefa('media', { prioridade: 'media' }),
    tarefa('critica-tarde', { prioridade: 'critica', data: '2026-12-30' }),
    tarefa('critica-cedo', { prioridade: 'critica', data: '2026-12-18' }),
  ]);
  assert.deepEqual(lista.map((t) => t.id), ['critica-cedo', 'critica-tarde', 'media']);
});

test('importação do Friday: status, prioridade, hora de Brasília e o item inteiro', async () => {
  const { instanteFriday, mapearQuadro, prioridadeDoFriday, statusDoFriday } = await import('../tools/importar-tarefas-mecanica/mapeamento');
  assert.equal(statusDoFriday('7', false), 'retorno_patio');
  assert.equal(statusDoFriday('15', false), 'aguardando'); // "responsavel"
  assert.equal(statusDoFriday(undefined, false), 'aguardando');
  assert.equal(statusDoFriday('3', true), 'feito'); // grupo TAREFAS FINALIZADAS
  assert.equal(prioridadeDoFriday('11'), 'critica');
  assert.equal(prioridadeDoFriday('6'), null); // Emprestado
  assert.equal(instanteFriday('2026-02-24 10:50:46'), '2026-02-24T10:50:46-03:00');
  const colunas = ['Frota', 'KM', 'Pessoa', 'Status', 'Data', 'Controle de tempo', 'Cronograma', 'Status 1', 'Priority']
    .map((titulo, i) => ({ id: i + 1, titulo, tipo: 'x', config: titulo === 'Status 1' ? { rotulos: [{ id: '3', texto: 'Maycon' }] } : null }));
  const veiculo = { id: 'v-1', categoria: 'PLACA', identificador: 'IRO-2146', nome: 'Munck' };
  const { tarefas, fora } = mapearQuadro({
    colunas,
    grupos: [{ id: 10, nome: 'TAREFAS' }, { id: 20, nome: 'TAREFAS FINALIZADAS' }],
    veiculoDoItemFrota: { 99: veiculo },
    nomes: { W: 'Welinton', D: 'Diego' },
    mecanicos: ['W'],
    itens: [
      { id: 1, grupo_id: 10, nome: ' baixar câmbio ', criado_por: 'W', criado_em: '2026-12-12 09:00:00', valores: { 1: [99], 3: ['W', 'D'], 4: '3', 9: '11', 2: 89935, 8: '3' } },
      {
        id: 2, grupo_id: 20, nome: 'trocar flexível', criado_em: '2026-10-23 08:00:00', atualizado_em: '2026-12-15 10:00:00',
        valores: { 6: { sessoes: [{ inicio: '2026-12-09T20:00:00Z', fim: '2026-12-10T02:30:00Z', por: 'W' }] }, 7: { inicio: '2026-10-25', fim: '2026-10-26' } },
      },
      { id: 3, grupo_id: 10, nome: 'velha', excluido_em: '2026-01-01', valores: {} },
    ],
  });
  assert.deepEqual(fora, [{ item: 3, nome: 'velha', motivo: 'na lixeira' }]);
  const [a, b] = tarefas;
  assert.deepEqual([a.docId, a.nome, a.status, a.aberta, a.prioridade, a.veiculo, a.mecanicos, a.friday.pessoas, a.observacao, a.criadoEm, a.criadoPor],
    ['friday-1', 'baixar câmbio', 'parado', true, 'critica', veiculo, [{ uid: 'W', nome: 'Welinton' }], ['Welinton', 'Diego'], 'KM 89935\nMecânico de fora: Maycon', '2026-12-12T09:00:00-03:00', { uid: 'W', nome: 'Welinton' }]);
  // Feita: o dia (em Brasília) da última sessão de tempo; a data planejada vem do Cronograma.
  assert.deepEqual([b.status, b.aberta, b.concluidaEm, b.data, b.veiculo, b.friday.sessoes[0].por], ['feito', false, '2026-12-09', '2026-10-25', null, 'Welinton']);
});

test('cronograma-mecanica: Fábrica ou Terceirizado só é gravado quando escolhido (2026-12-17)', () => {
  assert.equal('local' in camposDoForm({ ...formVazio(), nome: 'x' }, HOJE, null), false, 'as tarefas antigas continuam sem a chave');
  assert.equal(camposDoForm({ ...formVazio(), nome: 'x', local: 'terceirizado' }, HOJE, null).local, 'terceirizado');
  assert.equal(tarefaDoDocumento('t', { nome: 'x', local: 'fabrica' }).local, 'fabrica');
  assert.equal(tarefaDoDocumento('t', { nome: 'x', local: 'outro' }).local, null);
  assert.equal(tarefaDoDocumento('t', { nome: 'x' }).local, null);
});

test('código MEC-MMAANN: mês, ano, ordem com dois dígitos (três depois de 99), lido do documento e na busca e na ordem', () => {
  assert.equal(textoCodigo({ mes: '2026-12', numero: 1 }), 'MEC-122601');
  assert.equal(textoCodigo({ mes: '2027-01', numero: 105 }), 'MEC-0127105');
  assert.equal(mesDoCodigo('2026-12-21'), '2026-12');
  assert.deepEqual(tarefa('c', { codigo: { mes: '2026-12', numero: 7 } }).codigo, { mes: '2026-12', numero: 7 });
  assert.equal(tarefa('c', { codigo: { mes: '12/2026', numero: 7 } }).codigo, null);
  assert.equal(tarefa('c', { codigo: { mes: '2026-12', numero: 0 } }).codigo, null);
  const linhas = montarLinhas([
    tarefa('jan', { codigo: { mes: '2027-01', numero: 1 } }),
    tarefa('dez9', { codigo: { mes: '2026-12', numero: 9 } }),
    tarefa('dez10', { codigo: { mes: '2026-12', numero: 10 } }),
    tarefa('sem'),
  ], [], HOJE);
  assert.deepEqual(linhas.map((l) => l.codigo), ['MEC-012701', 'MEC-122609', 'MEC-122610', '']);
  assert.deepEqual(ordenarLinhas(linhas, { coluna: 'codigo', direcao: 'asc' }, HOJE).map((l) => l.chave), ['t-dez9', 't-dez10', 't-jan', 't-sem']);
  assert.deepEqual(filtrar(linhas, { ...SEM_FILTROS, busca: 'mec-122610' }).map((l) => l.chave), ['t-dez10']);
});

test('travas: feita (também a fechada pelo app) não muda; começada não troca o veículo', () => {
  const linhas = montarLinhas([
    tarefa('feita', { status: 'feito', aberta: false, concluidaEm: '2026-12-10' }),
    tarefa('fechada-app', { manutencaoId: 'r1' }),
    tarefa('comecada', { manutencaoId: 'r2' }),
    tarefa('livre'),
  ], [revisao('r1', 'AAA', { entrada: '2026-12-05', retorno: '2026-12-08' }), revisao('r2', 'AAA', { entrada: '2026-12-15' })], HOJE);
  const por = Object.fromEntries(linhas.map((l) => [l.chave, l]));
  assert.deepEqual(['t-feita', 't-fechada-app', 't-comecada', 't-livre'].map((k) => tarefaTravada(por[k])), [true, true, false, false]);
  assert.deepEqual([veiculoTravado(por['t-comecada'].tarefa), veiculoTravado(por['t-livre'].tarefa), veiculoTravado(null)], [true, false, false]);
});

test('análise rápida: as do mês, Fábrica x Terceirizado e Preventiva x Corretiva', () => {
  const linhas = montarLinhas([
    tarefa('fab', { local: 'fabrica', manutencaoId: 'r1' }),
    tarefa('ter', { local: 'terceirizado' }),
    tarefa('sem-local', { status: 'feito', aberta: false, concluidaEm: '2026-12-03' }),
    tarefa('outubro', { status: 'feito', aberta: false, criadoEm: new Date(2026, 9, 1), concluidaEm: '2026-10-05' }),
  ], [
    revisao('r1', 'AAA', { entrada: '2026-12-10' }, { tipo: 'corretiva' }),
    revisao('r9', 'BBB', { entrada: '2026-12-12', retorno: '2026-12-13' }),
  ], HOJE);
  const a = analiseDoMes(linhas, '2026-12', HOJE);
  assert.deepEqual([a.total, a.abertas, a.feitas], [4, 2, 2]);
  assert.deepEqual(a.local.map((c) => [c.rotulo, c.total]), [['Fábrica', 1], ['Terceirizado', 1], ['Não informado', 2]]);
  assert.deepEqual(a.tipo.map((c) => [c.rotulo, c.total]), [['Preventiva', 1], ['Corretiva', 1], ['Sem tipo', 2]]);
  assert.equal(analiseDoMes(linhas, '2026-10', HOJE).total, 1);
});

test('códigos das tarefas antigas: por mês de criação em Brasília, na ordem de criação, depois do maior já dado', async () => {
  const { mesBrasilia, numerar } = await import('../tools/codigos-tarefas-mecanica/numerar');
  assert.equal(mesBrasilia('2026-12-01T02:30:00Z'), '2026-11'); // 23:30 de 30/11 em Brasília
  const r = numerar([
    { id: 'b', criadoEm: '2026-12-05T12:00:00Z', codigo: null },
    { id: 'a', criadoEm: '2026-12-05T12:00:00Z', codigo: null },
    { id: 'velha', criadoEm: '2026-11-20T12:00:00Z', codigo: null },
    { id: 'nova', criadoEm: '2026-12-21T12:00:00Z', codigo: { mes: '2026-12', numero: 3 } },
    { id: 'sem-data', criadoEm: null, codigo: null },
  ], { '2026-12': 2 });
  assert.deepEqual(r.codigos, [
    { id: 'velha', codigo: { mes: '2026-11', numero: 1 } },
    { id: 'a', codigo: { mes: '2026-12', numero: 4 } },
    { id: 'b', codigo: { mes: '2026-12', numero: 5 } },
  ]);
  assert.deepEqual(r.contadores, { '2026-11': 1, '2026-12': 5 });
  assert.deepEqual(r.semData, ['sem-data']);
});
