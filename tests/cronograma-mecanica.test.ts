import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diaDaSemana, diasDoMes, lerMes, linhasDoMes, noMecanicoHoje, periodoDaRevisao, somarMes, tituloMes,
} from '../src/features/cronograma-mecanica/cronogramaMecanicaDominio';
import { lerRevisao } from '../src/features/revisao/domain/documento';

const HOJE = '2026-12-17';

// Revisão como lida do Firestore (manutencoes-v2), só com o que o cronograma usa.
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
  // Volta antes da ida (dado errado) e ida no futuro ainda aberta: a barra fica num dia só.
  assert.equal(periodoDaRevisao(revisao('d', 'AAA', { entrada: '2026-12-10', retorno: '2026-12-08' }), HOJE).fim, '2026-12-10');
  assert.equal(periodoDaRevisao(revisao('e', 'AAA', { entrada: '2026-12-20' }), HOJE).fim, '2026-12-20');
});

test('linhas do mês: uma por veículo, barras cortadas ao mês e em faixas quando se sobrepõem', () => {
  const revisoes = [
    revisao('r1', 'BBB', { entrada: '2026-11-28', retorno: '2026-12-02' }),
    revisao('r2', 'AAA', { entrada: '2026-12-10' }, { tipo: 'corretiva' }),
    revisao('r3', 'BBB', { entrada: '2026-12-02', retorno: '2026-12-04' }),
    revisao('r4', 'BBB', { entrada: '2026-12-08', retorno: '2026-12-08' }),
    revisao('r5', 'CCC', { entrada: '2026-10-01', retorno: '2026-10-03' }),
  ];
  const linhas = linhasDoMes(revisoes, '2026-12', HOJE);
  assert.deepEqual(linhas.map((l) => l.identificador), ['AAA', 'BBB']);
  const [aaa, bbb] = linhas;
  assert.deepEqual(aaa.barras.map((b) => [b.id, b.colunaInicio, b.colunaFim, b.aberta, b.tipo]), [['r2', 9, 16, true, 'corretiva']]);
  assert.equal(aaa.diasNoMecanico, 8);
  assert.deepEqual(bbb.barras.map((b) => [b.id, b.colunaInicio, b.colunaFim, b.vemDeAntes, b.faixa]), [['r1', 0, 1, true, 0], ['r3', 1, 3, false, 1], ['r4', 7, 7, false, 0]]);
  assert.equal(bbb.faixas, 2);
  assert.equal(bbb.diasNoMecanico, 5); // 1 a 4 e 8 de dezembro; o dia 2 conta uma vez
  assert.equal(bbb.barras[0].motivo, 'Troca de óleo');

  // Aberta em novembro e ainda no mecânico: segue depois do fim de novembro.
  const novembro = linhasDoMes([revisao('r6', 'DDD', { entrada: '2026-11-20' })], '2026-11', HOJE);
  assert.equal(novembro[0].barras[0].segueDepois, true);
  assert.equal(novembro[0].barras[0].colunaFim, 29);

  assert.deepEqual(linhasDoMes(revisoes, '2026-12', HOJE, 'corretiva').map((l) => l.identificador), ['AAA']);
});

test('no mecânico hoje: veículos com revisão aberta que já começou, sem repetir', () => {
  const revisoes = [
    revisao('a', 'AAA', { entrada: '2026-12-10' }),
    revisao('b', 'AAA', { entrada: '2026-12-12' }),
    revisao('c', 'BBB', { entrada: '2026-12-20' }),
    revisao('d', 'CCC', { entrada: '2026-12-01', retorno: '2026-12-02' }),
  ];
  assert.equal(noMecanicoHoje(revisoes, HOJE), 1);
});
