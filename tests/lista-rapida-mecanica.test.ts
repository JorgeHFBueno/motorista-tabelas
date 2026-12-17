import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLUNA_ITEM, FILTROS_PADRAO, PROXIMA_ORDEM, gruposDaLista, ordenarLinhas, inicioDoPeriodo, lerFiltros, linhasDaLista, marcasDeChecklists, marcasDeManutencoes, textoDoPeriodo, tituloDaLista,
  type ItemDaFrota,
} from '../src/features/lista-rapida-mecanica/listaRapidaDominio';
import { lerRevisao } from '../src/features/revisao/domain/documento';

const HOJE = '2026-12-17';

const ITENS: ItemDaFrota[] = [
  { id: 'v-b', categoria: 'PLACA', identificador: 'BBB2B22', nome: 'Caminhão B' },
  { id: 'm-1', categoria: 'EXTRA', identificador: 'RETRO 10', nome: 'Retroescavadeira' },
  { id: 'v-a', categoria: 'PLACA', identificador: 'AAA1A11', nome: 'Caminhão A' },
  { id: 'm-2', categoria: 'EXTRA', identificador: 'RETRO 9', nome: 'Rolo' },
];

test('filtros: lê a URL e cai no padrão quando falta ou vem errado', () => {
  assert.deepEqual(lerFiltros(new URLSearchParams('')), FILTROS_PADRAO);
  assert.deepEqual(lerFiltros(new URLSearchParams('frota=maquinas&registro=manutencoes&n=2&unidade=meses')), { frota: 'maquinas', registro: 'manutencoes', quantidade: 2, unidade: 'meses', ordem: 'identificador' });
  assert.equal(lerFiltros(new URLSearchParams('ordem=nao-feitos')).ordem, 'nao-feitos');
  assert.deepEqual(lerFiltros(new URLSearchParams('frota=x&registro=y&n=0&unidade=anos&ordem=z')), FILTROS_PADRAO);
  assert.equal(lerFiltros(new URLSearchParams('n=2.5')).quantidade, FILTROS_PADRAO.quantidade);
  assert.equal(lerFiltros(new URLSearchParams('n=1000')).quantidade, FILTROS_PADRAO.quantidade);
});

test('período: dias e meses para trás, com o fim do mês mais curto', () => {
  assert.equal(inicioDoPeriodo(HOJE, 20, 'dias'), '2026-11-27');
  assert.equal(inicioDoPeriodo('2026-03-01', 1, 'dias'), '2026-02-28');
  assert.equal(inicioDoPeriodo(HOJE, 1, 'meses'), '2026-11-17');
  assert.equal(inicioDoPeriodo('2026-03-31', 1, 'meses'), '2026-02-28');
  assert.equal(inicioDoPeriodo('2026-01-15', 2, 'meses'), '2025-11-15');
  assert.equal(textoDoPeriodo('2026-11-27', HOJE), 'De 27/11/2026 a 17/12/2026');
});

test('título: frota, registro e período, no singular quando é 1', () => {
  assert.equal(tituloDaLista({ frota: 'veiculos', registro: 'checklists', quantidade: 20, unidade: 'dias' }), 'Lista de veículos com checklist feito nos últimos 20 dias');
  assert.equal(tituloDaLista({ frota: 'maquinas', registro: 'manutencoes', quantidade: 1, unidade: 'meses' }), 'Lista de máquinas com manutenção feita no último mês');
  assert.equal(tituloDaLista({ frota: 'todos', registro: 'checklists', quantidade: 1, unidade: 'dias' }), 'Lista de veículos e máquinas com checklist feito no último dia');
  assert.equal(tituloDaLista({ frota: 'todos', registro: 'manutencoes', quantidade: 3, unidade: 'meses' }), 'Lista de veículos e máquinas com manutenção feita nos últimos 3 meses');
});

test('checklists: check em quem teve checklist no período, pelo id ou, no antigo, pela placa', () => {
  const marcas = marcasDeChecklists([
    { veiculoId: 'v-a', placa: 'AAA1A11', concluidoEm: new Date(2026, 11, 10, 8) },
    { veiculoId: 'v-b', placa: 'BBB2B22', concluidoEm: new Date(2026, 10, 1, 8) }, // antes do período
    { veiculoId: null, placa: ' retro 9 ', concluidoEm: new Date(2026, 10, 27, 23) }, // antigo, no primeiro dia
    { veiculoId: 'm-1', placa: 'RETRO 10', concluidoEm: null }, // sem conclusão
  ]);
  assert.equal(marcas.length, 3);
  const linhas = linhasDaLista(ITENS, 'todos', marcas, inicioDoPeriodo(HOJE, 20, 'dias'), HOJE);
  assert.deepEqual(linhas.map((l) => [l.identificador, l.feito]), [['AAA1A11', true], ['BBB2B22', false], ['RETRO 9', true], ['RETRO 10', false]]);
  assert.deepEqual(linhasDaLista(ITENS, 'veiculos', marcas, '2026-11-27', HOJE).map((l) => l.identificador), ['AAA1A11', 'BBB2B22']);
  assert.deepEqual(linhasDaLista(ITENS, 'maquinas', marcas, '2026-11-27', HOJE).map((l) => l.identificador), ['RETRO 9', 'RETRO 10']);
});

test('manutenções: conta a ida ao mecânico que toca o período, inclusive a ainda aberta', () => {
  const revisao = (id: string, veiculoId: string, datas: Record<string, string>) => lerRevisao(id, {
    item_frota_id: veiculoId,
    item_frota_snapshot: { identificador: veiculoId, nome: 'x', categoria: 'PLACA' },
    abertaEm: new Date(2026, 9, 1, 9),
    tipo: 'corretiva',
    datas,
  });
  const marcas = marcasDeManutencoes([
    revisao('r1', 'v-a', { entrada: '2026-11-01', retorno: '2026-11-20' }), // voltou dentro do período
    revisao('r2', 'v-b', { entrada: '2026-10-01', retorno: '2026-10-05' }), // antes
    revisao('r3', 'm-1', { entrada: '2026-12-16' }), // ainda no mecânico
  ], HOJE);
  const linhas = linhasDaLista(ITENS, 'todos', marcas, inicioDoPeriodo(HOJE, 1, 'meses'), HOJE);
  assert.deepEqual(linhas.filter((l) => l.feito).map((l) => l.id), ['v-a', 'm-1']);
});

test('grupos: Veículos e depois Máquinas, sem grupo vazio, e o rótulo da coluna', () => {
  const todos = linhasDaLista(ITENS, 'todos', [], '2026-11-27', HOJE);
  assert.deepEqual(gruposDaLista(todos).map((g) => [g.titulo, g.linhas.map((l) => l.identificador)]), [['Veículos', ['AAA1A11', 'BBB2B22']], ['Máquinas', ['RETRO 9', 'RETRO 10']]]);
  assert.deepEqual(gruposDaLista(linhasDaLista(ITENS, 'maquinas', [], '2026-11-27', HOJE)).map((g) => g.titulo), ['Máquinas']);
  assert.deepEqual(gruposDaLista([]), []);
  assert.deepEqual([COLUNA_ITEM.veiculos, COLUNA_ITEM.maquinas, COLUNA_ITEM.todos], ['Veículo', 'Máquina', 'Veículo ou máquina']);
});

test('ordem: feitos ou não feitos primeiro, o resto pelo identificador, e o ciclo do clique', () => {
  const marcas = marcasDeChecklists([
    { veiculoId: 'v-b', placa: 'BBB2B22', concluidoEm: new Date(2026, 11, 10, 8) },
    { veiculoId: 'm-2', placa: 'RETRO 9', concluidoEm: new Date(2026, 11, 11, 8) },
  ]);
  const linhas = linhasDaLista(ITENS, 'todos', marcas, '2026-11-27', HOJE);
  const ids = (ordem: 'identificador' | 'feitos' | 'nao-feitos') => ordenarLinhas(linhas, ordem).map((l) => l.identificador);
  assert.deepEqual(ids('identificador'), ['AAA1A11', 'BBB2B22', 'RETRO 9', 'RETRO 10']);
  assert.deepEqual(ids('feitos'), ['BBB2B22', 'RETRO 9', 'AAA1A11', 'RETRO 10']);
  assert.deepEqual(ids('nao-feitos'), ['AAA1A11', 'RETRO 10', 'BBB2B22', 'RETRO 9']);
  // Os grupos mantêm a ordem: em Veículos, o feito vem antes.
  assert.deepEqual(gruposDaLista(ordenarLinhas(linhas, 'feitos'))[0].linhas.map((l) => l.identificador), ['BBB2B22', 'AAA1A11']);
  assert.equal(PROXIMA_ORDEM.identificador, 'feitos');
  assert.equal(PROXIMA_ORDEM.feitos, 'nao-feitos');
  assert.equal(PROXIMA_ORDEM['nao-feitos'], 'identificador');
});
