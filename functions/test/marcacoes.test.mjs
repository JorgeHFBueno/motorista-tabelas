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
  assert.deepEqual(p, { para: ['ana', 'bia'], rota: '/logistica/cronograma', titulo: 'Cronograma Logístico', campo: 'Preço de venda', mensagem: 'Confere?' });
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
