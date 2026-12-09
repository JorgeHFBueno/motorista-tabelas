import { test } from 'node:test';
import assert from 'node:assert/strict';

const d = await import('../lib/marcacoesDominio.js');

// Marcação por página (piloto de 2026-12-08). Só dados fictícios.

test('usa a WEB: ativo com adm2 ou alguma área; motorista sozinho, sem área ou inativo, não', () => {
  assert.equal(d.usaWeb({ ativo: true, perfis: { adm2: true } }), true);
  assert.equal(d.usaWeb({ ativo: true, perfis: {}, areas: { engenharia: 'ver' } }), true);
  assert.equal(d.usaWeb({ ativo: true, perfis: { motorista: true }, areas: {} }), false);
  assert.equal(d.usaWeb({ ativo: true, perfis: {}, areas: { inventada: 'ver' } }), false);
  assert.equal(d.usaWeb({ ativo: false, perfis: { adm2: true } }), false);
  assert.equal(d.usaWeb(undefined), false);
});

test('rota: só caminho interno, sem ?aviso= nem ?marcacao=, sem âncora, até 300', () => {
  assert.equal(d.rotaLimpa('/erp/produtos/70068'), '/erp/produtos/70068');
  assert.equal(d.rotaLimpa('/friday/quadros/12?item=34&aviso=a1&marcacao=m1#x'), '/friday/quadros/12?item=34');
  assert.equal(d.rotaLimpa('/cadastros?aviso=a1'), '/cadastros');
  assert.equal(d.rotaLimpa('https://outro.com/x'), null);
  assert.equal(d.rotaLimpa('//outro.com/x'), null);
  assert.equal(d.rotaLimpa('/a b'), null);
  assert.equal(d.rotaLimpa(`/${'a'.repeat(300)}`), null);
  assert.equal(d.rotaLimpa(7), null);
});

test('pedido: pessoas sem repetir, sem o autor e sem caminhos; recado obrigatório até 300; título e campo limpos', () => {
  const p = d.lerPedido({ para: ['ana', 'ana', 'eu', '', 'a/b', 7, 'bia'], rota: '/logistica/cronograma?aviso=z', titulo: '  Cronograma   Logístico ', campo: ' Preço de venda ', mensagem: ' Confere? ' }, 'eu');
  assert.deepEqual(p, { para: ['ana', 'bia'], rota: '/logistica/cronograma', titulo: 'Cronograma Logístico', campo: 'Preço de venda', mensagem: 'Confere?', origem: 'web', visibilidade: 'marcados', areas: [], areasPagina: [] });
  assert.equal(d.lerPedido({ para: ['ana'], rota: '/x', mensagem: 'oi' }, 'eu').titulo, 'uma página');
  assert.equal(d.lerPedido({ para: ['ana'], rota: '/x', mensagem: 'oi', campo: '  ' }, 'eu').campo, null);
  assert.equal(d.lerPedido({ para: ['eu'], rota: '/x', mensagem: 'oi' }, 'eu'), 'Escolha ao menos uma pessoa.');
  assert.match(d.lerPedido({ para: Array.from({ length: 21 }, (_, i) => `u${i}`), rota: '/x', mensagem: 'oi' }, 'eu'), /no máximo 20/);
  assert.equal(d.lerPedido({ para: ['ana'], rota: 'http://x', mensagem: 'oi' }, 'eu'), 'Página inválida.');
  assert.equal(d.lerPedido({ para: ['ana'], rota: '/x', mensagem: '   ' }, 'eu'), 'Escreva o recado.');
  assert.match(d.lerPedido({ para: ['ana'], rota: '/x', mensagem: 'a'.repeat(301) }, 'eu'), /300/);
  assert.equal(d.lerPedido(null, 'eu'), 'Escolha ao menos uma pessoa.');
});

test('aviso: título com a página, local com o campo, rota com ?marcacao=, origem na marcação', () => {
  const pedido = { para: ['ana'], rota: '/friday/quadros/12?item=34', titulo: 'Gestão de Obras', campo: 'Prazo', mensagem: 'Pode ver?' };
  assert.deepEqual(d.avisoDeMarcacao({ marcacaoId: 'm 1', pedido, deUid: 'eu', deNome: 'Jorge' }), {
    area: 'sistema', tipo: 'marcacao', titulo: 'marcou você em Gestão de Obras', mensagem: 'Pode ver?',
    rota: '/friday/quadros/12?item=34&marcacao=m%201', local: 'Gestão de Obras · Prazo',
    deUid: 'eu', deNome: 'Jorge', origem: { colecao: 'marcacoes', id: 'm 1' }, lida: false,
  });
  const semCampo = d.avisoDeMarcacao({ marcacaoId: 'm2', pedido: { ...pedido, rota: '/erp', campo: null }, deUid: 'eu', deNome: 'Jorge' });
  assert.equal(semCampo.rota, '/erp?marcacao=m2');
  assert.equal(semCampo.local, 'Gestão de Obras');
});

test('id do aviso: estável por marcação e pessoa', () => {
  assert.equal(d.idAvisoMarcacao('m1', 'ana'), d.idAvisoMarcacao('m1', 'ana'));
  assert.notEqual(d.idAvisoMarcacao('m1', 'ana'), d.idAvisoMarcacao('m1', 'bia'));
  assert.match(d.idAvisoMarcacao('m1', 'ana'), /^mpg_[0-9a-f]{28}$/);
});

// ---------------------------------------------------------------- versão 2 (UpDog): tarefa com conversa

test('origem: WEB por padrão; no UpDog a tarefa pode nascer sem página (abre o Início)', () => {
  const semPagina = d.lerPedido({ para: ['ana'], mensagem: 'Faz isso?', titulo: 'Conferir notas', origem: 'updog' }, 'eu');
  assert.deepEqual(semPagina, { para: ['ana'], rota: '/', titulo: 'Conferir notas', campo: null, mensagem: 'Faz isso?', origem: 'updog', visibilidade: 'marcados', areas: [], areasPagina: [] });
  assert.equal(d.lerPedido({ para: ['ana'], mensagem: 'x', origem: 'updog' }, 'eu').titulo, 'uma tarefa');
  assert.equal(d.lerPedido({ para: ['ana'], rota: '/erp?x=1', mensagem: 'x', origem: 'updog' }, 'eu').rota, '/erp?x=1');
  assert.equal(d.lerPedido({ para: ['ana'], mensagem: 'x' }, 'eu'), 'Página inválida.');
  assert.equal(d.lerPedido({ para: ['ana'], rota: '/x', mensagem: 'x', origem: 'outra' }, 'eu').origem, 'web');
});

test('resposta: id sem barra, texto de 1 a 1000, marcados sem repetir e sem o autor, até 20; canal', () => {
  assert.deepEqual(d.lerResposta({ id: ' m1 ', texto: ' Feito ', marcar: ['bia', 'bia', 'eu', 3], via: 'updog' }, 'eu'), { id: 'm1', texto: 'Feito', marcar: ['bia'], via: 'updog' });
  assert.deepEqual(d.lerResposta({ id: 'm1', texto: 'ok' }, 'eu'), { id: 'm1', texto: 'ok', marcar: [], via: 'web' });
  assert.equal(d.lerResposta({ id: 'a/b', texto: 'ok' }, 'eu'), 'Tarefa inválida.');
  assert.equal(d.lerResposta({ id: 'm1', texto: '  ' }, 'eu'), 'Escreva a mensagem.');
  assert.match(d.lerResposta({ id: 'm1', texto: 'a'.repeat(1001) }, 'eu'), /1000/);
  assert.match(d.lerResposta({ id: 'm1', texto: 'ok', marcar: Array.from({ length: 21 }, (_, i) => `u${i}`) }, 'eu'), /no máximo 20/);
});

test('participantes: quem iniciou, os marcados e quem entrou depois, sem repetir (a versão 1 não tinha a lista)', () => {
  assert.deepEqual(d.participantesDe({ deUid: 'eu', para: ['ana', 'bia'] }), ['eu', 'ana', 'bia']);
  assert.deepEqual(d.participantesDe({ deUid: 'eu', para: ['ana'], participantes: ['eu', 'ana', 'caio'] }), ['eu', 'ana', 'caio']);
  assert.equal(d.estaAberta({}), true);
  assert.equal(d.estaAberta({ situacao: 'aberta' }), true);
  assert.equal(d.estaAberta({ situacao: 'concluida' }), false);
});

test('avisos da conversa: resposta, marcado agora e conclusão abrem a página com ?marcacao=', () => {
  const m = { rota: '/erp', titulo: 'ERP', campo: 'Preço', mensagem: 'Confere?' };
  const resp = d.avisoDeResposta({ marcacaoId: 'm1', marcacao: m, texto: 'Conferi', deUid: 'ana', deNome: 'Ana', novo: false });
  assert.equal(resp.titulo, 'respondeu em ERP');
  assert.equal(resp.mensagem, 'Conferi');
  assert.equal(resp.rota, '/erp?marcacao=m1');
  assert.equal(resp.local, 'ERP · Preço');
  assert.equal(d.avisoDeResposta({ marcacaoId: 'm1', marcacao: m, texto: 'Olha', deUid: 'ana', deNome: 'Ana', novo: true }).titulo, 'marcou você em ERP');
  const fim = d.avisoDeConclusao({ marcacaoId: 'm1', marcacao: m, deUid: 'eu', deNome: 'Jorge' });
  assert.equal(fim.titulo, 'concluiu a tarefa de ERP');
  assert.equal(fim.mensagem, 'Confere?');
  assert.equal(d.avisoDeResposta({ marcacaoId: 'm1', marcacao: {}, texto: 'x', deUid: 'a', deNome: 'A', novo: false }).rota, '/?marcacao=m1');
  assert.match(d.idAvisoConversa('m1', 'ana', 'x1'), /^mpr_[0-9a-f]{28}$/);
  assert.notEqual(d.idAvisoConversa('m1', 'ana', 'x1'), d.idAvisoConversa('m1', 'ana', 'x2'));
});

test('quem vê: padrão só os marcados; Todos pede a área da página; Áreas pede ao menos uma área válida', () => {
  const base = { para: ['b'], rota: '/logistica/cronograma?semana=2', mensagem: 'oi' };
  const p = d.lerPedido(base, 'a');
  assert.equal(p.visibilidade, 'marcados');
  assert.deepEqual(p.areas, []);
  assert.equal(d.caminhoDe(p.rota), '/logistica/cronograma');
  assert.match(d.lerPedido({ ...base, visibilidade: 'todos' }, 'a'), /não tem uma área/);
  assert.deepEqual(d.lerPedido({ ...base, visibilidade: 'todos', areasPagina: ['logistica', 'inventada'] }, 'a').areasPagina, ['logistica']);
  assert.match(d.lerPedido({ ...base, visibilidade: 'areas', areas: ['inventada'] }, 'a'), /ao menos uma área/);
  const comAreas = d.lerPedido({ ...base, visibilidade: 'areas', areas: ['engenharia', 'engenharia'], areasPagina: ['logistica'] }, 'a');
  assert.deepEqual([comAreas.visibilidade, comAreas.areas], ['areas', ['engenharia']]);
  assert.deepEqual(d.lerPedido({ ...base, visibilidade: 'marcados', areas: ['engenharia'] }, 'a').areas, []);
});

test('vê pela área: Todos = área da página; Áreas = página e uma das áreas; adm2 vê; só marcados, ninguém', () => {
  const log = { ativo: true, perfis: {}, areas: { logistica: 'ver' } };
  const logEng = { ativo: true, perfis: {}, areas: { logistica: 'ver', engenharia: 'editar' } };
  const eng = { ativo: true, perfis: {}, areas: { engenharia: 'ver' } };
  const adm2 = { ativo: true, perfis: { adm2: true } };
  const todos = { visibilidade: 'todos', areasPagina: ['logistica'] };
  assert.equal(d.veTarefaPelaArea(todos, log), true);
  assert.equal(d.veTarefaPelaArea(todos, eng), false);
  assert.equal(d.veTarefaPelaArea(todos, { ...log, ativo: false }), false);
  const areas = { visibilidade: 'areas', areasPagina: ['logistica'], areas: ['engenharia'] };
  assert.equal(d.veTarefaPelaArea(areas, logEng), true);
  assert.equal(d.veTarefaPelaArea(areas, log), false, 'sem a área escolhida');
  assert.equal(d.veTarefaPelaArea(areas, eng), false, 'sem acesso à página');
  assert.equal(d.veTarefaPelaArea({ visibilidade: 'areas', areasPagina: [], areas: ['engenharia'] }, eng), true, 'sem página (UpDog)');
  assert.equal(d.veTarefaPelaArea(areas, adm2), true);
  assert.equal(d.veTarefaPelaArea({ visibilidade: 'marcados', areasPagina: ['logistica'] }, adm2), false);
  assert.equal(d.veTarefaPelaArea({ areasPagina: ['logistica'] }, log), false, 'versão 1: só os marcados');
});

test('notificação: toda resposta por padrão; com "só quando marcado", só se for marcado nela', () => {
  const m = { notificar: { c: 'marcado' } };
  assert.equal(d.notificacaoDe(m, 'b'), 'todas');
  assert.equal(d.notificacaoDe(m, 'c'), 'marcado');
  assert.deepEqual(d.avisadosDaResposta(m, ['a', 'b', 'c'], 'a', []), [{ uid: 'b', marcado: false }]);
  assert.deepEqual(d.avisadosDaResposta(m, ['a', 'b', 'c', 'd'], 'a', ['c', 'd']), [
    { uid: 'b', marcado: false }, { uid: 'c', marcado: true }, { uid: 'd', marcado: true },
  ]);
});
