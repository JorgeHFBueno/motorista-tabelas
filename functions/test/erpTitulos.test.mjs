import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirTitulo, createErpTitulosService, diasDaCondicao, NUMERACAO_INICIAL, parcelasDaCondicao, repartir, situacaoFinanceira } from '../lib/erpTitulos.js';

const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const m = (itens) => new Map(itens.map((i) => [i.codigo, i]));
const catalogos = {
  empresas: m([{ codigo: '1', descricao: 'LEDUR' }]),
  tiposDocumento: m([{ codigo: '1', tipo: 'P', descricao: 'DUPLICATA PAGAR' }, { codigo: '2', tipo: 'R', descricao: 'DUPLICATA RECEBER' }]),
  situacoes: m([{ codigo: '1', descricao: 'NORMAL' }]),
  contas: m([{ codigo: '5', descricao: 'SICREDI' }]),
  meios: m([{ codigo: '1', descricao: 'BOLETO' }]),
  condicoes: m([{ codigo: '3', descricao: '30/60/90', parcelas: '3', intervalo: '30' }, { codigo: '4', descricao: '7/15', parcelas: '2', intervalo: '7/15' }]),
  planos: m([{ codigo: '94', descricao: 'FORNECEDORES', analitica: '1' }, { codigo: '9', descricao: 'PASSIVO', analitica: '' }]),
  centros: m([{ codigo: '4', descricao: 'OBRAS', subcentros: '109,111' }, { codigo: '5', descricao: 'FÁBRICA', subcentros: '' }]),
  subcentros: m([{ codigo: '109', descricao: 'FONTOURA XAVIER' }, { codigo: '111', descricao: 'SÃO VENDELINO' }]),
};
const base = {
  tipo: 'P', empresa: '1', pessoa: '508', numero: 'nf 4525', tipoDocumento: '1', situacao: '1', emissao: '2026-12-10', vencimento: '2027-01-10',
  valor: 1000, historico: 'Compra de aço', rateio: [{ plano: '94', centro: '4', subcentro: '109', valor: 1000 }],
};

function montar({ titulos = {}, proximo = null, abertos = { P: [], R: [] } } = {}) {
  const e = { titulos: structuredClone(titulos), proximo, abertos: structuredClone(abertos), historico: [] };
  const service = createErpTitulosService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async nomePessoa(c) { return c === '508' ? 'AÇOS TESTE LTDA' : null; },
    async transacao(fn) {
      const pend = [];
      let gravou = false;
      const ler = (f) => { if (gravou) throw new Error('leitura depois de gravar'); return f(); };
      const grava = (f) => { gravou = true; pend.push(f); };
      const r = await fn({
        async lerTitulo(c) { return ler(() => (e.titulos[c] ? structuredClone(e.titulos[c]) : null)); },
        async lerContador() { return ler(() => e.proximo); },
        async lerAbertos(tipo) { return ler(() => structuredClone(e.abertos[tipo])); },
        gravarTitulo(t) { grava(() => { e.titulos[t.codigo] = t; }); },
        apagarTitulo(c) { grava(() => { delete e.titulos[c]; }); },
        gravarContador(n) { grava(() => { e.proximo = n; }); },
        gravarAbertos(tipo, itens) { grava(() => { e.abertos[tipo] = itens; }); },
        gravarHistorico(h) { grava(() => e.historico.push(h)); },
      });
      for (const f of pend) f();
      return r;
    },
  }, () => '2026-12-10');
  return { e, service };
}

test('erpTituloGravar: only an active adm2', async () => {
  const { service } = montar();
  await assert.rejects(service.gravar(undefined, { titulo: base }), (x) => x.code === 'unauthenticated');
  await assert.rejects(service.gravar('erp', { titulo: base }), (x) => x.code === 'permission-denied');
});

test('erpTituloGravar: a new title gets a code from 1,000,000, the person name, the open-titles list and the history', async () => {
  const { e, service } = montar();
  assert.deepEqual(await service.gravar('adm', { titulo: base }), { codigos: [String(NUMERACAO_INICIAL)] });
  const t = e.titulos[NUMERACAO_INICIAL];
  assert.deepEqual([t.numero, t.nomePessoa, t.sequencia, t.parcelas, t.grupo, t.saldo, t.situacaoFinanceira, t.cancelamento], ['NF 4525', 'AÇOS TESTE LTDA', 1, 1, String(NUMERACAO_INICIAL), 1000, 'aberto', null]);
  assert.equal(e.proximo, NUMERACAO_INICIAL + 1);
  assert.deepEqual(e.abertos.P.map((i) => [i.codigo, i.saldo, i.planos, i.centros]), [[String(NUMERACAO_INICIAL), 1000, ['94'], ['4']]]);
  assert.equal(e.historico[0].acao, 'inclusao');
});

test('erpTituloGravar: payment terms make one installment per due date; values and the cost split repartitioned to the cent', async () => {
  const { e, service } = montar({ proximo: 1000005 });
  const r = await service.gravar('adm', { titulo: { ...base, vencimento: '', condicao: '3', valor: 1000, rateio: [{ plano: '94', centro: '4', subcentro: '109', valor: 700 }, { plano: '94', centro: '5', subcentro: '', valor: 300 }] } });
  assert.deepEqual(r.codigos, ['1000005', '1000006', '1000007']);
  const ps = r.codigos.map((c) => e.titulos[c]);
  assert.deepEqual(ps.map((p) => [p.sequencia, p.parcelas, p.vencimento, p.valor, p.grupo]), [
    [1, 3, '2027-01-09', 333.33, '1000005'], [2, 3, '2027-02-08', 333.33, '1000005'], [3, 3, '2027-03-10', 333.34, '1000005']]);
  for (const p of ps) assert.equal(Math.round(p.rateio.reduce((s, l) => s + l.valor, 0) * 100) / 100, p.valor);
  assert.equal(e.abertos.P.length, 3);
  assert.deepEqual(diasDaCondicao({ parcelas: '2', intervalo: '7/15' }), [7, 15]);
  assert.equal(diasDaCondicao({ parcelas: '3', intervalo: '7/15' }), null);
  assert.deepEqual(repartir(100, [1, 1, 1]), [33.33, 33.33, 33.34]);
  assert.equal(parcelasDaCondicao({ parcelas: 'x', intervalo: '30' }, 10, '2026-12-10', []), null);
});

test('erpTituloGravar: checks against the catalogs', () => {
  const ok = (t) => conferirTitulo({ ...base, ...t }, catalogos, true);
  assert.equal(typeof ok({}), 'object');
  assert.equal(ok({ tipoDocumento: '2' }), 'O tipo de documento DUPLICATA RECEBER é de títulos a receber.');
  assert.equal(ok({ rateio: [{ plano: '9', valor: 1000 }] }), 'o plano de contas precisa ser uma conta analítica.');
  assert.equal(ok({ rateio: [{ plano: '94', centro: '5', subcentro: '109', valor: 1000 }] }), 'o subcentro não é do centro FÁBRICA.');
  assert.equal(ok({ rateio: [{ plano: '94', valor: 900 }] }), 'Os centros de custo não somam o valor do documento.');
  assert.equal(ok({ vencimento: '2026-12-01' }), 'O vencimento não pode ser antes da emissão.');
  assert.equal(ok({ vencimento: '' }), 'Informe o vencimento (ou a condição de pagamento).');
  assert.equal(ok({ banco: '99' }), 'Banco desconhecido.');
  assert.equal(ok({ competencia: '2026-13' }), 'Competência: o mês (AAAA-MM).');
  assert.equal(ok({ valor: 0 }), 'Informe o valor do documento.');
  assert.equal(ok({ valor: '1.000,00', rateio: [{ plano: '94', valor: '1000' }] }).valor, 1000, 'comma decimal accepted');
});

test('erpTituloGravar: editing keeps the code and installment; a paid title keeps company, person and value; cancel and delete', async () => {
  const { e, service } = montar();
  const [cod] = (await service.gravar('adm', { titulo: base })).codigos;
  await service.gravar('adm', { codigo: cod, titulo: { ...base, historico: 'Aço CA-50', vencimento: '2027-01-15' } });
  assert.deepEqual([e.titulos[cod].historico, e.titulos[cod].vencimento, e.abertos.P[0].vencimento], ['Aço CA-50', '2027-01-15', '2027-01-15']);
  assert.deepEqual(e.historico[1].mudancas.historico, { antes: 'Compra de aço', depois: 'Aço CA-50' });
  await assert.rejects(service.gravar('adm', { codigo: cod, titulo: { ...base, tipo: 'R', tipoDocumento: '2' } }), (x) => /tipo do título não muda/.test(x.message));
  e.titulos[cod].baixas = [{ recibo: '1', data: '2026-12-20', conta: '5', valor: 400, juros: 0, multa: 0, desconto: 0 }];
  await assert.rejects(service.gravar('adm', { codigo: cod, titulo: { ...base, valor: 900, rateio: [{ plano: '94', valor: 900 }] } }), (x) => x.code === 'failed-precondition');
  await service.gravar('adm', { codigo: cod, titulo: base });
  assert.deepEqual([e.titulos[cod].saldo, e.titulos[cod].situacaoFinanceira], [600, 'parcial']);
  await assert.rejects(service.cancelar('adm', { codigo: cod, motivo: 'x' }), (x) => /exclua a baixa/.test(x.message));
  e.titulos[cod].baixas = [];
  await assert.rejects(service.cancelar('adm', { codigo: cod, motivo: ' ' }), (x) => /motivo/.test(x.message));
  await service.cancelar('adm', { codigo: cod, motivo: 'Lançado em duplicidade' });
  assert.deepEqual([e.titulos[cod].situacaoFinanceira, e.titulos[cod].saldo, e.titulos[cod].cancelamento.motivo, e.abertos.P.length], ['cancelado', 0, 'Lançado em duplicidade', 0]);
  await assert.rejects(service.gravar('adm', { codigo: cod, titulo: base }), (x) => /cancelado/.test(x.message));
  await service.excluir('adm', { codigo: cod });
  assert.equal(e.titulos[cod], undefined);
  assert.equal(e.historico.at(-1).acao, 'exclusao');
  assert.equal(situacaoFinanceira({ valor: 10, saldo: 0, cancelamento: null }), 'baixado');
});

test('erpTituloExcluir: a title that came from Elevor is cancelled, not deleted', async () => {
  const t = { ...base, codigo: '11503', nomePessoa: 'X', sequencia: 1, parcelas: 1, grupo: '11503', baixas: [], saldo: 1000, situacaoFinanceira: 'aberto', cancelamento: null, importadoEm: 'x' };
  const { service } = montar({ titulos: { 11503: t } });
  await assert.rejects(service.excluir('adm', { codigo: '11503' }), (x) => /cancele/.test(x.message));
});
