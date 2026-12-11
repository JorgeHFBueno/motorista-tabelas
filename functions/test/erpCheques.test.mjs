import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirCheque, createErpChequesService, documentoValido } from '../lib/erpCheques.js';

const funcionarios = { adm: { ativo: true, perfis: { adm2: true } }, erp: { ativo: true, perfis: {}, areas: { erp: 'editar' } } };
const m = (itens) => new Map(itens.map((i) => [i.codigo, i]));
const catalogos = { empresas: m([{ codigo: '1', descricao: 'LEDUR' }]), contas: m([{ codigo: '5', descricao: 'SICREDI' }, { codigo: '2', descricao: 'CHEQUES' }]) };
const HOJE = '2026-12-11';
const base = { tipo: 'R', empresa: '1', pessoa: '7', numero: '000851', banco: 'Banco A ag 0101', titular: 'Maria Exemplo', documentoTitular: '123.456.789-09',
  valor: '4.800,00', data: '2026-12-01', vencimento: '2026-12-10', observacao: 'entrada' };

function montar() {
  const e = { cheques: {}, movimentos: {}, saldos: {}, contadores: {}, historico: [] };
  const service = createErpChequesService({
    async getEmployee(uid) { return funcionarios[uid]; },
    async catalogos() { return catalogos; },
    async nomePessoa(c) { return c === '7' ? 'CONSTRUTORA TESTE' : null; },
    async transacao(fn) {
      const pend = [];
      let gravou = false;
      const ler = (f) => { if (gravou) throw new Error('leitura depois de gravar'); return structuredClone(f() ?? null); };
      const grava = (f) => { gravou = true; pend.push(f); };
      const r = await fn({
        async lerCheque(c) { return ler(() => e.cheques[c]); },
        async lerMovimento(c) { return ler(() => e.movimentos[c]); },
        async lerContador(n) { return ler(() => e.contadores[n]); },
        async lerSaldos(c) { return ler(() => e.saldos[c] ?? {}); },
        gravarCheque(c) { grava(() => { e.cheques[c.codigo] = c; }); },
        apagarCheque(c) { grava(() => { delete e.cheques[c]; }); },
        gravarMovimento(x) { grava(() => { e.movimentos[x.codigo] = x; }); },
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

test('documentoValido: CPF and CNPJ check digits', () => {
  assert.equal(documentoValido('123.456.789-09'), '12345678909');
  assert.equal(documentoValido('12.345.678/0001-95'), '12345678000195');
  assert.equal(documentoValido(''), '');
  assert.equal(documentoValido('123.456.789-00'), null);
  assert.equal(documentoValido('111.111.111-11'), null);
});

test('conferirCheque: company, person, number, holder document, value and dates', () => {
  const ok = conferirCheque(base, catalogos.empresas, HOJE);
  assert.equal(ok.valor, 4800); assert.equal(ok.documentoTitular, '12345678909'); assert.equal(ok.titular, 'MARIA EXEMPLO');
  assert.match(conferirCheque({ ...base, tipo: 'X' }, catalogos.empresas, HOJE), /Tipo/);
  assert.match(conferirCheque({ ...base, empresa: '9' }, catalogos.empresas, HOJE), /empresa/);
  assert.match(conferirCheque({ ...base, numero: '' }, catalogos.empresas, HOJE), /número/);
  assert.match(conferirCheque({ ...base, documentoTitular: '123' }, catalogos.empresas, HOJE), /CPF\/CNPJ/);
  assert.match(conferirCheque({ ...base, valor: 0 }, catalogos.empresas, HOJE), /valor/);
  assert.match(conferirCheque({ ...base, data: '2026-12-12' }, catalogos.empresas, HOJE), /lançamento/);
  assert.match(conferirCheque({ ...base, vencimento: '' }, catalogos.empresas, HOJE), /vencimento/);
});

test('erpChequeGravar: only adm2; a new cheque starts Aberto; the history does not keep the holder document', async () => {
  const { e, service } = montar();
  await assert.rejects(service.gravar('erp', { cheque: base }), (x) => x.code === 'permission-denied');
  await assert.rejects(service.gravar('adm', { cheque: { ...base, pessoa: '8' } }), /Não existe a pessoa/);
  assert.deepEqual(await service.gravar('adm', { cheque: base }), { codigo: '1000000' });
  const c = e.cheques[1000000];
  assert.equal(c.status, 'aberto'); assert.equal(c.nomePessoa, 'CONSTRUTORA TESTE'); assert.equal(c.liquidado, false);
  await service.gravar('adm', { codigo: '1000000', cheque: { ...base, documentoTitular: '12.345.678/0001-95', valor: 4900 } });
  assert.equal(e.cheques[1000000].valor, 4900);
  assert.ok(!JSON.stringify(e.historico).includes('12345678'), 'no holder document in the history');
});

test('erpChequeStatus: compensate (in, liquidated), return (reversal in the same account), present again and compensate; locks edit and delete', async () => {
  const { e, service } = montar();
  await service.gravar('adm', { cheque: base });
  await assert.rejects(service.status('adm', { codigo: '1000000', status: 'compensado', data: '2026-12-10' }), /conta/);
  await assert.rejects(service.status('adm', { codigo: '1000000', status: 'aberto' }), /não se passa/);
  await assert.rejects(service.status('adm', { codigo: '1000000', status: 'compensado', conta: '5', data: '2026-11-30' }), /antes do lançamento/);
  const r1 = await service.status('adm', { codigo: '1000000', status: 'compensado', conta: '5', data: '2026-12-10' });
  assert.equal(r1.movimento, '1000000');
  assert.equal(e.movimentos[1000000].natureza, 'E'); assert.equal(e.movimentos[1000000].valor, 4800);
  assert.deepEqual(e.movimentos[1000000].origem, { tipo: 'cheque', codigo: '1000000' });
  assert.equal(e.cheques[1000000].liquidado, true); assert.equal(e.cheques[1000000].conta, '5');
  assert.equal(e.saldos[5]['2026-12'].saldo, 4800);
  await assert.rejects(service.gravar('adm', { codigo: '1000000', cheque: base }), /não muda de dados/);
  await assert.rejects(service.excluir('adm', { codigo: '1000000' }), /não se exclui/);
  const r2 = await service.status('adm', { codigo: '1000000', status: 'devolvido', data: '2026-12-11', observacao: 'motivo 11' });
  assert.equal(e.movimentos[r2.movimento].natureza, 'S'); assert.equal(e.movimentos[r2.movimento].conta, '5');
  assert.match(e.movimentos[r2.movimento].historico, /^DEVOLUÇÃO DO CHEQUE 000851/);
  assert.equal(e.saldos[5]['2026-12'].saldo, 0);
  assert.equal(e.cheques[1000000].liquidado, false); assert.equal(e.cheques[1000000].conta, '');
  await service.status('adm', { codigo: '1000000', status: 'aberto', data: '2026-12-11' });
  assert.equal(Object.keys(e.movimentos).length, 2, 'presenting again moves no money');
  assert.deepEqual(e.cheques[1000000].movimentacoes.map((x) => x.status), ['compensado', 'devolvido', 'aberto']);
});

test('erpChequeStatus: an issued cheque compensated goes out; returned while open moves nothing; delete when it never moved', async () => {
  const { e, service } = montar();
  await service.gravar('adm', { cheque: { ...base, tipo: 'E' } });
  await service.status('adm', { codigo: '1000000', status: 'compensado', conta: '5', data: '2026-12-10' });
  assert.equal(e.movimentos[1000000].natureza, 'S');
  await service.gravar('adm', { cheque: { ...base, numero: '000852' } });
  await service.status('adm', { codigo: '1000001', status: 'devolvido', data: '2026-12-10' });
  assert.equal(Object.keys(e.movimentos).length, 1);
  assert.deepEqual(await service.excluir('adm', { codigo: '1000001' }), { codigo: '1000001' });
  assert.equal(e.cheques[1000001], undefined);
});
