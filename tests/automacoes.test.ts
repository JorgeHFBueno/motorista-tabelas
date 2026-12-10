import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTOMACOES, agendaTexto, contarPorResultado, ordenarAutomacoes, preencher, proximaExecucao, rodadasDe, ultimasExecucoes, type Automacao,
} from '../src/features/testes/automacoes/automacoes';

// /testes/automacoes (2026-12-10): regras do esqueleto da Central dos robôs. 2026-12-10 é uma quinta-feira.
const agora = '2026-12-10T17:30';

test('automacoes: errors first, then partial, then all good', () => {
  const ordem = ordenarAutomacoes(AUTOMACOES).map((a) => a.atual.resultado);
  const primeiroParcial = ordem.indexOf('parcial');
  const primeiroOk = ordem.indexOf('ok');
  assert.ok(ordem.lastIndexOf('erro') < primeiroParcial);
  assert.ok(ordem.lastIndexOf('parcial') < primeiroOk);
  assert.deepEqual(contarPorResultado(AUTOMACOES), { erro: 2, parcial: 2, ok: 11 });
});

test('automacoes: ids are unique and dependencies exist', () => {
  assert.equal(new Set(AUTOMACOES.map((a) => a.id)).size, AUTOMACOES.length);
  for (const a of AUTOMACOES) for (const d of a.dependeDe ?? []) assert.ok(AUTOMACOES.some((x) => x.id === d), `${a.id} → ${d}`);
});

test('automacoes: daily on business days skips the weekend', () => {
  const a = { tipo: 'diario', hora: '07:20', diasUteis: true } as const;
  assert.deepEqual(ultimasExecucoes(a, '2026-12-14T07:00', 2), ['2026-12-11T07:20', '2026-12-10T07:20']);
  assert.equal(proximaExecucao(a, '2026-12-11T08:00'), '2026-12-14T07:20');
  assert.equal(agendaTexto(a), 'Dias úteis às 07:20');
});

test('automacoes: interval and weekly schedules', () => {
  const i = { tipo: 'intervalo', minutos: 30, das: '06:00', ate: '20:00' } as const;
  assert.deepEqual(ultimasExecucoes(i, agora, 2), ['2026-12-10T17:30', '2026-12-10T17:00']);
  assert.equal(proximaExecucao(i, '2026-12-10T20:10'), '2026-12-11T06:00');
  const s = { tipo: 'semanal', diaSemana: 1, hora: '06:00' } as const;
  assert.deepEqual(ultimasExecucoes(s, agora, 1), ['2026-12-07T06:00']);
});

test('automacoes: the current run carries the current result; a run that did not start has no end', () => {
  const ponto = AUTOMACOES.find((a) => a.id === 'ponto') as Automacao;
  const rs = rodadasDe(ponto, agora);
  assert.equal(rs.length, ponto.historico.length + 1);
  assert.equal(rs[0].resultado, 'erro');
  assert.equal(rs[0].fim, null);
  assert.ok(rs.slice(1).every((r) => r.fim));
  const conc = AUTOMACOES.find((a) => a.id === 'conciliacao') as Automacao;
  assert.equal(rodadasDe(conc, agora)[5].resultado, 'erro'); // histórico 'ooooe…': a 5ª anterior
});

test('automacoes: log placeholders use the run day and the previous business day', () => {
  assert.equal(preencher('{ontem} → {data} {hora}', '2026-12-14T07:20'), '11/12/2026 → 14/12/2026 07:20');
});
