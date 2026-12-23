import assert from 'node:assert/strict';
import test from 'node:test';
import { comEntrega, createErpExpedicoesService, problemaDaCarga } from '../lib/erpExpedicoes.js';

// Expedições do ERP: a carga leva só o que falta entregar, finalizar soma o entregue no pedido e reabrir tira; a nota prende.
const CAT = { empresas: new Set(['1', '2']), funcionarios: new Set(['5']), semExpedicao: new Set(['9']) };
const HOJE = '2026-12-23';
const item = (x) => ({ item: 1, produto: '10', quantidade: 10, valorUnitario: 2, valorTotal: 20, entregue: 0, faturado: 0, ...x });
const pedido = (codigo, x) => ({ codigo, numero: codigo, tipo: 'V', status: '0', situacao: 'normal', data: '2026-02-10', valor: 20, empresa: '1', cliente: '7', itens: [item()], pagamentos: [], ...x });
const linha = (x) => ({ pedido: '882', item: 1, quantidade: 4, ...x });
const carga = (codigo, x) => ({ codigo, data: '2026-03-12', status: 'aberta', empresa: '1', itens: [linha({ produto: '10' })], pedidos: ['882'], ...x });
const nova = (x) => ({ empresa: '1', data: HOJE, itens: [linha()], ...x });

function montar({ pedidos = [pedido('882')], cargas = [], notas = {} } = {}) {
  const por = (l) => Object.fromEntries(structuredClone(l).map((x) => [x.codigo, x]));
  const e = {
    pedidos: por(pedidos), cargas: por(cargas), contador: null, historico: [],
    indices: { pedidos: pedidos.map((p) => ({ codigo: p.codigo, nomeCliente: 'Cliente Sete', pendente: 99 })), expedicoes: cargas.map((c) => ({ codigo: c.codigo, status: c.status })) },
  };
  const transacao = async (fn) => {
    const pend = []; let gravou = false;
    const ler = async (v) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(v ?? null); };
    const grava = (f) => { gravou = true; pend.push(f); };
    const r = await fn({
      lerExpedicao: (c) => ler(e.cargas[c]), lerPedido: (c) => ler(e.pedidos[c]), lerCargas: (l) => ler(Object.values(e.cargas).filter((x) => x.pedidos.some((p) => l.includes(p)))),
      lerNota: (c) => ler(notas[c]), existePessoa: (c) => ler(c === '90'), lerIndice: (n) => ler(e.indices[n]), lerContador: () => ler(e.contador),
      gravarExpedicao: (x) => grava(() => { e.cargas[x.codigo] = structuredClone(x); }), apagarExpedicao: (c) => grava(() => { delete e.cargas[c]; }),
      gravarItensDoPedido: (c, itens) => grava(() => { e.pedidos[c].itens = structuredClone(itens); }), gravarIndice: (n, i) => grava(() => { e.indices[n] = structuredClone(i); }),
      gravarContador: (n) => grava(() => { e.contador = n; }), gravarHistorico: (x) => grava(() => e.historico.push(x)),
    });
    for (const f of pend) f();
    return r;
  };
  const getEmployee = async (uid) => ({ adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } })[uid];
  return { e, s: createErpExpedicoesService({ getEmployee, catalogos: async () => CAT, transacao }, () => HOJE) };
}
const recusa = (p, re) => assert.rejects(p, (x) => { assert.match(x.message, re); return true; });

test('new load: continues the sequence, takes the product from the pedido, writes the index; only adm2', async () => {
  const { e, s } = montar({ cargas: [carga('1480', { status: 'finalizada', itens: [], pedidos: [] })] });
  await recusa(s.gravar(undefined, nova()), /Autenticação/);
  await recusa(s.gravar('erp', nova()), /não autorizado/);
  for (const [x, re] of [
    [{ empresa: '7' }, /empresa/], [{ data: '2026-02-31' }, /Data/], [{ itens: [] }, /pelo menos um item/], [{ modalidadeFrete: '5' }, /frete/], [{ funcionario: '6' }, /Funcionário/], [{ transportador: '91' }, /transportador 91/],
    [{ itens: [linha({ quantidade: 0 })] }, /Linha 1: informe a quantidade/], [{ itens: [linha(), linha()] }, /repetido/], [{ itens: [linha({ pedido: '900' })] }, /Não existe o pedido 900/], [{ itens: [linha({ item: 2 })] }, /item 2: não existe/],
    [{ itens: [linha({ quantidade: 10.5 })] }, /a carga \(10,5\) passa do que falta entregar \(10\)/], [{ itens: [linha({ fase: '8' })] }, /fase não é deste item/],
  ]) await recusa(s.gravar('adm', nova(x)), re);
  assert.deepEqual(await s.gravar('adm', nova({ transportador: '90', placa: 'abc1d23', funcionario: '5', dataSaida: HOJE })), { codigo: '1481' });
  assert.deepEqual(e.cargas[1481], { codigo: '1481', status: 'aberta', empresa: '1', data: HOJE, dataSaida: HOJE, transportador: '90', placa: 'ABC1D23', funcionario: '5', itens: [linha({ produto: '10' })], pedidos: ['882'] });
  assert.deepEqual([e.indices.expedicoes[0], e.contador], [{ codigo: '1481', data: HOJE, empresa: '1', status: 'aberta', placa: 'ABC1D23', transportador: '90', pedidos: ['882'], quantidade: 4 }, 1482]);
  assert.equal(e.pedidos[882].itens[0].entregue, 0, 'an open load delivers nothing');
});

test('what the load may take: other open loads count, phases have their own limit, purchases, quotes and cancelled do not go', () => {
  const p = (x) => new Map([['882', pedido('882', x)]]);
  const prob = (linhas, ped = p(), outras = [], antes) => problemaDaCarga(linhas, ped, outras, CAT.semExpedicao, antes);
  assert.equal(prob([linha()]), '');
  assert.match(prob([linha({ quantidade: 7 })], p(), [carga('50')]), /falta entregar \(6\)/);
  assert.equal(prob([linha({ quantidade: 7 })], p(), [carga('50', { status: 'finalizada' })]), '', 'the finished one is already in the delivered');
  assert.match(prob([linha()], p({ tipo: 'C' })), /compra/);
  assert.match(prob([linha()], p({ status: '9' })), /não permite expedição/);
  assert.match(prob([linha()], p({ situacao: 'cancelado' })), /cancelado/);
  assert.equal(prob([linha()], p({ status: '9' }), [], [linha()]), '', 'what was already loaded may stay');
  const fases = [{ pavimento: '', fase: '8', subfase: '', quantidade: 6, entregue: 0 }, { pavimento: '', fase: '1', subfase: '', quantidade: 4, entregue: 0 }];
  const comFases = p({ itens: [item({ fases, entregue: 4 })] });
  const levou = [carga('50', { status: 'finalizada', itens: [linha({ fase: '8' })] })];
  assert.equal(prob([linha({ fase: '8', quantidade: 2 }), linha({ fase: '1', quantidade: 4 })], comFases, levou), '');
  assert.match(prob([linha({ fase: '8', quantidade: 3 })], comFases, levou), /falta da fase \(2\)/, 'the phase of Elevor has no delivered: it comes from the loads');
  assert.match(prob([linha({ quantidade: 3 }), linha({ fase: '1', quantidade: 4 })], comFases, levou), /passa do que falta entregar \(6\)/, 'the lines of one item add up');
});

test('finish adds the delivered to the pedido and its index, reopen takes it back; an invoice holds the load', async () => {
  const fases = [{ pavimento: '', fase: '8', subfase: '', quantidade: 6, entregue: 0 }];
  const { e, s } = montar({ pedidos: [pedido('882', { itens: [item({ fases })] }), pedido('883', { empresa: '2' })] });
  const { codigo } = await s.gravar('adm', nova({ itens: [linha({ fase: '8' }), linha({ pedido: '883', quantidade: 10 })] }));
  await s.mudarSituacao('adm', { codigo });
  const olhar = () => [e.cargas[codigo].status, e.cargas[codigo].dataFechamento, e.pedidos[882].itens[0].entregue, e.pedidos[882].itens[0].fases[0].entregue, e.pedidos[883].itens[0].entregue, ...e.indices.pedidos.map((p) => p.pendente)];
  assert.deepEqual(olhar(), ['finalizada', HOJE, 4, 4, 10, 6, 0]);
  assert.equal(e.indices.pedidos[0].nomeCliente, 'Cliente Sete');
  await recusa(s.mudarSituacao('adm', { codigo }), /já está finalizada/);
  await recusa(s.gravar('adm', nova({ codigo })), /reabra antes de alterar/);
  await recusa(s.excluir('adm', { codigo }), /reabra antes de excluir/);
  await recusa(s.registrarChegada('adm', { codigo, dataSaida: '2026-12-22', dataChegada: '2026-12-21' }), /antes da saída/);
  await recusa(s.registrarChegada('adm', { codigo, dataChegada: '2026-12-24' }), /depois de hoje/);
  await s.registrarChegada('adm', { codigo, dataSaida: '2026-12-22', dataChegada: HOJE, horaChegada: '10:30' });
  assert.deepEqual([e.cargas[codigo].dataSaida, e.cargas[codigo].dataChegada, e.cargas[codigo].horaChegada], ['2026-12-22', HOJE, '10:30']);
  await s.mudarSituacao('adm', { codigo, reabrir: true });
  assert.deepEqual(olhar(), ['aberta', undefined, 0, 0, 0, 10, 10]);
  assert.ok(!('dataChegada' in e.cargas[codigo]) && !('horaChegada' in e.cargas[codigo]));
  await recusa(s.registrarChegada('adm', { codigo, dataChegada: HOJE }), /só vale para a expedição finalizada/);
  await s.excluir('adm', { codigo });
  assert.ok(!e.cargas[codigo] && !e.indices.expedicoes.length);
  const comNota = (situacao) => montar({ pedidos: [pedido('882', { itens: [item({ entregue: 4 })] })], cargas: [carga('50', { status: 'finalizada', itens: [linha({ produto: '10', nota: '900' })] })], notas: { 900: { numero: '15', situacao } } });
  await recusa(comNota('normal').s.mudarSituacao('adm', { codigo: '50', reabrir: true }), /nota 15/);
  await comNota('cancelada').s.mudarSituacao('adm', { codigo: '50', reabrir: true });
});

test('finish checks again what changed after the load was made; the delivered never goes below zero', async () => {
  const menor = montar({ pedidos: [pedido('882', { itens: [item({ quantidade: 3 })] })], cargas: [carga('50')] });
  await recusa(menor.s.mudarSituacao('adm', { codigo: '50' }), /passa do que falta entregar \(3\)/);
  assert.equal(menor.e.cargas[50].status, 'aberta');
  assert.match(comEntrega(pedido('882', { itens: [item({ entregue: 3 })] }), [linha()], -1), /menor que o da carga/);
});

test('change of an open load of Elevor keeps what the screen does not show', async () => {
  const { e, s } = montar({ cargas: [carga('1471', { veiculo: '3', importadoEm: 'x', itens: [linha({ produto: '10', quantidadeSeparada: 4 })] })] });
  await s.gravar('adm', nova({ codigo: '1471', itens: [linha({ quantidade: 5 })] }));
  assert.deepEqual([e.cargas[1471].veiculo, e.cargas[1471].importadoEm, e.cargas[1471].itens], ['3', 'x', [linha({ produto: '10', quantidadeSeparada: 4, quantidade: 5 })]]);
  await recusa(s.gravar('adm', nova({ codigo: '9999' })), /Não existe a expedição 9999/);
});

test('the line with an invoice stays as it is until the invoice is cancelled', async () => {
  const { s } = montar({ pedidos: [pedido('882', { itens: [item(), item({ item: 2 })] })], cargas: [carga('50', { itens: [linha({ produto: '10', nota: '900' }), linha({ item: 2, produto: '10' })] })] });
  await recusa(s.gravar('adm', nova({ codigo: '50', itens: [linha({ item: 2 })] })), /item 1 do pedido 882 já está na nota 900/);
  await recusa(s.gravar('adm', nova({ codigo: '50', itens: [linha({ quantidade: 5 }), linha({ item: 2 })] })), /já está na nota 900/);
  await s.gravar('adm', nova({ codigo: '50', itens: [linha(), linha({ item: 2, quantidade: 7 })] }));
  await recusa(s.excluir('adm', { codigo: '50' }), /já tem a nota 900/);
});
