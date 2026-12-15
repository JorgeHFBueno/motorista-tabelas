import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaDaPagina, caminhoDaRota, lerMarcacao, lerMensagem, notificacaoDe, podeConcluir, resumirMarcacoes, rotaDaPagina, semanaDe, tempoLegivel, usaWeb, type Marcacao } from '../src/services/marcacoesCore';
import type { AuthorizationProfile } from '../src/services/authorizationProfileCore';

// Marcação por página (piloto de 2026-12-08). Só dados fictícios.
const perfil = (p: Partial<AuthorizationProfile>): AuthorizationProfile => ({
  exists: true, source: 'funcionarios', ativo: true, adm2: false, motorista: false, frentista: false, mecanico: false,
  retr0: false, areas: {}, id: 'x', nome: 'X', ...p,
});

test('usa a WEB: ativo com adm2 ou alguma área', () => {
  assert.equal(usaWeb(perfil({ adm2: true })), true);
  assert.equal(usaWeb(perfil({ areas: { almoxarifado: 'ver' } })), true);
  assert.equal(usaWeb(perfil({ motorista: true })), false);
  assert.equal(usaWeb(perfil({ adm2: true, ativo: false })), false);
  assert.equal(usaWeb(null), false);
});

test('rota da página: caminho e busca, sem ?aviso= nem ?marcacao=', () => {
  assert.equal(rotaDaPagina('/erp/produtos/70068', ''), '/erp/produtos/70068');
  assert.equal(rotaDaPagina('/friday/quadros/1', '?item=2&aviso=a&marcacao=m'), '/friday/quadros/1?item=2');
  assert.equal(rotaDaPagina('/x', '?marcacao=m'), '/x');
  assert.equal(rotaDaPagina('/x', '?marcacao=m&via=updog&a=1'), '/x?a=1');
});

test('marcação lida: abertura sem hora não conta; nome cai no uid', () => {
  const m = lerMarcacao('m1', { deUid: 'eu', para: ['ana', 7, 'bia'], criadoEm: new Date('2026-12-08T12:00:00Z'), abertoEm: { ana: { toDate: () => new Date('2026-12-08T12:30:00Z') }, bia: null } });
  assert.deepEqual(m?.para, ['ana', 'bia']);
  assert.equal(m?.deNome, 'eu');
  assert.deepEqual(Object.keys(m?.abertoEm ?? {}), ['ana']);
  assert.equal(lerMarcacao('m2', { para: [] }), null);
});

test('semana: a segunda-feira em Brasília (domingo à noite em Brasília ainda é a semana anterior)', () => {
  assert.equal(semanaDe(new Date('2026-12-08T15:00:00Z')), '2026-12-07');
  assert.equal(semanaDe(new Date('2026-12-07T02:00:00Z')), '2026-11-30');
  assert.equal(semanaDe(new Date('2026-12-13T23:00:00Z')), '2026-12-07');
});

const em = (iso: string) => new Date(iso);
const marcacao = (id: string, deUid: string, para: string[], criado: string, abertos: Record<string, string> = {}, extra: Record<string, unknown> = {}): Marcacao =>
  lerMarcacao(id, {
    deUid, deNome: deUid.toUpperCase(), para, criadoEm: em(criado),
    abertoEm: Object.fromEntries(Object.entries(abertos).map(([u, d]) => [u, em(d)])), ...extra,
  }) as Marcacao;

test('números: quem marcou, quem abriu, taxa, tempo típico (mediana), por semana e por pessoa; adm2 de fora por padrão', () => {
  const lista = [
    marcacao('a', 'ana', ['bia', 'caio'], '2026-12-08T12:00:00Z', { bia: '2026-12-08T12:10:00Z' }),
    marcacao('b', 'ana', ['caio'], '2026-12-09T12:00:00Z', { caio: '2026-12-09T13:00:00Z' }),
    marcacao('c', 'bia', ['ana'], '2026-12-15T12:00:00Z', { ana: '2026-12-15T12:30:00Z' }),
    marcacao('d', 'chefe', ['ana'], '2026-12-15T12:00:00Z'),
  ];
  const r = resumirMarcacoes(lista, new Set(['chefe']), false);
  assert.equal(r.pessoasQueMarcaram, 2);
  assert.equal(r.marcacoes, 3);
  assert.equal(r.marcados, 4);
  assert.equal(r.abertos, 3);
  assert.equal(r.pessoasQueAbriram, 3);
  assert.equal(r.taxaAbertura, 0.75);
  assert.equal(r.tempoTipicoMin, 30);
  assert.deepEqual(r.porSemana.map((s) => [s.semana, s.marcacoes, s.abertos]), [['2026-12-07', 2, 2], ['2026-12-14', 1, 1]]);
  assert.deepEqual(r.porPessoa.map((p) => [p.uid, p.marcacoes, p.marcados, p.abertos]), [['ana', 2, 3, 2], ['bia', 1, 1, 1]]);

  const comAdm2 = resumirMarcacoes(lista, new Set(['chefe']), true);
  assert.equal(comAdm2.marcacoes, 4);
  assert.equal(comAdm2.taxaAbertura, 0.6);

  const vazio = resumirMarcacoes([], new Set(), true);
  assert.equal(vazio.taxaAbertura, null);
  assert.equal(vazio.tempoTipicoMin, null);
});

test('tempo legível', () => {
  assert.equal(tempoLegivel(null), '—');
  assert.equal(tempoLegivel(12.4), '12 min');
  assert.equal(tempoLegivel(90), '1,5 h');
  assert.equal(tempoLegivel(3 * 1440), '3 dias');
});

// ---------------------------------------------------------------- versão 2 (UpDog): tarefa com conversa e canais

test('tarefa lida: a versão 1 vira tarefa aberta da WEB, com quem iniciou e os marcados como participantes', () => {
  const v1 = lerMarcacao('m1', { deUid: 'eu', para: ['ana'], criadoEm: em('2026-12-08T12:00:00Z'), rota: '/erp', titulo: 'ERP', mensagem: 'Confere?' }) as Marcacao;
  assert.deepEqual(v1.participantes, ['eu', 'ana']);
  assert.equal(v1.situacao, 'aberta');
  assert.equal(v1.origem, 'web');
  assert.equal(v1.mensagens, 0);
  const v2 = lerMarcacao('m2', { deUid: 'eu', para: ['ana'], participantes: ['eu', 'ana', 'caio'], origem: 'updog', situacao: 'concluida', abertoVia: { ana: 'updog', caio: 'x' } }) as Marcacao;
  assert.deepEqual(v2.participantes, ['eu', 'ana', 'caio']);
  assert.equal(v2.origem, 'updog');
  assert.deepEqual(v2.abertoVia, { ana: 'updog', caio: 'aviso' });
  assert.equal(podeConcluir(v1, 'eu'), true);
  assert.equal(podeConcluir(v1, 'ana'), false);
  assert.equal(podeConcluir(v2, 'eu'), false);
  assert.equal(podeConcluir(v1, undefined), false);
});

test('mensagem lida: sem autor ou texto sai; canal WEB por padrão', () => {
  assert.deepEqual(lerMensagem('x', { deUid: 'ana', deNome: 'Ana', texto: 'Feito', marcou: ['caio', 3], via: 'updog', criadoEm: em('2026-12-08T12:00:00Z') }),
    { id: 'x', deUid: 'ana', deNome: 'Ana', texto: 'Feito', marcou: ['caio'], via: 'updog', criadoEm: em('2026-12-08T12:00:00Z') });
  assert.equal(lerMensagem('x', { deUid: 'ana', texto: 'ok' })?.via, 'web');
  assert.equal(lerMensagem('x', { texto: 'ok' }), null);
});

test('números por canal: criadas, aberturas, mensagens e pessoas de cada um; conversas e conclusões', () => {
  const lista = [
    marcacao('a', 'ana', ['bia', 'caio'], '2026-12-08T12:00:00Z', { bia: '2026-12-08T12:10:00Z', caio: '2026-12-08T12:20:00Z' }, {
      abertoVia: { bia: 'updog', caio: 'aviso' }, mensagens: 3, mensagensVia: { web: 1, updog: 2 }, autoresVia: { web: ['caio'], updog: ['bia', 'ana'] },
      situacao: 'concluida', concluidaEm: em('2026-12-08T14:00:00Z'),
    }),
    marcacao('b', 'bia', ['ana'], '2026-12-09T12:00:00Z', {}, { origem: 'updog' }),
  ];
  const r = resumirMarcacoes(lista, new Set(), true);
  assert.deepEqual(r.porCanal, [
    { canal: 'web', pessoas: 2, criadas: 1, aberturas: 1, mensagens: 1 },
    { canal: 'updog', pessoas: 2, criadas: 1, aberturas: 1, mensagens: 2 },
  ]);
  assert.equal(r.conversas, 1);
  assert.equal(r.concluidas, 1);
  assert.equal(r.tempoTipicoConclusaoMin, 120);
});

test('área da página: o prefixo da rota; páginas sem área (Início, Projetos, só adm2) ficam sem', () => {
  assert.equal(areaDaPagina('/logistica/cronograma'), 'logistica');
  assert.equal(areaDaPagina('/erp/produtos/70068'), 'erp');
  assert.equal(areaDaPagina('/almoxarifado/compras'), 'almoxarifado');
  assert.equal(areaDaPagina('/testes/cotacoes'), 'almoxarifado');
  assert.equal(areaDaPagina('/friday/quadros/12'), 'friday');
  assert.equal(areaDaPagina('/cadastros/editar/usuarios'), 'cadastros');
  assert.equal(areaDaPagina('/cadastros/uso'), null);
  assert.equal(areaDaPagina('/gestao/projetos'), null);
  assert.equal(areaDaPagina('/'), null);
  assert.equal(areaDaPagina('/erpx'), null);
  assert.equal(caminhoDaRota('/friday/quadros/12?item=34'), '/friday/quadros/12');
});

test('quem vê e avisos: sem campo, só os marcados e toda resposta; a escolha de cada um', () => {
  const v1 = lerMarcacao('m1', { deUid: 'a', para: ['b'] })!;
  assert.equal(v1.visibilidade, 'marcados');
  assert.equal(notificacaoDe(v1, 'b'), 'todas');
  const m = lerMarcacao('m2', { deUid: 'a', para: ['b'], visibilidade: 'areas', areas: ['engenharia'], areasPagina: ['logistica'], notificar: { b: 'marcado', c: 'x' } })!;
  assert.deepEqual([m.visibilidade, m.areas, m.areasPagina], ['areas', ['engenharia'], ['logistica']]);
  assert.equal(notificacaoDe(m, 'b'), 'marcado');
  assert.equal(notificacaoDe(m, 'c'), 'todas');
});
