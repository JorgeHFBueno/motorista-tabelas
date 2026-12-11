import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirImportacao, createErpConciliacaoService, idsDoExtrato } from '../lib/erpConciliacao.js';

const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const m = (itens) => new Map(itens.map((i) => [i.codigo, i]));
const catalogos = {
  contas: m([{ codigo: '5', descricao: 'SICREDI', empresa: '1' }, { codigo: '1', descricao: 'CAIXA', empresa: '1' }]),
  planos: m([{ codigo: '300', descricao: 'TARIFAS', analitica: '1' }]), centros: m([{ codigo: '2', descricao: 'FINANCEIRO', subcentros: '' }]), subcentros: m([]),
};
const HOJE = '2026-12-11';
const mov = (codigo, natureza, valor, x = {}) => ({ codigo, conta: '5', data: '2026-12-05', natureza, valor, origem: { tipo: 'recibo', codigo: '1' }, conciliacao: null, ...x });

function montar({ extratos = {}, movimentos = {}, conciliacoes = {}, saldos = {} } = {}) {
  const e = { extratos: structuredClone(extratos), movimentos: structuredClone(movimentos), conciliacoes: structuredClone(conciliacoes), saldos: structuredClone(saldos), contadores: {}, historico: [] };
  const service = createErpConciliacaoService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async existentes(codigos) { return new Set(codigos.filter((c) => e.extratos[c])); },
    async gravarExtratos(linhas) { for (const l of linhas) { if (e.extratos[l.codigo]) throw new Error('create em cima'); e.extratos[l.codigo] = l; } },
    async transacao(fn) {
      const pend = [];
      let gravou = false;
      const ler = (f) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(f() ?? null); };
      const grava = (f) => { gravou = true; pend.push(f); };
      const r = await fn({
        async lerExtrato(c) { return ler(() => e.extratos[c]); },
        async lerMovimento(c) { return ler(() => e.movimentos[c]); },
        async lerConciliacao(c) { return ler(() => e.conciliacoes[c]); },
        async lerContador(n) { return ler(() => e.contadores[n]); },
        async lerSaldos(c) { return ler(() => e.saldos[c] ?? {}); },
        marcarExtrato(c, campos) { grava(() => { Object.assign(e.extratos[c], campos); }); },
        marcarMovimento(c, conc) { grava(() => { e.movimentos[c].conciliacao = conc; }); },
        gravarMovimento(x) { grava(() => { e.movimentos[x.codigo] = x; }); },
        gravarConciliacao(c) { grava(() => { e.conciliacoes[c.codigo] = c; }); },
        apagarConciliacao(c) { grava(() => { delete e.conciliacoes[c]; }); },
        gravarContador(n, v) { grava(() => { e.contadores[n] = v; }); },
        gravarSaldos(c, meses) { grava(() => { e.saldos[c] = meses; }); },
        gravarHistorico(h) { grava(() => e.historico.push(h)); },
      });
      for (const f of pend) f();
      return r;
    },
  }, () => HOJE);
  return { e, service };
}
const linhaOfx = (x = {}) => ({ data: '2026-12-05', valor: -250, fitid: '2026120500001', documento: '000123', historico: 'pagto boleto acos', ...x });

test('idsDoExtrato: the FITID with safe characters; without it, a digest with the repeat order', () => {
  const ids = idsDoExtrato('5', [linhaOfx({ fitid: 'A/B 1' }), linhaOfx({ fitid: '' }), linhaOfx({ fitid: '' }), linhaOfx({ fitid: '', valor: -1 })]);
  assert.equal(ids[0], '5_A_B_1');
  assert.match(ids[1], /^5_s[0-9a-f]{16}$/);
  assert.equal(ids[2], `${ids[1]}-2`);
  assert.notEqual(ids[3].slice(0, 19), ids[1].slice(0, 19));
});

test('conferirImportacao: account, lines, dates and values', () => {
  const ok = conferirImportacao({ conta: '5', linhas: [linhaOfx()] }, new Set(['5']), HOJE);
  assert.equal(ok.linhas[0].historico, 'PAGTO BOLETO ACOS');
  assert.match(conferirImportacao({ conta: '9', linhas: [linhaOfx()] }, new Set(['5']), HOJE), /conta/);
  assert.match(conferirImportacao({ conta: '5', linhas: [] }, new Set(['5']), HOJE), /transações/);
  assert.match(conferirImportacao({ conta: '5', linhas: [linhaOfx({ data: '2026-12-12' })] }, new Set(['5']), HOJE), /data/);
  assert.match(conferirImportacao({ conta: '5', linhas: [linhaOfx({ valor: 0 })] }, new Set(['5']), HOJE), /valor/);
});

test('erpExtratoImportar: only adm2; the same OFX twice does not duplicate nor touch the reconciled line', async () => {
  const { e, service } = montar();
  await assert.rejects(service.importar('erp', { conta: '5', linhas: [linhaOfx()] }), (x) => x.code === 'permission-denied');
  const linhas = [linhaOfx(), linhaOfx({ fitid: '2', valor: -12.9, historico: 'TAR PIX', data: '2026-12-11' })];
  assert.deepEqual(await service.importar('adm', { conta: '5', linhas }), { novas: 2, existentes: 0, de: '2026-12-05', ate: '2026-12-11' });
  e.extratos['5_2026120500001'].conciliacao = '1000000';
  assert.deepEqual(await service.importar('adm', { conta: '5', linhas: [...linhas, linhaOfx({ fitid: '3', valor: 5 })] }), { novas: 1, existentes: 2, de: '2026-12-05', ate: '2026-12-11' });
  assert.equal(e.extratos['5_2026120500001'].conciliacao, '1000000');
  assert.equal(e.extratos['5_3'].ignorado, false);
});

test('erpConciliar: N to N with equal sums, marks both sides; refuses different sums, other account and already reconciled', async () => {
  const { e, service } = montar({
    extratos: { a: { codigo: 'a', conta: '5', data: '2026-12-05', valor: -1500, conciliacao: null, ignorado: false }, b: { codigo: 'b', conta: '1', valor: -1, conciliacao: null, ignorado: false } },
    movimentos: { 1: mov('1', 'S', 1000), 2: mov('2', 'S', 500), 3: mov('3', 'E', 10) },
  });
  await assert.rejects(service.conciliar('adm', { extratos: ['a'], movimentos: ['1'] }), /somas/);
  await assert.rejects(service.conciliar('adm', { extratos: ['b'], movimentos: ['1'] }), /mesma conta/);
  await assert.rejects(service.conciliar('adm', { extratos: ['a'], movimentos: [] }), /Escolha/);
  assert.deepEqual(await service.conciliar('adm', { extratos: ['a'], movimentos: ['1', '2'] }), { codigo: '1000000' });
  assert.equal(e.extratos.a.conciliacao, '1000000');
  assert.equal(e.movimentos[1].conciliacao, '1000000'); assert.equal(e.movimentos[2].conciliacao, '1000000');
  assert.deepEqual(e.conciliacoes[1000000].movimentos, ['1', '2']);
  await assert.rejects(service.conciliar('adm', { extratos: ['a'], movimentos: ['3'] }), /já está conciliado/);
  assert.deepEqual(await service.desconciliar('adm', { codigo: '1000000' }), { codigo: '1000000' });
  assert.equal(e.extratos.a.conciliacao, null); assert.equal(e.movimentos[1].conciliacao, null);
  assert.equal(e.conciliacoes[1000000], undefined);
  await assert.rejects(service.desconciliar('adm', { codigo: '1000000' }), (x) => x.code === 'not-found');
});

test('erpConciliarLancando: creates the manual entry from the bank line (sign → nature), balances, and reconciles', async () => {
  const { e, service } = montar({ extratos: { t: { codigo: 't', conta: '5', data: '2026-12-11', valor: -12.9, documento: '', historico: 'TAR PIX', conciliacao: null, ignorado: false } } });
  await assert.rejects(service.conciliarLancando('adm', { extrato: 't', plano: '', historico: 'TARIFA' }), /plano/);
  const r = await service.conciliarLancando('adm', { extrato: 't', plano: '300', centro: '2', historico: 'TARIFA PIX' });
  assert.deepEqual(r, { codigo: '1000000', movimento: '1000000' });
  const x = e.movimentos[1000000];
  assert.equal(x.natureza, 'S'); assert.equal(x.valor, 12.9); assert.equal(x.conciliacao, '1000000'); assert.equal(x.empresa, '1');
  assert.equal(e.extratos.t.conciliacao, '1000000');
  assert.deepEqual(e.saldos[5]['2026-12'], { entradas: 0, saidas: 12.9, saldo: -12.9 });
  assert.equal(e.conciliacoes[1000000].tipo, 'lancamento');
});

test('erpExtratoIgnorar: marks and unmarks; an ignored line does not reconcile; a reconciled one is not ignored', async () => {
  const { e, service } = montar({
    extratos: { s: { codigo: 's', conta: '5', valor: 9999, conciliacao: null, ignorado: false }, c: { codigo: 'c', conta: '5', valor: 1, conciliacao: '7', ignorado: false } },
    movimentos: { 1: mov('1', 'E', 9999) },
  });
  assert.deepEqual(await service.ignorar('adm', { extrato: 's', ignorar: true }), { codigo: 's', ignorado: true });
  await assert.rejects(service.conciliar('adm', { extratos: ['s'], movimentos: ['1'] }), /ignorada/);
  await service.ignorar('adm', { extrato: 's', ignorar: false });
  assert.equal(e.extratos.s.ignorado, false);
  await assert.rejects(service.ignorar('adm', { extrato: 'c', ignorar: true }), /conciliada/);
});
