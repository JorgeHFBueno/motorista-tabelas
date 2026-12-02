import assert from 'node:assert/strict';
import test from 'node:test';
import { OBJETIVOS, PROJETOS } from '../src/features/gestao-projetos/planoEstrategico';
import {
  alertasEtapa, contarSituacoes, diasEtapa, faixas, filtrarProjetos, FILTROS_VAZIOS, intervaloCalendario, periodoProjeto, responsaveis,
  situacaoEtapa, situacaoProjeto, textoData, type Etapa, type Projeto,
} from '../src/features/gestao-projetos/projetosDominio';

// Gestão de Projetos (/gestao/projetos, 2026-12-02; The Manuscript, 03_APLICACAO_WEB/18_GESTAO_DE_PROJETOS.md).
const etapa = (extra: Partial<Etapa> = {}): Etapa => ({ etapa: 'E', comoFazer: '', responsaveis: ['Willian'], inicio: '2026-12-01', prazo: '2026-12-10', status: 'Não iniciado', ...extra });
const projeto = (etapas: Etapa[]): Projeto => ({ id: 99, objetivo: 1, nome: 'P', etapas });

test('plano: the Excel transcription keeps 12 objetivos, 35 projetos and 140 etapas, 4 per projeto', () => {
  assert.equal(OBJETIVOS.length, 12);
  assert.equal(PROJETOS.length, 35);
  assert.deepEqual([...new Set(PROJETOS.map((p) => p.etapas.length))], [4]);
  assert.deepEqual(PROJETOS.map((p) => p.id), Array.from({ length: 35 }, (_, i) => i + 1));
  assert.ok(PROJETOS.every((p) => OBJETIVOS.some((o) => o.numero === p.objetivo)));
  const status = new Set(PROJETOS.flatMap((p) => p.etapas.map((e) => e.status)));
  assert.deepEqual([...status].sort(), ['Concluído', 'Em andamento', 'Não iniciado']);
  const datas = PROJETOS.flatMap((p) => p.etapas.flatMap((e) => [e.inicio, e.prazo]));
  assert.ok(datas.every((d) => d === null || d === 'A validar' || /^\d{4}-\d{2}-\d{2}$/.test(d)));
});

test('situacao: Concluído wins; a past prazo is "atrasada"; a past início while Não iniciado is "inicio-vencido"', () => {
  const hoje = '2026-12-05';
  assert.equal(situacaoEtapa(etapa({ status: 'Concluído', prazo: '2026-11-01' }), hoje), 'concluida');
  assert.equal(situacaoEtapa(etapa({ status: 'Em andamento', prazo: '2026-12-04' }), hoje), 'atrasada');
  assert.equal(situacaoEtapa(etapa({ status: 'Em andamento' }), hoje), 'andamento');
  assert.equal(situacaoEtapa(etapa(), hoje), 'inicio-vencido');
  assert.equal(situacaoEtapa(etapa({ inicio: '2026-12-06' }), hoje), 'nao-iniciada');
  assert.equal(situacaoEtapa(etapa({ inicio: 'A validar', prazo: 'A validar' }), hoje), 'nao-iniciada');
});

test('projeto: period is min..max of the valid dates; situation is the most urgent stage', () => {
  const p = projeto([etapa({ status: 'Concluído', inicio: '2026-11-01', prazo: '2026-11-10' }), etapa({ inicio: 'A validar', prazo: '2027-01-31' })]);
  assert.deepEqual(periodoProjeto(p), { inicio: '2026-11-01', fim: '2027-01-31' });
  assert.equal(situacaoProjeto(p, '2026-11-20'), 'andamento');
  assert.equal(situacaoProjeto(p, '2027-02-01'), 'atrasada');
  assert.equal(situacaoProjeto(projeto([etapa({ status: 'Concluído' })]), '2026-11-20'), 'concluida');
});

test('alertas: prazo before início and a stage starting before the previous one are flagged, nothing is corrected', () => {
  const p = projeto([etapa({ inicio: '2027-07-01', prazo: '2027-08-16' }), etapa({ inicio: '2026-10-02', prazo: '2026-09-01' })]);
  assert.deepEqual(alertasEtapa(p, 0), []);
  assert.equal(alertasEtapa(p, 1).length, 2);
  assert.equal(diasEtapa(p.etapas[1]), null);
  assert.equal(diasEtapa(etapa()), 10);
  // The real Excel: 3.3 starts in 10/2026 (before 3.2) and 5.3 has the prazo before the início.
  const p3 = PROJETOS.find((x) => x.id === 3)!;
  const p5 = PROJETOS.find((x) => x.id === 5)!;
  assert.match(alertasEtapa(p3, 2).join(' '), /antes da etapa anterior/);
  assert.match(alertasEtapa(p5, 2).join(' '), /Prazo \(11\/01\/26\) antes do início/);
});

test('filtros: search in the projeto keeps all stages; responsável and situação filter stages', () => {
  const hoje = '2026-12-02';
  assert.equal(filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, busca: 'holding' }, hoje)[0].etapas.length, 4);
  const jorge = filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, responsavel: 'Jorge' }, hoje);
  assert.deepEqual(jorge.map((p) => [p.id, p.indices]), [[24, [0, 1, 2, 3]]]);
  const concluidas = filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, situacoes: ['concluida'] }, hoje);
  assert.ok(concluidas.every((p) => p.etapas.every((e) => e.status === 'Concluído')));
  const contagem = contarSituacoes(PROJETOS, hoje);
  assert.equal(Object.values(contagem).reduce((a, b) => a + b, 0), 140);
  assert.equal(contagem.concluida, PROJETOS.flatMap((p) => p.etapas).filter((e) => e.status === 'Concluído').length);
  assert.equal(responsaveis(PROJETOS)[0], 'Willian');
});

test('calendario e faixas: month bounds around every date; overlapping bars go to separate lanes', () => {
  // 5.3 (prazo 11/01/26 before its início) stays out; 3.3 (from 02/10/26) is in.
  assert.deepEqual(intervaloCalendario(PROJETOS, '2026-12-02'), { inicio: '2026-10-01', fim: '2028-02-29' });
  assert.deepEqual(periodoProjeto(PROJETOS.find((x) => x.id === 5)!), { inicio: '2026-11-30', fim: '2027-01-31' });
  const f = faixas([{ inicio: '2026-12-01', fim: '2026-12-10' }, { inicio: '2026-12-05', fim: '2026-12-20' }, { inicio: '2026-12-11', fim: '2026-12-12' }]);
  assert.deepEqual(f.map((x) => x.faixa), [0, 1, 0]);
  assert.equal(textoData('A validar'), 'A validar');
  assert.equal(textoData(null), '—');
  assert.equal(textoData('2026-12-02'), '02/12/26');
});
