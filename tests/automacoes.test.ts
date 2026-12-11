import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTOMACOES, DIAS_UTEIS, FIM_DE_SEMANA, agendaTexto, contarPorResultado, ordenarAutomacoes, proximaExecucao, resultadoDe, rodadasDe, rotuloDe,
  type AgendaParte, type Automacao,
} from '../src/features/testes/automacoes/automacoes';

// /testes/automacoes (2026-12-10): regras do esqueleto da Central dos robôs. 2026-12-10 é uma quinta-feira.
const porId = (id: string) => AUTOMACOES.find((a) => a.id === id) as Automacao;

test('automacoes: errors first, then waiting, then all good, then without a reading', () => {
  const ordem = ordenarAutomacoes(AUTOMACOES).map(resultadoDe);
  const peso = { erro: 0, aguardando: 1, ok: 2, sem_dados: 3 };
  assert.deepEqual(ordem, [...ordem].sort((x, y) => peso[x] - peso[y]));
  assert.deepEqual(contarPorResultado(AUTOMACOES), { erro: 2, aguardando: 1, ok: 0, sem_dados: 3 });
});

test('automacoes: ids are unique and dependencies exist', () => {
  assert.equal(new Set(AUTOMACOES.map((a) => a.id)).size, AUTOMACOES.length);
  for (const a of AUTOMACOES) for (const d of a.dependeDe ?? []) assert.ok(AUTOMACOES.some((x) => x.id === d), `${a.id} → ${d}`);
});

test('automacoes: the vigia schedule (every 5 min on weekdays, 18:15 and 19:45, 12:30 on weekends)', () => {
  const vigia = porId('vigia').agenda as AgendaParte[];
  assert.equal(proximaExecucao(vigia, '2026-12-10T07:00'), '2026-12-10T07:30');
  assert.equal(proximaExecucao(vigia, '2026-12-10T17:01'), '2026-12-10T17:05');
  assert.equal(proximaExecucao(vigia, '2026-12-10T18:00'), '2026-12-10T18:15');
  assert.equal(proximaExecucao(vigia, '2026-12-11T19:45'), '2026-12-12T12:30');
  assert.equal(proximaExecucao(vigia, '2026-12-13T12:30'), '2026-12-14T07:30');
  assert.equal(agendaTexto(vigia), 'Seg–sex a cada 5 min, das 07:30 às 18:00; Seg–sex às 18:15 e 19:45; Sáb e dom às 12:30');
});

test('automacoes: daily on weekdays skips the weekend; no schedule means "a confirmar"', () => {
  const a: AgendaParte[] = [{ tipo: 'horarios', horas: ['07:20'], dias: DIAS_UTEIS }];
  assert.equal(proximaExecucao(a, '2026-12-11T08:00'), '2026-12-14T07:20');
  assert.equal(proximaExecucao([{ tipo: 'horarios', horas: ['10:00'], dias: FIM_DE_SEMANA }], '2026-12-10T08:00'), '2026-12-12T10:00');
  assert.equal(proximaExecucao(null, '2026-12-10T08:00'), null);
  assert.equal(agendaTexto(null), 'Horário a confirmar');
});

test('automacoes: current run first; an automation without a reading has no runs', () => {
  const conc = rodadasDe(porId('conciliacao'));
  assert.deepEqual(conc.map((r) => r.inicio), ['2026-12-10T07:20', '2026-12-07T07:20']);
  assert.equal(rotuloDe(porId('ponto')), 'Não rodou');
  assert.equal(porId('ponto').atual?.fim, null);
  assert.deepEqual(rodadasDe(porId('ofx')), []);
  assert.equal(rotuloDe(porId('ofx')), 'Sem leitura');
});
