import assert from 'node:assert/strict';
import test from 'node:test';
import { documentosDoPlano, nomesSemPar, RESPONSAVEIS } from '../tools/gestao-projetos/documentos';
import { OBJETIVOS, PROJETOS as PLANO } from '../tools/gestao-projetos/planoExcel';
import {
  alertasEtapa, chavePessoa, contarSituacoes, diasEtapa, filtrarProjetos, FILTROS_VAZIOS, intervaloCalendario, meusProjetos, objetivosDe,
  participantesDe, periodoProjeto, projetoDoDocumento, proximaOrdem, responsaveis, situacaoEtapa, situacaoProjeto, textoData, type Etapa, type Projeto,
} from '../src/features/gestao-projetos/projetosDominio';

// Gestão de Projetos (/gestao/projetos, 2026-12-02; The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md
// e 03_APLICACAO_WEB/18_GESTAO_DE_PROJETOS.md). Os projetos reais passam pela carga (documentosDoPlano) e pela leitura
// (projetoDoDocumento), como no Firestore.
const pessoa = (nome: string) => ({ uid: `uid-${nome}`, nome });
const DOCUMENTOS = documentosDoPlano(OBJETIVOS, PLANO, pessoa, new Date('2026-12-02T12:00:00Z'));
const PROJETOS = DOCUMENTOS.map((d) => projetoDoDocumento(d.id, d.dados as unknown as Record<string, unknown>));
const etapa = (extra: Partial<Etapa> = {}): Etapa => ({
  id: 'e1', etapa: 'E', comoFazer: '', responsaveis: [pessoa('Willian')], inicio: '2026-12-01', prazo: '2026-12-10', status: 'nao-iniciado', ordem: 0, adiamento: '', ...extra,
});
const projeto = (etapas: Etapa[]): Projeto => ({ docId: 'p', id: 99, objetivo: 1, objetivoTitulo: 'O', nome: 'P', etapas });

test('plano: the Excel transcription keeps 12 objetivos, 35 projetos and 140 etapas, 4 per projeto', () => {
  assert.equal(OBJETIVOS.length, 12);
  assert.equal(PLANO.length, 35);
  assert.deepEqual([...new Set(PLANO.map((p) => p.etapas.length))], [4]);
  assert.deepEqual(PLANO.map((p) => p.id), Array.from({ length: 35 }, (_, i) => i + 1));
  assert.ok(PLANO.every((p) => OBJETIVOS.some((o) => o.numero === p.objetivo)));
  const status = new Set(PLANO.flatMap((p) => p.etapas.map((e) => e.status)));
  assert.deepEqual([...status].sort(), ['Concluído', 'Em andamento', 'Não iniciado']);
  const datas = PLANO.flatMap((p) => p.etapas.flatMap((e) => [e.inicio, e.prazo]));
  assert.ok(datas.every((d) => d === null || d === 'A validar' || /^\d{4}-\d{2}-\d{2}$/.test(d)));
});

test('carga: one document per projeto (pe-N), etapas e1…e4 in order, status ids, people by UID, nothing lost on reading', () => {
  assert.equal(DOCUMENTOS.length, 35);
  const d5 = DOCUMENTOS.find((d) => d.id === 'pe-5')!;
  assert.deepEqual(Object.keys(d5.dados.etapas), ['e1', 'e2', 'e3', 'e4']);
  assert.equal(d5.dados.objetivo.numero, 2);
  assert.equal(d5.dados.etapaAlterada, null);
  assert.deepEqual(new Set(DOCUMENTOS.flatMap((d) => Object.values(d.dados.etapas).map((e) => e.status))), new Set(['nao-iniciado', 'em-andamento', 'concluido']));
  const p1 = PROJETOS.find((p) => p.id === 1)!;
  assert.deepEqual(p1.etapas.map((e) => e.etapa), PLANO[0].etapas.map((e) => e.etapa));
  assert.deepEqual(p1.etapas[0].responsaveis, [pessoa('Willian'), pessoa('Sérgio'), pessoa('Samuel')]);
  assert.equal(p1.objetivoTitulo, OBJETIVOS[0].titulo);
  assert.equal(PROJETOS.reduce((t, p) => t + p.etapas.length, 0), 140);
  assert.deepEqual(objetivosDe(PROJETOS).map((o) => o.numero), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(proximaOrdem(p1), 4);
  // Every name in the plan is matched: a UID, or null for the ones kept by name only (Mariana and Planacon, 2026-12-02).
  assert.deepEqual(nomesSemPar(PLANO), []);
  assert.deepEqual(Object.entries(RESPONSAVEIS).filter(([, uid]) => !uid).map(([n]) => n), ['Mariana', 'Planacon']);
});

test('leitura: stages come in ordem; bad dates and people without uid nor name are dropped, "A validar" is kept', () => {
  const p = projetoDoDocumento('x', {
    numero: 7, nome: 'N', objetivo: { numero: 3, titulo: 'T' },
    etapas: {
      b: { nome: 'Segunda', ordem: 1, inicio: '01/02/2027', prazo: 'A validar', responsaveis: [{ uid: null, nome: 'Planacon' }, { uid: 'u1', nome: 'Ana' }, { uid: null, nome: '' }], status: 'concluido' },
      a: { nome: 'Primeira', ordem: 0 },
    },
  });
  assert.deepEqual(p.etapas.map((e) => e.etapa), ['Primeira', 'Segunda']);
  assert.equal(p.etapas[1].inicio, null);
  assert.equal(p.etapas[1].prazo, 'A validar');
  assert.deepEqual(p.etapas[1].responsaveis, [{ uid: null, nome: 'Planacon' }, { uid: 'u1', nome: 'Ana' }]);
  assert.equal(p.etapas[0].adiamento, '');
});

test('situacao: concluido wins; a past prazo is "atrasada"; a past início while not started is "inicio-vencido"', () => {
  const hoje = '2026-12-05';
  assert.equal(situacaoEtapa(etapa({ status: 'concluido', prazo: '2026-11-01' }), hoje), 'concluida');
  assert.equal(situacaoEtapa(etapa({ status: 'em-andamento', prazo: '2026-12-04' }), hoje), 'atrasada');
  assert.equal(situacaoEtapa(etapa({ status: 'em-andamento' }), hoje), 'andamento');
  assert.equal(situacaoEtapa(etapa(), hoje), 'inicio-vencido');
  assert.equal(situacaoEtapa(etapa({ inicio: '2026-12-06' }), hoje), 'nao-iniciada');
  assert.equal(situacaoEtapa(etapa({ inicio: 'A validar', prazo: 'A validar' }), hoje), 'nao-iniciada');
  // An added label (not one of the three) counts as not started.
  assert.equal(situacaoEtapa(etapa({ status: 'pausado', inicio: '2026-12-06' }), hoje), 'nao-iniciada');
});

test('projeto: period is min..max of the valid dates; situation is the most urgent stage', () => {
  const p = projeto([etapa({ status: 'concluido', inicio: '2026-11-01', prazo: '2026-11-10' }), etapa({ id: 'e2', inicio: 'A validar', prazo: '2027-01-31' })]);
  assert.deepEqual(periodoProjeto(p), { inicio: '2026-11-01', fim: '2027-01-31' });
  assert.equal(situacaoProjeto(p, '2026-11-20'), 'andamento');
  assert.equal(situacaoProjeto(p, '2027-02-01'), 'atrasada');
  assert.equal(situacaoProjeto(projeto([etapa({ status: 'concluido' })]), '2026-11-20'), 'concluida');
});

test('alertas: prazo before início and a stage starting before the previous one are flagged, nothing is corrected', () => {
  const p = projeto([etapa({ inicio: '2027-07-01', prazo: '2027-08-16' }), etapa({ id: 'e2', inicio: '2026-10-02', prazo: '2026-09-01' })]);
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

test('filtros: search in the projeto keeps all stages; responsável (by UID) and situação filter stages', () => {
  const hoje = '2026-12-02';
  assert.equal(filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, busca: 'holding' }, hoje)[0].etapas.length, 4);
  const jorge = filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, responsavel: 'uid-Jorge' }, hoje);
  assert.deepEqual(jorge.map((p) => [p.id, p.indices]), [[24, [0, 1, 2, 3]]]);
  const concluidas = filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, situacoes: ['concluida'] }, hoje);
  assert.ok(concluidas.every((p) => p.etapas.every((e) => e.status === 'concluido')));
  const contagem = contarSituacoes(PROJETOS, hoje);
  assert.equal(Object.values(contagem).reduce((a, b) => a + b, 0), 140);
  assert.equal(contagem.concluida, PROJETOS.flatMap((p) => p.etapas).filter((e) => e.status === 'concluido').length);
  assert.deepEqual(responsaveis(PROJETOS)[0], pessoa('Willian'));
  // Someone without a UID is filtered by name (chavePessoa).
  const semCadastro = { uid: null, nome: 'Planacon' };
  const pl = projeto([etapa({ responsaveis: [semCadastro] }), etapa({ id: 'e2' })]);
  assert.deepEqual(filtrarProjetos([pl], { ...FILTROS_VAZIOS, responsavel: chavePessoa(semCadastro) }, hoje)[0].indices, [0]);
  assert.equal(chavePessoa(semCadastro), 'nome:Planacon');
  // The search also finds the responsible person by name.
  assert.ok(filtrarProjetos(PROJETOS, { ...FILTROS_VAZIOS, busca: 'Ritter' }, hoje).length > 0);
});

test('calendario: month bounds around every date; textoData keeps "A validar"', () => {
  // 5.3 (prazo 11/01/26 before its início) stays out; 3.3 (from 02/10/26) is in.
  assert.deepEqual(intervaloCalendario(PROJETOS, '2026-12-02'), { inicio: '2026-10-01', fim: '2028-02-29' });
  assert.deepEqual(periodoProjeto(PROJETOS.find((x) => x.id === 5)!), { inicio: '2026-11-30', fim: '2027-01-31' });
  assert.equal(textoData('A validar'), 'A validar');
  assert.equal(textoData(null), '—');
  assert.equal(textoData('2026-12-02'), '02/12/26');
});

test('participantes (2026-12-03): the UIDs of every stage, once, sorted; name-only people stay out', () => {
  const etapas = [
    etapa({ responsaveis: [pessoa('Willian'), { uid: null, nome: 'Planacon' }] }),
    etapa({ id: 'e2', responsaveis: [pessoa('Brayan'), pessoa('Willian')] }),
    etapa({ id: 'e3', responsaveis: [] }),
  ];
  assert.deepEqual(participantesDe(etapas), ['uid-Brayan', 'uid-Willian']);
  assert.deepEqual(participantesDe([]), []);
  // The real plan: Mariana and Planacon are name-only in the load, so they are never participants
  const real = documentosDoPlano(OBJETIVOS, PLANO, (nome) => (RESPONSAVEIS[nome] ? { uid: RESPONSAVEIS[nome], nome } : { uid: null, nome }), new Date())
    .map((d) => projetoDoDocumento(d.id, d.dados as unknown as Record<string, unknown>));
  assert.ok(real.every((p) => participantesDe(p.etapas).every((uid) => !uid.startsWith('nome:'))));
  assert.ok(real.some((p) => p.etapas.some((e) => e.responsaveis.some((r) => r.uid === null))));
});

test('meusProjetos (Home): the next open stage of the person by prazo; late ones first; projects with everything done last', () => {
  const de = (id: number, etapas: Etapa[]): Projeto => ({ ...projeto(etapas), docId: `p${id}`, id });
  const lista = meusProjetos([
    de(1, [etapa({ prazo: '2026-12-20' }), etapa({ id: 'e2', prazo: '2026-12-15', ordem: 1 })]),
    de(2, [etapa({ status: 'concluido', prazo: '2026-11-01' })]),
    de(3, [etapa({ prazo: '2026-11-30' }), etapa({ id: 'e2', prazo: '2026-11-01', responsaveis: [pessoa('Brayan')] })]),
    de(4, [etapa({ prazo: null }), etapa({ id: 'e2', prazo: 'A validar', ordem: 1 })]),
  ], 'uid-Willian', '2026-12-03');
  assert.deepEqual(lista.map((m) => m.projeto.id), [3, 1, 4, 2]);
  assert.deepEqual(lista.map((m) => m.proxima?.id ?? null), ['e1', 'e2', 'e1', null]);
  assert.deepEqual(lista.map((m) => m.atrasada), [true, false, false, false]);
});
