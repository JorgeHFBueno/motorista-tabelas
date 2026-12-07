import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizarMovimentoCombustivel } from '../src/services/combustivel-normalizer.ts';
import type { Registro } from '../src/types.ts';
import {
  dataAntesDoAjuste, filtrarPeriodoEBusca, filtrarTipo, intervaloPeriodo, movimentoDe, resumir, urlSubstituirAjustes, type Filtros,
} from '../src/utils/combustivelRegistros.ts';

const d = (iso: string) => new Date(`${iso}-03:00`);
const mov = (raw: Record<string, unknown>, id: string) => movimentoDe(normalizarMovimentoCombustivel(raw, id) as Registro);
const saida = (id: string, iso: string, extra: Record<string, unknown> = {}) => mov({
  schemaVersion: 2, tipo: 'saida', data: d(iso), quantidadeAbastecida: 724, valorAbastecimento: 49087, montanteAntes: 568422, montanteAposMovimento: 569146,
  estoqueAntes: 11993, estoqueAposMovimento: 11269, modalidadeAbastecimento: 'direto', quilometragem: 228161,
  item_frota_snapshot: { categoria: 'PLACA', identificador: 'IRQ-4349', nome: 'Ford Cargo' }, motoristaOperador: { uid: null, nome: 'Iury' },
  frentista: { uid: 'F', nome: 'Fernando dos Santos de Oliveira' }, criadoPor: { uid: 'J', nome: 'Jorge B' },
  id_obra_snap: { nomeObra: 'IBIRUBÁ 139/2026', local: 'Ibirubá - RS' }, motivo: 'Deslocamento para obra', arla: 0,
  origemPreco: { lote: '1228', precoLitro: 678 }, ...extra,
}, id);
const filtros = (patch: Partial<Filtros> = {}): Filtros => ({ busca: '', periodo: 'tudo', de: '', ate: '', tipo: 'todos', ...patch });

test('movimento de saída: item, medidor, pessoas, obra, valor e lote do preço', () => {
  const m = saida('s1', '2026-12-03T17:12');
  assert.deepEqual(
    [m.tipo, m.item, m.itemTipo, m.litros, m.km, m.horimetro, m.operador, m.frentista, m.autor, m.obra, m.valor, m.lote, m.precoLitro, m.montanteAntes, m.montanteFinal],
    ['saida', 'IRQ-4349', 'veiculo', 724, 228161, null, 'Iury', 'Fernando dos Santos de Oliveira', 'Jorge B', 'IBIRUBÁ 139/2026', 49087, '1228', 678, 568422, 569146],
  );
});

test('ajuste automático, entrada e documento fora do contrato viram tipos próprios', () => {
  const a = saida('a1', '2026-12-04T13:49', { motivo: 'Ajuste de montante', item_frota_snapshot: null, frentista: { nome: 'ERRO' }, motoristaOperador: { nome: 'ERRO' } });
  assert.deepEqual([a.tipo, a.frentista, a.operador, a.item], ['ajuste', '', '', '']);
  const e = mov({ schemaVersion: 2, tipo: 'entrada', data: d('2026-11-20T10:00'), litrosComprados: 50000, preco: 3390000, precoLitro: 678, lote: '1228', montanteSnapshot: 555000, estoqueAntes: 1000, estoqueAposMovimento: 51000, criadoPor: { nome: 'Jorge B' } }, 'e1');
  assert.deepEqual([e.tipo, e.item, e.litros, e.valor, e.lote, e.montanteAntes, e.autor, e.frentista], ['entrada', 'Entrada de diesel', 50000, 3390000, '1228', 555000, 'Jorge B', '']);
  const f = mov({ data: d('2026-01-01T10:00'), qa: 10 }, 'f1');
  assert.deepEqual([f.tipo, f.motivo, f.litros], ['fora', 'Fora do contrato V2', null]);
});

test('busca: todos os termos, sem acento e sem diferenciar maiúsculas, inclusive a data dd/mm/aa', () => {
  const lista = [saida('s1', '2026-12-03T17:12'), saida('s2', '2026-12-05T08:00', { item_frota_snapshot: { categoria: 'EXTRA', identificador: 'GERADOR 991', nome: 'G' }, horimetro: 36214, quilometragem: undefined, id_obra_snap: { nomeObra: 'FABRICA' } })];
  const ids = (busca: string) => filtrarPeriodoEBusca(lista, filtros({ busca }), d('2026-12-07T12:00')).map((m) => m.id);
  assert.deepEqual(ids('ibiruba iury'), ['s1']);
  assert.deepEqual(ids('gerador fabrica'), ['s2']);
  assert.deepEqual(ids('03/12/26'), ['s1']);
  assert.deepEqual(ids('FERNANDO'), ['s1', 's2']);
  assert.deepEqual(ids('ibiruba gerador'), []);
});

test('períodos: hoje, 7 e 30 dias, mês, mês passado, ano e personalizado com o último dia inteiro', () => {
  const agora = d('2026-12-07T12:00');
  const r = (p: Parameters<typeof intervaloPeriodo>[0], de?: string, ate?: string) => {
    const { inicio, fim } = intervaloPeriodo(p, agora, de, ate);
    return [inicio?.toDateString() ?? null, fim?.toDateString() ?? null];
  };
  assert.deepEqual(r('hoje'), [new Date(2026, 11, 7).toDateString(), null]);
  assert.deepEqual(r('7d'), [new Date(2026, 11, 1).toDateString(), null]);
  assert.deepEqual(r('30d'), [new Date(2026, 10, 8).toDateString(), null]);
  assert.deepEqual(r('mes'), [new Date(2026, 11, 1).toDateString(), null]);
  assert.deepEqual(r('mesPassado'), [new Date(2026, 10, 1).toDateString(), new Date(2026, 11, 1).toDateString()]);
  assert.deepEqual(r('ano'), [new Date(2026, 0, 1).toDateString(), null]);
  assert.deepEqual(r('tudo'), [null, null]);
  assert.deepEqual(r('personalizado', '2026-12-03', '2026-12-03'), [new Date(2026, 11, 3).toDateString(), new Date(2026, 11, 4).toDateString()]);
  assert.deepEqual(r('personalizado', '', '2026-12-03'), [null, new Date(2026, 11, 4).toDateString()]);
  const lista = [saida('s1', '2026-12-03T23:59'), saida('s2', '2026-12-04T00:00')];
  assert.deepEqual(filtrarPeriodoEBusca(lista, filtros({ periodo: 'personalizado', de: '2026-12-03', ate: '2026-12-03' }), agora).map((m) => m.id), ['s1']);
});

test('resumo por tipo e filtro de tipo', () => {
  const lista = [saida('s1', '2026-12-03T17:12'), saida('s2', '2026-12-03T17:18', { quantidadeAbastecida: 582, valorAbastecimento: 39460 }), saida('a1', '2026-12-04T13:49', { motivo: 'Ajuste de montante', quantidadeAbastecida: 1310, valorAbastecimento: 0 })];
  const resumo = resumir(lista);
  assert.deepEqual(resumo.saida, { quantidade: 2, litros: 1306, valor: 88547 });
  assert.deepEqual(resumo.ajuste, { quantidade: 1, litros: 1310, valor: 0 });
  assert.deepEqual(filtrarTipo(lista, 'ajuste').map((m) => m.id), ['a1']);
  assert.equal(filtrarTipo(lista, 'todos').length, 3);
});

test('substituir ajuste: data no minuto do ajuste, ou no anterior se ele caiu no segundo zero', () => {
  assert.equal(dataAntesDoAjuste(new Date(2026, 11, 6, 11, 39, 22, 93)), '2026-12-06T11:39');
  assert.equal(dataAntesDoAjuste(new Date(2026, 11, 6, 0, 0, 0, 0)), '2026-12-05T23:59');
  assert.equal(urlSubstituirAjustes(['a', 'b'], new Date(2026, 11, 6, 11, 39, 22)), '/logistica/combustivel/registros/novo?ajustes=a,b&data=2026-12-06T11:39');
});
