import { test } from 'node:test';
import assert from 'node:assert/strict';

const d = await import('../lib/comprasPedidoAvisosDominio.js');

// Avisos dos pedidos de compra (/compras/pedidos). Só dados fictícios.
const PEDIDO = {
  numero: 117, item: 'Cimento CP-II', quantidade: 3, unidade: 'cx', prioridadeSugerida: 'urgente', precisaAte: '2026-12-28',
  solicitante: { id: 'ana', nome: 'Ana Souza' }, criadoPor: 'ana', status: 'aberto', motivo: null, prazoPrevisto: null,
  historico: [{ em: '2026-12-21T10:00', quem: 'Ana Souza', texto: 'Pediu' }],
};

test('pedido novo: código, item com quantidade, data e prioridade sugerida, a tela dos pedidos', () => {
  const a = d.avisoPedidoNovo('117', PEDIDO);
  assert.equal(a.area, 'compras');
  assert.equal(a.tipo, 'pedido_compra_novo');
  assert.equal(a.titulo, 'Novo pedido de compra PC-0117');
  assert.equal(a.mensagem, '3 cx Cimento CP-II · precisa até 28/12 · prioridade sugerida urgente');
  assert.equal(a.rota, '/compras/pedidos');
  assert.equal(a.local, 'Pedidos de compra');
  assert.equal(a.deUid, 'ana');
  assert.equal(a.deNome, 'Ana Souza');
  assert.deepEqual(a.origem, { colecao: 'compras-pedidos', id: '117' });
  assert.equal(a.lida, false);
  assert.equal('criadoEm' in a, false);
  // Importado do Friday sem quantidade nem data: só o item.
  assert.equal(d.avisoPedidoNovo('5', { numero: 5, item: 'Luvas', quantidade: null }).mensagem, 'Luvas');
});

test('pedido novo vai para quem edita a área Compras, ativo, menos quem pediu', () => {
  const uids = d.destinatariosPedidoNovo([
    { id: 'gui', data: { ativo: true, areas: { compras: 'editar' } } },
    { id: 'ana', data: { ativo: true, areas: { compras: 'editar' } } },
    { id: 'bia', data: { ativo: false, areas: { compras: 'editar' } } },
    { id: 'caio', data: { ativo: true, areas: { compras: 'ver' } } },
    { id: 'adm', data: { ativo: true, perfis: { adm2: true } } },
    { id: 'x', data: undefined },
  ], PEDIDO);
  assert.deepEqual(uids, ['gui']);
});

test('mudança de status: só quando muda, para um status conhecido', () => {
  assert.equal(d.mudouStatus(PEDIDO, { ...PEDIDO, status: 'aprovado' }), true);
  assert.equal(d.mudouStatus(PEDIDO, { ...PEDIDO, prioridade: 'alta' }), false);
  assert.equal(d.mudouStatus(undefined, PEDIDO), false);
  assert.equal(d.mudouStatus(PEDIDO, undefined), false);
  assert.equal(d.mudouStatus(PEDIDO, { ...PEDIDO, status: 'outro' }), false);
});

test('aviso de status: frase do status, prazo no aprovado, motivo no negado, quem mudou', () => {
  const quem = (texto) => [...PEDIDO.historico, { em: '2026-12-21T11:00', quem: 'Guilherme', texto }];
  const aprovado = d.avisoStatus('117', { ...PEDIDO, status: 'aprovado', prazoPrevisto: '2026-12-30', historico: quem('Aprovou') });
  assert.equal(aprovado.tipo, 'pedido_compra_status');
  assert.equal(aprovado.titulo, 'Seu pedido PC-0117 foi aprovado');
  assert.equal(aprovado.mensagem, '3 cx Cimento CP-II · prazo previsto 30/12');
  assert.equal(aprovado.deNome, 'Guilherme');
  assert.equal(aprovado.rota, '/compras/pedidos');
  const negado = d.avisoStatus('117', { ...PEDIDO, status: 'negado', motivo: 'Tem no estoque', prazoPrevisto: '2026-12-30', historico: quem('Negou') });
  assert.equal(negado.titulo, 'Seu pedido PC-0117 foi negado');
  assert.equal(negado.mensagem, '3 cx Cimento CP-II · motivo: Tem no estoque');
  assert.equal(d.avisoStatus('117', { ...PEDIDO, status: 'em_analise' }).titulo, 'Seu pedido PC-0117 está em análise');
  assert.equal(d.avisoStatus('117', { ...PEDIDO, status: 'pedido' }).titulo, 'Seu pedido PC-0117 foi comprado');
  assert.equal(d.avisoStatus('117', { ...PEDIDO, status: 'entregue' }).titulo, 'Seu pedido PC-0117 foi entregue');
});

test('status vai para quem pediu, menos quando foi ele que mudou; sem solicitante, ninguém', () => {
  const pelo = (quem) => ({ ...PEDIDO, status: 'em_analise', historico: [...PEDIDO.historico, { quem, texto: 'Status' }] });
  assert.equal(d.destinatarioStatus(pelo('Guilherme')), 'ana');
  assert.equal(d.destinatarioStatus(pelo('ana  souza')), null);
  assert.equal(d.destinatarioStatus({ ...PEDIDO, solicitante: null }), null);
});

test('ids estáveis por pedido (novo) e por evento (status), e por pessoa', () => {
  assert.equal(d.idAvisoPedidoNovo('117', 'gui'), d.idAvisoPedidoNovo('117', 'gui'));
  assert.notEqual(d.idAvisoPedidoNovo('117', 'gui'), d.idAvisoPedidoNovo('117', 'bia'));
  assert.match(d.idAvisoPedidoNovo('117', 'gui'), /^pcn_[0-9a-f]{28}$/);
  assert.notEqual(d.idAvisoStatus('ev1', 'ana'), d.idAvisoStatus('ev2', 'ana'));
  assert.match(d.idAvisoStatus('ev1', 'ana'), /^pcs_[0-9a-f]{28}$/);
});
