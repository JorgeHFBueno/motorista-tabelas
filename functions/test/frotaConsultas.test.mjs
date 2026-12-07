import assert from 'node:assert/strict';
import test from 'node:test';
import { buscarVeiculos, dadosDoVeiculo, indicadoresDoVeiculo, periodoDeDatas, veiculoDeV2 } from '../lib/frotaConsultas.js';
import { normalizarAtividade } from '../lib/frota/atividadeNormalizer.js';
import { normalizarMovimentoCombustivel } from '../lib/frota/combustivelNormalizer.js';
import { agruparPorVeiculo, vehicleMetrics } from '../lib/frota/frotaAnalytics.js';

// As contas do KPI usam datas locais; o chat roda no fuso de Brasília.
process.env.TZ = 'America/Sao_Paulo';

const veiculo = (id, nome, identificador, categoria = 'PLACA', ativo = true) => veiculoDeV2(id, { schemaVersion: 2, identificacao: { categoria, identificador, nome }, cadastro: { ativo } });

test('vehicle register follows the V2 contract and search ranks exact matches first', () => {
  assert.equal(veiculoDeV2('x', { identificacao: { categoria: 'PLACA', identificador: 'ABC1D23', nome: 'X' } }), null);
  assert.equal(veiculoDeV2('x', { schemaVersion: 2, identificacao: { categoria: 'OUTRA', identificador: 'A', nome: 'X' } }), null);
  const frota = [veiculo('m1', 'MICRO-ÔNIBUS', 'ABC1D23'), veiculo('m2', 'Micro 2', 'DEF4G56', 'PLACA', false), veiculo('r1', 'Retroescavadeira', 'RETRO-01', 'EXTRA'), veiculo('c1', 'Caminhão Micro', 'GHI7J89')];
  assert.deepEqual(buscarVeiculos(frota, 'abc-1d23').map((v) => v.id), ['m1']);
  assert.deepEqual(buscarVeiculos(frota, 'micro').map((v) => v.id), ['m1', 'm2', 'c1']);
  assert.deepEqual(buscarVeiculos(frota, 'retro').map((v) => v.id), ['r1']);
  assert.deepEqual(buscarVeiculos(frota, '  '), []);
});

test('periods are whole local days and invalid dates are refused', () => {
  const p = periodoDeDatas('2026-11-01', '2026-11-30');
  assert.equal(p.start.toISOString(), '2026-11-01T03:00:00.000Z');
  assert.equal(p.end.toISOString(), '2026-12-01T02:59:59.999Z');
  assert.equal(periodoDeDatas('2026-02-30', '2026-03-01'), null);
  assert.equal(periodoDeDatas('2026-12-01', '2026-11-01'), null);
  assert.equal(periodoDeDatas('01/11/2026', '2026-11-30'), null);
});

test('chat indicators match the fleet KPI for the same records', () => {
  const micro = veiculo('m1', 'MICRO-ÔNIBUS', 'ABC1D23');
  const data = (dia, hora = 10) => new Date(2026, 10, dia, hora);
  const snap = { categoria: 'PLACA', identificador: 'ABC1D23', nome: 'MICRO-ÔNIBUS' };
  const atividades = [
    { id: 'a0', data: { schemaVersion: 2, tipo: 'saida', data: new Date(2026, 9, 30, 8), item_frota_id: 'm1', item_frota_snapshot: snap, km: 10000 } },
    { id: 'a1', data: { schemaVersion: 2, tipo: 'saida', data: data(3), item_frota_id: 'm1', item_frota_snapshot: snap, km: 10120 } },
    { id: 'a2', data: { schemaVersion: 2, tipo: 'saida', data: data(10), item_frota_id: 'm1', item_frota_snapshot: snap, km: 10400 } },
    { id: 'a3', data: { schemaVersion: 2, tipo: 'saida', data: data(12), item_frota_id: 'm1', item_frota_snapshot: snap, km: 99 } },
    // Último dia do mês às 22:30 em Brasília (já é dezembro em UTC): entra em novembro, como no KPI.
    { id: 'a4', data: { schemaVersion: 2, tipo: 'saida', data: data(30, 22), item_frota_id: 'm1', item_frota_snapshot: snap, km: 10900 } },
  ];
  const combustivel = [
    { id: 'c1', data: { schemaVersion: 2, tipo: 'saida', data: data(5), item_frota_id: 'm1', item_frota_snapshot: snap, quilometragem: 10200, quantidadeAbastecida: 600, modalidadeAbastecimento: 'direto', motivo: 'Operação' } },
    { id: 'c2', data: { schemaVersion: 2, tipo: 'saida', data: data(20), item_frota_id: 'm1', item_frota_snapshot: snap, quilometragem: 10650, quantidadeAbastecida: 400, modalidadeAbastecimento: 'direto', motivo: 'Operação' } },
  ];
  const manutencoes = [{ id: 'm-1', data: { data: data(15), item_frota_id: 'm1', valor: 350, categoriaNomeSnapshot: 'PNEUS' } }];
  const periodo = periodoDeDatas('2026-11-01', '2026-11-30');

  const dadosChat = dadosDoVeiculo(micro, { atividades, combustivel, manutencoes, erp: null });
  // Caminho do KPI: coleções inteiras normalizadas e agrupadas por veículo (FrotaAnalyticsPanel).
  const dadosKpi = agruparPorVeiculo(
    atividades.map((d) => normalizarAtividade(d.data, d.id)), combustivel.map((d) => normalizarMovimentoCombustivel(d.data, d.id)),
    manutencoes.map((d) => ({ id: d.id, ...d.data })), [{ id: 'm1', placa: 'ABC1D23', identificador: 'ABC1D23' }],
  ).get('m1');
  dadosKpi.erp = null;
  assert.deepEqual(vehicleMetrics(dadosChat, periodo), vehicleMetrics(dadosKpi, periodo));

  const r = indicadoresDoVeiculo(micro, dadosChat, periodo);
  assert.equal(r.viagens, 4);
  assert.equal(r.kmRodado, 900);
  assert.match(r.qualidadeKm, /^parcial/);
  assert.equal(r.leiturasIgnoradas, 1);
  assert.equal(r.litros, 100);
  assert.equal(r.kmPorLitro, 9);
  assert.equal(r.custos.combustivel, 590);
  assert.equal(r.custos.erp, null);
  assert.equal(r.custos.erpObservacao, 'ERP ainda não guardado para este veículo');
  assert.deepEqual(r.periodo, { inicio: '01/11/2026', fim: '30/11/2026' });
  assert.equal(r.link, '/logistica/kpi?veiculo=m1');
});
