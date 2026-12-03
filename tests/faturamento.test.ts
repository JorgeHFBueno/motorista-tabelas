import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_DIAS_NOTAS, MAX_DIAS_TOTAIS, empresaCurta, erroDoPeriodo, escalaRedonda, foraEmGrupos, hojeIso, mensagemDeErro, mesCurto,
  percentual, periodoNotasPadrao, periodoPadrao, trimestreRotulo,
} from '../src/features/faturamento/faturamentoCore';

// Gestão › Faturamento (2026-12-03; The Manuscript, 20_FATURAMENTO.md): o que a tela calcula sobre a resposta das Functions.

test('período padrão: totais do início do ano até hoje; notas do início do mês até hoje (Brasília)', () => {
  assert.equal(hojeIso(new Date('2026-12-04T02:30:00Z')), '2026-12-03', '23:30 em Brasília ainda é o dia 3');
  assert.deepEqual(periodoPadrao('2026-12-03'), { inicio: '2026-01-01', fim: '2026-12-03' });
  assert.deepEqual(periodoNotasPadrao('2026-12-03'), { inicio: '2026-12-01', fim: '2026-12-03' });
});

test('período: as mesmas regras das Functions (até 1 ano nos totais, até 31 dias nas notas)', () => {
  assert.equal(erroDoPeriodo('2026-01-01', '2026-12-31', MAX_DIAS_TOTAIS), null);
  assert.equal(erroDoPeriodo('2025-01-01', '2026-01-02', MAX_DIAS_TOTAIS), 'O período vai até 1 ano.');
  assert.equal(erroDoPeriodo('2026-05-01', '2026-05-31', MAX_DIAS_NOTAS), null);
  assert.equal(erroDoPeriodo('2026-05-01', '2026-06-01', MAX_DIAS_NOTAS), 'O período vai até 31 dias.');
  assert.equal(erroDoPeriodo('2026-02-01', '2026-01-01', MAX_DIAS_TOTAIS), 'O início precisa ser antes do fim.');
  assert.equal(erroDoPeriodo('', '2026-01-01', MAX_DIAS_TOTAIS), 'Preencha as duas datas.');
  assert.equal(erroDoPeriodo('2026-02-30', '2026-03-01', MAX_DIAS_TOTAIS), 'Preencha as duas datas.');
});

test('escala do gráfico em valores redondos, cobrindo o maior mês', () => {
  assert.deepEqual(escalaRedonda(950_000), [0, 250_000, 500_000, 750_000, 1_000_000]);
  assert.deepEqual(escalaRedonda(0), [0, 0.25, 0.5, 0.75, 1]);
  const e = escalaRedonda(3_400_000);
  assert.ok(e[e.length - 1] >= 3_400_000 && e.length <= 6);
});

test('rótulos: meses, trimestres, empresas pelo nome curto e participação', () => {
  assert.equal(mesCurto('2026-03', false), 'mar');
  assert.equal(mesCurto('2025-12', true), 'dez/25');
  assert.equal(trimestreRotulo('2026-T2'), '2º tri/26');
  assert.equal(empresaCurta('2', 'LEDUR PRE FABRICADOS LTDA'), 'Ledur');
  assert.equal(empresaCurta('9', 'Outra'), 'Outra');
  assert.equal(percentual(0.1234), '12,3%');
  assert.equal(percentual(null), '—');
});

test('o que ficou fora: dois grupos e só os motivos com documento ou valor', () => {
  const grupos = foraEmGrupos([
    { categoria: 'REMESSA_CANTEIRO', valor: 700, qtdDocumentos: 3 },
    { categoria: 'TRANSFERENCIA_ENTRE_EMPRESAS', valor: 0, qtdDocumentos: 0 },
    { categoria: 'NOTA_CANCELADA', valor: 10, qtdDocumentos: 1 },
    { categoria: 'MOTIVO_NOVO', valor: 5, qtdDocumentos: 1 },
  ]);
  assert.deepEqual(grupos.map((g) => [g.titulo, g.itens.map((i) => i.categoria)]), [
    ['Não é venda', ['REMESSA_CANTEIRO']],
    ['Venda que não conta', ['NOTA_CANCELADA', 'MOTIVO_NOVO']],
  ]);
});

test('falhas das Functions viram mensagens para quem usa a tela', () => {
  assert.equal(mensagemDeErro({ code: 'functions/permission-denied', message: 'Acesso não autorizado.' }), 'Você não tem acesso a esta consulta.');
  assert.match(mensagemDeErro({ code: 'functions/permission-denied', message: 'ERP_AUTH_ERROR' }), /ERP recusou/);
  assert.match(mensagemDeErro({ code: 'functions/unavailable', message: 'ERP_CONNECTION_ERROR' }), /não respondeu/);
  assert.match(mensagemDeErro(new Error('x')), /Não foi possível/);
});
