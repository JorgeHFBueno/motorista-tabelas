// Títulos do ERP com dados reais (Módulo 2 — Financeiro, parte 1, 2026-12-10): as regras puras da consulta e da ficha de /erp/titulos
// (npm run test:erp-financeiro-titulos). A Function tem os testes dela (functions/test/erpTitulos.test.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buscaGeral, FILTRO_TITULOS, filtrarTitulos, FORM_VAZIO, formDoTitulo, lerValor, parcelasPrevistas, tituloDaFicha, valorCampo, vencido, type LinhaTitulo, type TituloErp,
} from '../src/features/erp/financeiro/titulosRegras';

const linha = (x: Partial<LinhaTitulo>): LinhaTitulo => ({
  codigo: '1000000', tipo: 'P', empresa: '1', pessoa: '508', nomePessoa: 'AÇOS TESTE', numero: 'NF 4525', sequencia: 1, parcelas: 1, tipoDocumento: '1', situacao: '1',
  emissao: '2026-12-01', vencimento: '2026-12-20', programacao: '', valor: 1000, saldo: 1000, banco: '5', planos: ['94'], centros: ['4'], historico: 'Compra de aço',
  situacaoFinanceira: 'aberto', ...x,
});

test('Títulos: the query filters open titles in the browser, by due date', () => {
  const ls = [linha({}), linha({ codigo: '1000001', vencimento: '2026-12-10', valor: 50, saldo: 50 }), linha({ codigo: '1000002', tipo: 'R' }),
    linha({ codigo: '1000003', situacaoFinanceira: 'baixado', saldo: 0 })];
  assert.deepEqual(filtrarTitulos(ls, FILTRO_TITULOS).map((l) => l.codigo), ['1000001', '1000000']);
  assert.deepEqual(filtrarTitulos(ls, { ...FILTRO_TITULOS, tipo: '', abertos: '0' }).map((l) => l.codigo), ['1000001', '1000000', '1000002', '1000003']);
  assert.deepEqual(filtrarTitulos(ls, { ...FILTRO_TITULOS, qualquer: 'aco' }).length, 2, 'without accents, in the person name too');
  assert.deepEqual(filtrarTitulos(ls, { ...FILTRO_TITULOS, valorAte: '100,00' }).map((l) => l.codigo), ['1000001']);
  assert.deepEqual(filtrarTitulos(ls, { ...FILTRO_TITULOS, centro: '5' }), []);
  assert.equal(vencido(linha({ vencimento: '2026-12-01' }), '2026-12-10'), true);
  assert.equal(vencido(linha({ vencimento: '2026-12-01', situacaoFinanceira: 'baixado' }), '2026-12-10'), false);
});

test('Títulos: "Geral" asks the database by period or by person', () => {
  assert.equal(typeof buscaGeral(FILTRO_TITULOS), 'string');
  assert.deepEqual(buscaGeral({ ...FILTRO_TITULOS, de: '2026-12-01' }), { campo: 'vencimento', de: '2026-12-01', ate: '2100-12-31', pessoa: '' });
  assert.deepEqual(buscaGeral({ ...FILTRO_TITULOS, ate: '2026-12-31', periodo: 'emissao' }), { campo: 'emissao', de: '2000-01-01', ate: '2026-12-31', pessoa: '' });
  assert.deepEqual(buscaGeral({ ...FILTRO_TITULOS, pessoa: '508' }), { campo: 'pessoa', de: '', ate: '', pessoa: '508' });
  assert.equal(buscaGeral({ ...FILTRO_TITULOS, de: '2026-12-31', ate: '2026-12-01' }), 'O período começa depois de terminar.');
});

test('Títulos: the form becomes the Function payload; installments preview like the Function', () => {
  const f = { ...FORM_VAZIO('2026-12-10'), empresa: '1', pessoa: '508', numero: ' nf 9 ', tipoDocumento: '1', situacao: '1', vencimento: '2027-01-10', valor: '1.000,00' };
  const t = tituloDaFicha(f, [{ plano: '94', centro: '4', subcentro: '109', valor: '600' }, { plano: '94', centro: '5', subcentro: '', valor: '400,00' }], true);
  assert.equal(typeof t, 'object');
  const o = t as Record<string, unknown>;
  assert.deepEqual([o.numero, o.valor, (o.rateio as Array<{ valor: number }>).map((l) => l.valor), o.referencia], ['nf 9', 1000, [600, 400], { tipo: '', numero: '' }]);
  assert.equal(tituloDaFicha(f, [{ plano: '94', centro: '', subcentro: '', valor: '900' }], true), 'Os centros de custo não somam o valor do documento.');
  assert.equal(tituloDaFicha({ ...f, vencimento: '' }, [{ plano: '94', centro: '', subcentro: '', valor: '1000' }], true), 'Informe o vencimento ou a condição de pagamento.');
  assert.equal(typeof tituloDaFicha({ ...f, vencimento: '', condicao: '3' }, [{ plano: '94', centro: '', subcentro: '', valor: '1000' }], true), 'object');
  assert.deepEqual(parcelasPrevistas({ parcelas: '3', intervalo: '30' }, 1000, '2026-12-10'), [
    { vencimento: '2027-01-09', valor: 333.33 }, { vencimento: '2027-02-08', valor: 333.33 }, { vencimento: '2027-03-10', valor: 333.34 }]);
  assert.deepEqual(parcelasPrevistas({ parcelas: '2', intervalo: '7/15' }, 100, '2026-12-10').map((p) => p.vencimento), ['2026-12-17', '2026-12-25']);
  assert.deepEqual([lerValor('1.234,56'), lerValor('1234.56'), valorCampo(1234.5)], [1234.56, 1234.56, '1.234,50']);
  const salvo = { codigo: '1000000', tipo: 'P', empresa: '1', pessoa: '508', nomePessoa: 'X', numero: 'NF 9', sequencia: 1, parcelas: 1, grupo: '1000000', tipoDocumento: '1',
    situacao: '1', emissao: '2026-12-10', vencimento: '2027-01-10', programacao: '', valor: 1000, historico: '', linhaDigitavel: '', banco: '', meio: '', condicao: '',
    descontoPontualidade: 0, multa: 0, juros: 0, competencia: '', referencia: { tipo: '', numero: '' }, rateio: [{ plano: '94', centro: '4', subcentro: '', valor: 1000 }],
    baixas: [], saldo: 1000, situacaoFinanceira: 'aberto', cancelamento: null } as TituloErp;
  const volta = formDoTitulo(salvo);
  assert.deepEqual([volta.f.valor, volta.rateio[0].valor, volta.f.referenciarTipo], ['1.000,00', '1.000,00', 'NF']);
});
