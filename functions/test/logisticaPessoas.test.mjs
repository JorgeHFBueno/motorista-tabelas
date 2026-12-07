import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CACHE_PESSOAS_MS, QUADRO_CURRICULOS, QUADRO_FUNCIONARIOS, colunaPeloTitulo, createLogisticaPessoasService, pessoasDoQuadro,
} from '../lib/logisticaPessoas.js';

const item = (id, nome, extra = {}) => ({ id, nome, item_pai_id: null, arquivado_em: null, excluido_em: null, valores: {}, ...extra });

test('pessoas: só itens ativos de primeiro nível, por nome; função pela célula', () => {
  const itens = [
    item(3, '  Wellington   Fernandes '),
    item(1, 'Ederson Borges'),
    item(2, 'Arquivado', { arquivado_em: '2026-11-01 10:00:00' }),
    item(4, 'Na lixeira', { excluido_em: '2026-11-01 10:00:00' }),
    item(5, 'Subitem', { item_pai_id: 1 }),
    item(6, '   '),
  ];
  assert.deepEqual(pessoasDoQuadro(itens), [{ id: '1', nome: 'Ederson Borges' }, { id: '3', nome: 'Wellington Fernandes' }]);

  const status = { id: 77, tipo: 'status', config: { rotulos: [{ id: '1', texto: 'Motorista' }, { id: '2', texto: 'Ajudante' }] } };
  const curriculos = [item(10, 'Ana', { valores: { 77: '2' } }), item(11, 'Bruno', { valores: { 77: null } })];
  assert.deepEqual(pessoasDoQuadro(curriculos, status), [{ id: '10', nome: 'Ana', funcao: 'Ajudante' }, { id: '11', nome: 'Bruno' }]);
  assert.deepEqual(pessoasDoQuadro([item(12, 'Caio', { valores: { 5: 'Operador de munck' } })], { id: 5, tipo: 'texto' }), [{ id: '12', nome: 'Caio', funcao: 'Operador de munck' }]);
  // Ligado a um funcionário: leva o UID; sem ligação, só o item.
  assert.deepEqual(pessoasDoQuadro([item(20, 'Bia'), item(21, 'Caio')], null, new Map([['20', 'BIA_UID']])), [
    { id: '20', nome: 'Bia', uid: 'BIA_UID' }, { id: '21', nome: 'Caio' },
  ]);
});

test('coluna "Função Desejada" pelo título, sem acento nem maiúsculas', () => {
  const colunas = [{ id: 1, titulo: 'Telefone' }, { id: 2, titulo: ' FUNCAO desejada ' }];
  assert.equal(colunaPeloTitulo(colunas, 'Função Desejada')?.id, 2);
  assert.equal(colunaPeloTitulo([{ id: 1, titulo: 'Cargo' }], 'Função Desejada'), null);
});

test('só quem vê a área logistica, ou adm2, ativos; devolve os dois quadros', async () => {
  const funcionarios = {
    log: { ativo: true, perfis: {}, areas: { mecanica: 'editar', logistica: 'editar' } },
    mec: { ativo: true, perfis: { mecanico: true }, areas: { mecanica: 'editar', logistica: 'editar', friday: 'editar' } },
    adm: { ativo: true, perfis: { adm2: true } },
    eng: { ativo: true, perfis: {}, areas: { engenharia: 'editar', portal: 'editar' } },
    inativo: { ativo: false, perfis: {}, areas: { mecanica: 'editar', logistica: 'editar' } },
    antigo: { ativo: true, perfis: { logistica: true } },
  };
  const pedidos = [];
  const service = createLogisticaPessoasService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async itensDoQuadro(id) { pedidos.push(id); return id === QUADRO_FUNCIONARIOS ? [item(1, 'Ederson')] : [item(2, 'Ana', { valores: { 9: 'Auxiliar' } })]; },
    async colunasDoQuadro(id) { assert.equal(id, QUADRO_CURRICULOS); return [{ id: 9, titulo: 'Função Desejada', tipo: 'texto' }]; },
    async ligacoes() { return new Map([['1', 'EDERSON_UID'], ['2', 'NAO_VALE_PARA_AUXILIAR']]); },
  });
  for (const uid of ['log', 'mec', 'adm']) {
    assert.deepEqual(await service(uid), { motoristas: [{ id: '1', nome: 'Ederson', uid: 'EDERSON_UID' }], auxiliares: [{ id: '2', nome: 'Ana', funcao: 'Auxiliar' }] });
  }
  assert.deepEqual([...new Set(pedidos)].sort(), [QUADRO_CURRICULOS, QUADRO_FUNCIONARIOS].sort());
  await assert.rejects(service(undefined), (e) => e.code === 'unauthenticated');
  for (const uid of ['eng', 'inativo', 'antigo', 'nao-existe']) await assert.rejects(service(uid), (e) => e.code === 'permission-denied');
});

test('cache de 10 minutos: só a primeira chamada da janela lê os quadros; a credencial é conferida sempre; falha não fica guardada', async () => {
  let relogio = 1_000_000;
  let leituras = 0;
  let falhar = false;
  const credenciais = { log: { ativo: true, perfis: {}, areas: { logistica: 'ver' } }, eng: { ativo: true, perfis: {}, areas: { engenharia: 'editar' } } };
  const service = createLogisticaPessoasService({
    async getEmployee(uid) { return credenciais[uid]; },
    async itensDoQuadro(id) { leituras++; if (falhar) throw new Error('fora do ar'); return id === QUADRO_FUNCIONARIOS ? [item(1, `Ederson ${leituras}`)] : []; },
    async colunasDoQuadro() { return []; },
    async ligacoes() { return new Map(); },
  }, () => relogio);
  const nomes = async () => (await service('log')).motoristas.map((p) => p.nome);
  assert.deepEqual(await Promise.all([nomes(), nomes()]), [['Ederson 1'], ['Ederson 1']]);
  assert.equal(leituras, 2); // os dois quadros, uma vez só
  relogio += CACHE_PESSOAS_MS - 1;
  assert.deepEqual(await nomes(), ['Ederson 1']);
  await assert.rejects(service('eng'), (e) => e.code === 'permission-denied');
  relogio += 1;
  falhar = true;
  await assert.rejects(service('log'));
  falhar = false;
  const depois = await nomes();
  assert.match(depois[0], /^Ederson \d+$/);
  assert.notEqual(depois[0], 'Ederson 1');
});
