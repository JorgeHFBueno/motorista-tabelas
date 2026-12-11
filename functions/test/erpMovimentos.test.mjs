import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirMovimento, createErpMovimentosService } from '../lib/erpMovimentos.js';

const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const m = (itens) => new Map(itens.map((i) => [i.codigo, i]));
const catalogos = {
  contas: m([{ codigo: '5', descricao: 'SICREDI', empresa: '1' }, { codigo: '1', descricao: 'CAIXA', empresa: '1' }, { codigo: '14', descricao: 'MERCADO PAGO', empresa: '' }]),
  planos: m([{ codigo: '300', descricao: 'TARIFAS BANCÁRIAS', analitica: '1' }, { codigo: '30', descricao: 'DESPESAS FINANCEIRAS', analitica: '' }]),
  centros: m([{ codigo: '2', descricao: 'FINANCEIRO', subcentros: '62' }]),
  subcentros: m([{ codigo: '62', descricao: 'CO' }, { codigo: '9', descricao: 'X' }]),
};
const HOJE = '2026-12-11';
const tarifa = { tipo: 'lancamento', conta: '5', data: '2026-12-11', natureza: 'S', valor: '12,90', historico: 'TARIFA PIX', documento: '', plano: '300', centro: '2', subcentro: '62' };
const transf = { tipo: 'transferencia', origem: '5', destino: '1', data: '2026-11-30', valor: 1000, historico: 'TRANSFERÊNCIA ENTRE CONTAS', documento: 'TED 1' };

function montar({ movimentos = {}, saldos = {}, proximo = null } = {}) {
  const e = { movimentos: structuredClone(movimentos), saldos: structuredClone(saldos), proximo, historico: [] };
  const service = createErpMovimentosService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async transacao(fn) {
      const pend = [];
      let gravou = false;
      const ler = (f) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(f() ?? null); };
      const grava = (f) => { gravou = true; pend.push(f); };
      const r = await fn({
        async lerMovimento(c) { return ler(() => e.movimentos[c]); },
        async lerContador() { return ler(() => e.proximo); },
        async lerSaldos(conta) { return ler(() => e.saldos[conta] ?? {}); },
        gravarMovimento(x) { grava(() => { e.movimentos[x.codigo] = x; }); },
        apagarMovimento(c) { grava(() => { delete e.movimentos[c]; }); },
        gravarContador(n) { grava(() => { e.proximo = n; }); },
        gravarSaldos(conta, meses) { grava(() => { e.saldos[conta] = meses; }); },
        gravarHistorico(h) { grava(() => e.historico.push(h)); },
      });
      for (const f of pend) f();
      return r;
    },
  }, () => HOJE);
  return { e, service };
}

test('conferirMovimento: account, date, value, history, analytic plan, sub-centre of the centre; opening balance without plan; transfer', () => {
  const ok = conferirMovimento(tarifa, catalogos, HOJE);
  assert.equal(ok.valor, 12.9);
  assert.match(conferirMovimento({ ...tarifa, conta: '9' }, catalogos, HOJE), /conta/);
  assert.match(conferirMovimento({ ...tarifa, data: '2026-12-12' }, catalogos, HOJE), /depois de hoje/);
  assert.match(conferirMovimento({ ...tarifa, valor: 0 }, catalogos, HOJE), /valor/);
  assert.match(conferirMovimento({ ...tarifa, historico: ' ' }, catalogos, HOJE), /histórico/);
  assert.match(conferirMovimento({ ...tarifa, natureza: 'X' }, catalogos, HOJE), /crédito/);
  assert.match(conferirMovimento({ ...tarifa, plano: '' }, catalogos, HOJE), /plano/);
  assert.match(conferirMovimento({ ...tarifa, plano: '30' }, catalogos, HOJE), /analítica/);
  assert.match(conferirMovimento({ ...tarifa, subcentro: '9' }, catalogos, HOJE), /não é do centro/);
  assert.match(conferirMovimento({ ...tarifa, centro: '', subcentro: '62' }, catalogos, HOJE), /centro de custo do subcentro/);
  assert.equal(conferirMovimento({ ...tarifa, natureza: 'E', plano: '', centro: '', subcentro: '', saldoInicial: true }, catalogos, HOJE).saldoInicial, true);
  assert.match(conferirMovimento({ ...tarifa, saldoInicial: true }, catalogos, HOJE), /saldo inicial não tem plano/);
  assert.equal(conferirMovimento(transf, catalogos, HOJE).tipo, 'transferencia');
  assert.match(conferirMovimento({ ...transf, destino: '5' }, catalogos, HOJE), /mesma conta/);
  assert.match(conferirMovimento({ ...transf, destino: '' }, catalogos, HOJE), /duas contas/);
});

test('erpMovimentoGravar: only an active adm2', async () => {
  const { service } = montar();
  await assert.rejects(service.gravar(undefined, tarifa), (x) => x.code === 'unauthenticated');
  await assert.rejects(service.gravar('erp', tarifa), (x) => x.code === 'permission-denied');
});

test('erpMovimentoGravar: a manual entry with its plan, the account company and the month balance', async () => {
  const { e, service } = montar({ saldos: { 5: { '2026-11': { entradas: 100, saidas: 0, saldo: 100 } } } });
  assert.deepEqual(await service.gravar('adm', tarifa), { codigos: ['1000000'] });
  const x = e.movimentos[1000000];
  assert.equal(x.natureza, 'S'); assert.equal(x.valor, 12.9); assert.equal(x.empresa, '1');
  assert.deepEqual(x.origem, { tipo: 'lancamento', codigo: '1000000' });
  assert.deepEqual(x.rateio, [{ plano: '300', centro: '2', subcentro: '62', valor: 12.9 }]);
  assert.deepEqual(e.saldos[5]['2026-12'], { entradas: 0, saidas: 12.9, saldo: 87.1 });
  assert.equal(e.proximo, 1000001);
});

test('erpMovimentoGravar: a transfer is two linked movements, out of one account and into the other, with both balances', async () => {
  const { e, service } = montar({ proximo: 1000005, movimentos: { 1000005: { codigo: '1000005' } } });
  assert.deepEqual(await service.gravar('adm', transf), { codigos: ['1000006', '1000007'] });
  const [sai, entra] = [e.movimentos[1000006], e.movimentos[1000007]];
  assert.equal(sai.conta, '5'); assert.equal(sai.natureza, 'S'); assert.deepEqual(sai.contrapartida, { conta: '1', movimento: '1000007' });
  assert.equal(entra.conta, '1'); assert.equal(entra.natureza, 'E'); assert.deepEqual(entra.contrapartida, { conta: '5', movimento: '1000006' });
  assert.deepEqual(sai.origem, entra.origem);
  assert.equal(e.saldos[5]['2026-11'].saldo, -1000); assert.equal(e.saldos[1]['2026-11'].saldo, 1000);
  assert.equal(e.proximo, 1000008);
});

test('erpMovimentoExcluir: removes the entry or both sides of a transfer and undoes the balances; refuses receipts and reconciled', async () => {
  const { e, service } = montar();
  const { codigos: [lanc] } = await service.gravar('adm', tarifa);
  const { codigos: [sai, entra] } = await service.gravar('adm', transf);
  assert.deepEqual(await service.excluir('adm', { codigo: entra }), { codigos: [entra, sai] });
  assert.equal(e.movimentos[sai], undefined); assert.equal(e.movimentos[entra], undefined);
  assert.equal(e.saldos[5]['2026-11'].saldo, 0); assert.equal(e.saldos[1]['2026-11'].saldo, 0);
  assert.equal(e.saldos[5]['2026-12'].saldo, -12.9, 'the later month follows');
  e.movimentos[lanc].conciliacao = { codigo: '1' };
  await assert.rejects(service.excluir('adm', { codigo: lanc }), /conciliado/);
  e.movimentos[900] = { codigo: '900', conta: '5', data: '2026-12-01', natureza: 'S', valor: 1, origem: { tipo: 'recibo', codigo: '1000000' } };
  await assert.rejects(service.excluir('adm', { codigo: '900' }), /Exclusão de Baixas/);
  await assert.rejects(service.excluir('adm', { codigo: '42' }), (x) => x.code === 'not-found');
  assert.deepEqual(e.historico.filter((h) => h.acao === 'exclusao').map((h) => h.codigo), [entra, sai]);
});
