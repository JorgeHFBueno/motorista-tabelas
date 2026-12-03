import assert from 'node:assert/strict';
import test from 'node:test';
import {
  categorias, chaveMargem, erroDoPeriodo, mesRotulo, obrasPorMargem, percentual, periodoDoMes, periodoPadrao, recorteDeMargens, resumoHistorico,
  type Classificacao, type Obra,
} from '../src/features/resultado-obras/resultadoObrasCore';

// Gestão › Resultado por obra (2026-12-03; The Manuscript, 22_RESULTADO_POR_OBRA.md): as regras de tela do Painel de Obras.

const m = (receita: number, custos: number) => {
  const contribuicao = receita - custos;
  return { receita, custos, contribuicao, margemPercentual: receita ? contribuicao / receita : null };
};
const obra = (codObra: string, receita: number, custos: number): Obra => ({ codObra, obra: `Obra ${codObra}`, competencia: m(receita, custos), caixa: m(0, 0) });

test('período padrão: do primeiro dia de 5 meses atrás ao fim do mês corrente; até 1 ano', () => {
  assert.deepEqual(periodoPadrao('2026-12-03'), { inicio: '2026-07-01', fim: '2026-12-31' });
  assert.deepEqual(periodoPadrao('2026-03-15'), { inicio: '2025-10-01', fim: '2026-03-31' });
  assert.equal(erroDoPeriodo('2026-01-01', '2026-12-31'), null);
  assert.equal(erroDoPeriodo('2025-01-01', '2026-01-02'), 'O período vai até 1 ano.');
  assert.equal(erroDoPeriodo('2026-02-01', '2026-01-01'), 'O início precisa ser antes do fim.');
});

test('margens: obra sem receita vai ao extremo pelo sinal; 3 piores e 2 melhores sem repetir', () => {
  assert.equal(chaveMargem(m(0, 100)), -Infinity);
  assert.equal(chaveMargem(m(0, 0)), Infinity);
  const obras = [obra('1', 100, 50), obra('2', 100, 90), obra('3', 0, 10), obra('4', 100, 10), obra('5', 100, 120), obra('6', 100, 60)];
  const r = recorteDeMargens(obras);
  assert.deepEqual(r.piores.map((o) => o.codObra), ['3', '5', '2']);
  assert.deepEqual(r.melhores.map((o) => o.codObra), ['4', '1']);
  assert.equal(r.fora, 1);
  const poucas = recorteDeMargens([obra('1', 100, 50), obra('2', 100, 90), obra('3', 100, 10), obra('4', 100, 20)]);
  assert.equal(new Set([...poucas.piores, ...poucas.melhores].map((o) => o.codObra)).size, 4, 'nenhuma obra aparece duas vezes');
  assert.deepEqual(obrasPorMargem(obras).map((o) => o.codObra), ['4', '1', '6', '2', '5', '3']);
});

test('categorias: receita e custo saem da mesma lista, só com valor, do maior para o menor', () => {
  const mensal = [{ anoMes: '2026-01', ...m(10, 0) }];
  const classes: Classificacao[] = [
    { classificacao: 'RECEITA_SERVICO', ...m(1000, 0), mensal },
    { classificacao: 'CUSTO_MATERIAL', ...m(0, 300), mensal: [{ anoMes: '2026-01', ...m(0, 300) }] },
    { classificacao: 'CUSTO_MAO_OBRA', ...m(0, 500), mensal: [{ anoMes: '2026-01', ...m(0, 500) }] },
  ];
  assert.deepEqual(categorias(classes, 'receita').map((c) => c.classificacao), ['RECEITA_SERVICO']);
  assert.deepEqual(categorias(classes, 'custo').map((c) => [c.classificacao, c.valor]), [['CUSTO_MAO_OBRA', 500], ['CUSTO_MATERIAL', 300]]);
  assert.deepEqual(categorias(classes, 'custo')[0].mensal, [{ anoMes: '2026-01', valor: 500 }]);
});

test('histórico: total, meses com movimento, pico e concentração; mês das notas', () => {
  const h = resumoHistorico([{ anoMes: '2026-01', valor: 100 }, { anoMes: '2026-02', valor: 0 }, { anoMes: '2026-03', valor: 300 }]);
  assert.equal(h.total, 400);
  assert.equal(h.comMovimento, 2);
  assert.equal(h.pico.anoMes, '2026-03');
  assert.equal(h.concentracao, 0.75);
  assert.deepEqual(periodoDoMes('2026-02'), { inicio: '2026-02-01', fim: '2026-02-28' });
  assert.equal(mesRotulo('2026-03'), '03/26');
  assert.equal(percentual(0.6001), '60,0%');
});
