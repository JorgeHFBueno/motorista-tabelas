import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formInicial, formNotaInicial, lancamentoDoDocumento, linhasLidas, pedidoDaNota, pedidoDoForm, podeDarEntrada, podeLancar, problemaDaNota, problemaDoForm, roboDoDocumento, roboGrava, roboSumido, textoDoCaminho, textoSemNota,
  type EntradaDaNota, type Lancador, type SugestaoLancamento,
} from '../src/features/escritorio/ddaLancamento';
import type { LinhaDda } from '../src/features/escritorio/ddaDominio';

// Escritório › DDA › Lançar no ERP (2026-12-23; The Manuscript, escritorio-dda.md). Dados sintéticos.
const b: LinhaDda = {
  id: 'b1', empresa: 'Empresa A', fornecedor: { nome: 'Fornecedor A', documento: '12345678000199' }, sacador: null, valor: 100, vencimento: '2026-12-28', numero: ' *NF 77/1', erp: { situacao: 'sem_titulo', titulo: null },
};
const s = (extra: Partial<SugestaoLancamento> = {}): SugestaoLancamento => ({
  id: 'b1', caminho: 'titulo', nota: null, emissao: '2026-12-01', fornecedor: { codigo: '10', nome: 'FORNECEDOR A' }, modelo: { titulo: '9', conta: '3.2.1', historico: 'FRETE' }, ...extra,
});
const lancador: Lancador = {
  versao: 1, geradoEm: '', planos: [{ conta: '3.2.1', nome: 'FRETES' }], boletos: [s()],
  centros: [{ codigo: '5', nome: 'FÁBRICA', subcentros: [] }, { codigo: '4', nome: 'OBRAS', subcentros: [{ codigo: '207', nome: 'OBRA X' }] }],
};

test('dda launch: only a boleto without title, with a value, whose supplier is in the ERP and has no invoice', () => {
  assert.equal(podeLancar(b, s()), true);
  assert.equal(podeLancar(b, s({ caminho: 'nota' })), true);
  for (const x of [s({ caminho: 'nota_existe', nota: { numero: '1', onde: 'fiscal' } }), s({ caminho: 'sem_cadastro' }), undefined]) assert.equal(podeLancar(b, x), false);
  assert.equal(podeLancar({ ...b, valor: 0 }, s()), false);
  assert.equal(podeLancar({ ...b, erp: { situacao: 'certo', titulo: null } }, s()), false);
  assert.match(textoDoCaminho(s({ caminho: 'nota_existe', nota: { numero: '55', onde: 'fiscal' } })), /nota 55 no fiscal/);
});

test('dda launch: the form starts from the suggestion, never with a cost centre; then from what was asked', () => {
  const f = formInicial(b, s(), undefined, lancador);
  assert.deepEqual([f.numero, f.emissao, f.plano, f.centro, f.historico, f.semNota], ['NF77/1', '2026-12-01', '3.2.1', '', '', false]);
  assert.equal(formInicial(b, s({ modelo: { titulo: '9', conta: '9.9', historico: '' } }), undefined, lancador).plano, '', 'account out of the list');
  const l = lancamentoDoDocumento('b1', { status: 'simulado', versao: 2, pedidoPor: { nome: 'Ana' }, dados: { numero: '8', sequencia: 2, tipoDocumento: 'COM', emissao: '2026-12-02', plano: { conta: '3.2.1', nome: 'F' }, centro: { codigo: '4', nome: 'O' }, subcentro: { codigo: '207', nome: 'X' }, historico: 'H' } });
  assert.deepEqual([l.status, l.versao, l.pedidoPor, l.titulo], ['simulado', 2, 'Ana', null]);
  const g = formInicial(b, s(), l, lancador);
  assert.deepEqual([g.numero, g.sequencia, g.subcentro, g.semNota], ['8', '2', '207', false], 'the invoice check is asked again');
});

test('dda launch: first problem of the form; what goes to the Function', () => {
  const ok = { ...formInicial(b, s(), undefined, lancador), centro: '5', historico: 'FRETE NF 1', semNota: true };
  assert.equal(problemaDoForm(ok, b, lancador), '');
  for (const [x, m] of [[{ numero: '' }, /número/], [{ sequencia: '0' }, /parcela/], [{ emissao: '' }, /emissão/], [{ emissao: '2027-01-01' }, /vencimento/], [{ plano: '' }, /plano/], [{ centro: '' }, /centro/], [{ centro: '4' }, /obra/], [{ historico: ' ' }, /histórico/], [{ semNota: false }, /nota fiscal/]] as const) {
    assert.match(problemaDoForm({ ...ok, ...x }, b, lancador), m);
  }
  assert.deepEqual(pedidoDoForm(ok), { numero: 'NF77/1', sequencia: 1, tipoDocumento: 'DEP', emissao: '2026-12-01', plano: '3.2.1', centro: '5', subcentro: null, historico: 'FRETE NF 1', semNota: true });
});

test('dda launch: robot out of sight after 30 minutes; read-back rows in checking order', () => {
  assert.equal(roboSumido(null), true);
  assert.equal(roboSumido({ tipos: ['titulo'], vistoEm: new Date(0) }, 29 * 60_000), false);
  assert.equal(roboSumido({ tipos: ['titulo'], vistoEm: new Date(0) }, 31 * 60_000), true);
  assert.deepEqual(linhasLidas({ valor: '100,00', nome: 'F', nf: '', outro: 'x' }), [['Fornecedor', 'F'], ['Valor', '100,00']]);
});

test('dda launch: approving only what the robot records; a robot without types records the loose title only', () => {
  const grava = (d: Record<string, unknown>) => (['titulo', 'nota'] as const).map((t) => roboGrava(roboDoDocumento(d, null), t));
  assert.deepEqual(grava({ grava: true }), [true, false]);
  assert.deepEqual(grava({ grava: true, tipos: ['titulo'] }), [true, false]);
  assert.deepEqual(grava({ grava: true, tipos: ['titulo', 'nota'] }), [true, true]);
  assert.deepEqual(grava({ grava: false, tipos: ['titulo'] }), [false, false]);
  assert.equal(roboGrava(null, 'titulo'), false);
});

test('dda launch: the service invoice is told to the person and does not block the loose title', () => {
  const x = s({ notaServico: { numero: '31' } });
  assert.equal(podeLancar(b, x), true);
  assert.match(textoDoCaminho(x), /nota de serviço 31/);
  assert.match(textoSemNota(x), /nota de serviço 31.*NF-e/);
  assert.doesNotMatch(textoSemNota(s()), /serviço/);
});

const nota = (extra: Partial<EntradaDaNota> = {}): SugestaoLancamento => s({
  caminho: 'nota_existe', nota: { numero: '55', onde: 'fiscal' }, modelo: null,
  entrada: { id: 'n1', numero: '55', emissao: '2026-12-10', valor: 100, natureza: '2', impedimento: '', itens: [], parcelas: [{ vencimento: '2026-12-28', valor: 100 }], ...extra },
});
const comNaturezas: Lancador = { ...lancador, naturezas: [{ codigo: '2', nome: '02.COMPRA' }] };

test('dda launch: the invoice can be asked only when nothing blocks it, and the row says what does', () => {
  assert.equal(podeDarEntrada(b, nota()), true);
  assert.equal(podeLancar(b, nota()), false, 'never as a loose title');
  assert.equal(podeDarEntrada(b, nota({ impedimento: 'falta ligar 1 de 2 itens' })), false);
  for (const x of [s(), s({ caminho: 'nota_existe', nota: { numero: '55', onde: 'erp' } }), undefined]) assert.equal(podeDarEntrada(b, x), false);
  assert.match(textoDoCaminho(nota({ impedimento: 'falta ligar 1 de 2 itens' })), /Nota 55.*falta ligar/);
  assert.match(textoDoCaminho(nota()), /pronta para dar entrada/);
});

test('dda launch: invoice form starts with the usual nature only; first problem; what goes to the Function', () => {
  const f = formNotaInicial(nota(), undefined, comNaturezas);
  assert.deepEqual(f, { natureza: '2', centro: '', subcentro: '', dataEntrada: '', cargaChegou: false });
  assert.equal(formNotaInicial(nota({ natureza: '99' }), undefined, comNaturezas).natureza, '', 'nature out of the list');
  const ok = { ...f, centro: '5', dataEntrada: '2026-12-20', cargaChegou: true };
  const problema = (x: Partial<typeof ok>) => problemaDaNota({ ...ok, ...x }, nota(), comNaturezas, '2026-12-23');
  assert.equal(problema({}), '');
  for (const [x, m] of [[{ natureza: '' }, /natureza/], [{ centro: '' }, /centro/], [{ centro: '4' }, /obra/], [{ dataEntrada: '' }, /chegou/], [{ dataEntrada: '2026-12-24' }, /depois de hoje/], [{ dataEntrada: '2026-12-09' }, /emissão/], [{ cargaChegou: false }, /chegou/]] as const) assert.match(problema(x), m);
  assert.deepEqual(pedidoDaNota(ok, nota()), { nota: 'n1', natureza: '2', centro: '5', subcentro: null, dataEntrada: '2026-12-20', cargaChegou: true });
  const l = lancamentoDoDocumento('b1', { tipo: 'nota', status: 'simulado', versao: 1, dados: { nota: { id: 'n1', numero: '55' }, parcelas: [], natureza: { codigo: '2', nome: 'C' }, centro: { codigo: '4', nome: 'O' }, subcentro: { codigo: '207', nome: 'X' }, dataEntrada: '2026-12-20' } });
  assert.deepEqual(formNotaInicial(nota(), l, comNaturezas), { natureza: '2', centro: '4', subcentro: '207', dataEntrada: '2026-12-20', cargaChegou: false });
  assert.equal(formInicial(b, s(), l, lancador).numero, 'NF77/1', 'an invoice request never fills the loose title form');
});
