import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTOMACOES, DIAS_UTEIS, FIM_DE_SEMANA, agendaTexto, contarPorResultado, ordenarAutomacoes, proximaExecucao, resultadoDe, rodadasDe, rotuloDe,
  type AgendaParte, type Automacao,
} from '../src/features/testes/automacoes/automacoes';
import { conversaDoDiretor, conversaDoPreso, dormindo } from '../src/features/testes/automacoes/retro/falas';
import { alvoNaFrente, livre, montarMapa } from '../src/features/testes/automacoes/retro/mapa';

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

// /testes/automacoes/retro (2026-12-11): o mapa da prisão e as falas.
test('automacoes retro: one cell per prisoner (the vigia is the warden), worst first near the entrance', () => {
  const presos = ordenarAutomacoes(AUTOMACOES.filter((a) => a.id !== 'vigia'));
  const m = montarMapa(presos, dormindo);
  const ocupadas = m.celas.filter((c) => c.robo).map((c) => c.robo!.id);
  assert.deepEqual([...ocupadas].sort(), presos.map((a) => a.id).sort());
  const pertoDaEntrada = m.celas.reduce((a, b) => (b.x0 > a.x0 || (b.x0 === a.x0 && b.topo) ? b : a));
  assert.equal(pertoDaEntrada.robo?.id, presos[0].id);
  assert.ok(livre(m, m.inicio[0], m.inicio[1]));
  // O preso que não rodou começa na cama.
  const ponto = m.celas.find((c) => c.robo?.id === 'ponto')!;
  assert.deepEqual(ponto.inicio, ponto.cama);
});

test('automacoes retro: talking through the bars, to the warden and to the objects', () => {
  const presos = ordenarAutomacoes(AUTOMACOES.filter((a) => a.id !== 'vigia'));
  const m = montarMapa(presos, dormindo);
  const cela = m.celas.find((c) => c.robo?.id === 'conciliacao')!;
  const alvo = alvoNaFrente(m, cela.x0 + 1, cela.topo ? 5 : 7, cela.topo ? 'cima' : 'baixo');
  assert.equal(alvo?.tipo === 'cela' && alvo.cela.robo?.id, 'conciliacao');
  assert.equal(alvoNaFrente(m, cela.x0 + 1, 6, 'esquerda'), null);
  assert.deepEqual(alvoNaFrente(m, m.diretor[0], m.diretor[1] + 2, 'cima'), { tipo: 'diretor' });
  assert.deepEqual(alvoNaFrente(m, m.inicio[0], m.inicio[1], 'direita'), { tipo: 'portao' });
  assert.ok(!livre(m, cela.x0 + 1, cela.grades));
});

test('automacoes retro: each prisoner tells its card; the warden counts the round', () => {
  const conc = conversaDoPreso(porId('conciliacao'), '2026-12-11T08:00');
  const texto = conc.paginas.join('\n');
  assert.match(texto, /Situação: Erro/);
  assert.match(texto, /Última rodada: 10\/12 07:20 \(2 min\)/);
  assert.match(texto, /Próxima: 14\/12 07:20/);
  assert.match(texto, /Pix entre contas do grupo fica sem Aceitar/);
  assert.deepEqual(conc.opcoes[0], { rotulo: 'Ver a ficha completa', ficha: 'conciliacao' });
  assert.match(conversaDoPreso(porId('ponto'), '2026-12-11T08:00').paginas.join('\n'), /dormi na hora de rodar/);
  assert.equal(conversaDoPreso(porId('ofx'), '2026-12-11T08:00').falante, '???');
  const presos = AUTOMACOES.filter((a) => a.id !== 'vigia');
  assert.match(conversaDoDiretor(porId('vigia'), presos).paginas.join('\n'), /5 detentos no pavilhão:\n2 encrenqueiros/);
});
