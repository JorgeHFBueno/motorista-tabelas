// Títulos do ERP com dados reais (Módulo 2 — Financeiro, 2026-12-10): as regras puras da consulta e da ficha de /erp/titulos (parte 1)
// da baixa, da exclusão de baixa (parte 2), da Consulta de Recibos, do Orçamento, das Projeções e dos relatórios (2026-12-15) e dos cheques e adiantamentos (parte 5) (npm run test:erp-financeiro-titulos). As Functions têm os testes delas
// (functions/test/erpTitulos.test.mjs e erpBaixas.test.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buscaGeral, FILTRO_TITULOS, filtrarTitulos, FORM_VAZIO, formDoTitulo, lerValor, parcelasPrevistas, tituloDaFicha, valorCampo, vencido, type LinhaTitulo, type TituloErp,
} from '../src/features/erp/financeiro/titulosRegras';
import {
  buscaDaExclusao, buscaDosRecibos, FILTRO_EXCLUSAO, filtrarRecibosErp, filtroRecibos, linhaDaBaixa, linhasDaExclusao, liquidoDaLinha, numeroDoRecibo, pedidoDaBaixa,
  pessoasDoRecibo, problemaDosTitulos, type ReciboConsulta, type ReciboErp,
} from '../src/features/erp/financeiro/baixasRegras';
import {
  chequeDaFicha, FILTRO_ADIANTAMENTOS, FILTRO_CHEQUES, filtrarAdiantamentos, filtrarCheques, formDoCheque, formVazio, movimentou, STATUS_CHEQUES, TROCAS, type ChequeErp,
} from '../src/features/erp/financeiro/chequesRegras';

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

const titulo = (x: Partial<TituloErp>): TituloErp => ({
  codigo: '1000000', tipo: 'P', empresa: '1', pessoa: '508', nomePessoa: 'AÇOS TESTE', numero: 'NF 4525', sequencia: 1, parcelas: 2, grupo: '1000000', tipoDocumento: '1',
  situacao: '1', emissao: '2026-12-01', vencimento: '2026-12-20', programacao: '', valor: 1000, historico: '', linhaDigitavel: '', banco: '5', meio: '', condicao: '',
  descontoPontualidade: 0, multa: 0, juros: 0, competencia: '', referencia: { tipo: '', numero: '' }, rateio: [], baixas: [], saldo: 1000,
  situacaoFinanceira: 'aberto', cancelamento: null, ...x,
});

test('Baixa: titles that can go together, the net value and the request to the Function', () => {
  assert.equal(problemaDosTitulos([titulo({}), titulo({ codigo: '1000001' })]), '');
  assert.match(problemaDosTitulos([titulo({}), titulo({ codigo: '2', tipo: 'R' })]), /só títulos a pagar/);
  assert.match(problemaDosTitulos([titulo({}), titulo({ codigo: '2', empresa: '2' })]), /uma empresa só/);
  assert.match(problemaDosTitulos([titulo({ saldo: 0, situacaoFinanceira: 'baixado' })]), /não está em aberto/);
  assert.match(problemaDosTitulos([]), /Nenhum título/);
  const l = { ...linhaDaBaixa(titulo({ saldo: 600 })), juros: '10,50', desconto: '0,50' };
  assert.equal(l.valor, '600,00', 'starts with the whole balance');
  assert.equal(liquidoDaLinha(l), 610);
  const cab = { conta: '5', data: '2026-12-10', meio: '', historico: ' PIX ' };
  assert.deepEqual(pedidoDaBaixa(cab, [l], '2026-12-10'), { conta: '5', data: '2026-12-10', meio: '', historico: 'PIX', itens: [{ titulo: '1000000', valor: 600, juros: 10.5, multa: 0, desconto: 0.5 }] });
  assert.match(pedidoDaBaixa({ ...cab, conta: '' }, [l], '2026-12-10') as string, /conta/);
  assert.match(pedidoDaBaixa({ ...cab, data: '2026-12-11' }, [l], '2026-12-10') as string, /depois de hoje/);
  assert.match(pedidoDaBaixa(cab, [{ ...l, valor: '600,01' }], '2026-12-10') as string, /passa do saldo/);
  assert.match(pedidoDaBaixa(cab, [{ ...l, valor: '' }], '2026-12-10') as string, /Informe o valor/);
  assert.match(pedidoDaBaixa(cab, [{ ...l, desconto: '700' }], '2026-12-10') as string, /desconto/);
});

test('Exclusão de Baixas: searches by receipt, date or person and lists one line per title, the others filter', () => {
  assert.deepEqual(buscaDaExclusao({ ...FILTRO_EXCLUSAO, pagamento: ' 1000000 ', data: '2026-12-10' }), { por: 'recibo', valor: '1000000' });
  assert.deepEqual(buscaDaExclusao({ ...FILTRO_EXCLUSAO, data: '2026-12-10', pessoa: '508' }), { por: 'data', valor: '2026-12-10' });
  assert.deepEqual(buscaDaExclusao({ ...FILTRO_EXCLUSAO, pessoa: '508' }), { por: 'pessoa', valor: '508' });
  assert.match(buscaDaExclusao(FILTRO_EXCLUSAO) as string, /Informe/);
  const item = (titulo: string, sequencia: number, pessoa = '508') => ({ titulo, numero: 'NF 4525', sequencia, parcelas: 2, pessoa, nomePessoa: 'X', vencimento: '2026-12-20',
    valor: 100, juros: 0, multa: 0, desconto: 0, liquido: 100 });
  const recibo = (codigo: string, data: string, baixas: ReturnType<typeof item>[], tipo: 'P' | 'R' = 'P'): ReciboErp => ({ codigo, tipo, empresa: '1', conta: '5', data, meio: '',
    historico: 'h', pessoas: [...new Set(baixas.map((b) => b.pessoa))], titulos: baixas.map((b) => b.titulo), baixas, valor: 0, juros: 0, multa: 0, desconto: 0, total: 0,
    movimento: '1', situacao: 'N' });
  const rs = [recibo('1000000', '2026-12-09', [item('1', 1), item('2', 2, '7')]), recibo('1000001', '2026-12-10', [item('3', 1)]), recibo('1000002', '2026-12-10', [item('4', 1)], 'R')];
  const todas = linhasDaExclusao(rs, FILTRO_EXCLUSAO);
  assert.deepEqual(todas.map((b) => `${b.recibo}:${b.titulo}:${b.outras}`), ['1000001:3:0', '1000000:1:1', '1000000:2:1']);
  assert.equal(linhasDaExclusao([{ ...rs[0], total: 553.5 }], FILTRO_EXCLUSAO)[0].totalRecibo, 553.5, 'the whole payment, not the line');
  assert.deepEqual(linhasDaExclusao(rs, { ...FILTRO_EXCLUSAO, pessoa: '7' }).map((b) => b.titulo), ['2']);
  assert.deepEqual(linhasDaExclusao(rs, { ...FILTRO_EXCLUSAO, sequencia: '2' }).map((b) => b.titulo), ['2']);
  assert.deepEqual(linhasDaExclusao(rs, { ...FILTRO_EXCLUSAO, tipo: 'R' }).map((b) => b.titulo), ['4']);
  assert.deepEqual(linhasDaExclusao(rs, { ...FILTRO_EXCLUSAO, numero: 'nf 99' }), []);
});

// Parte 5: cheques e adiantamentos (chequesRegras.ts).
const cheque = (codigo: string, x: Partial<ChequeErp> = {}): ChequeErp => ({
  codigo, tipo: 'R', empresa: '1', pessoa: '7', nomePessoa: 'CONSTRUTORA TESTE', numero: '000851', banco: 'BANCO A', titular: 'MARIA EXEMPLO', documentoTitular: '',
  valor: 100, data: '2026-12-01', vencimento: '2026-12-10', observacao: '', status: 'aberto', conta: '', liquidado: false, dataLiquidacao: '', movimentacoes: [], ...x,
});

test('Cheques: search by number, holder, bank or client; type, status and due date; newest due first', () => {
  const lista = [cheque('1'), cheque('2', { numero: '000112', titular: 'JOÃO MODELO', vencimento: '2026-12-20', status: 'compensado' }), cheque('3', { tipo: 'E', vencimento: '2026-11-01' })];
  assert.deepEqual(filtrarCheques(lista, FILTRO_CHEQUES).map((c) => c.codigo), ['2', '1', '3']);
  assert.deepEqual(filtrarCheques(lista, { ...FILTRO_CHEQUES, busca: 'joao' }).map((c) => c.codigo), ['2']);
  assert.deepEqual(filtrarCheques(lista, { ...FILTRO_CHEQUES, busca: 'construtora' }).length, 3);
  assert.deepEqual(filtrarCheques(lista, { ...FILTRO_CHEQUES, tipo: 'E' }).map((c) => c.codigo), ['3']);
  assert.deepEqual(filtrarCheques(lista, { ...FILTRO_CHEQUES, status: 'compensado' }).map((c) => c.codigo), ['2']);
  assert.deepEqual(filtrarCheques(lista, { ...FILTRO_CHEQUES, de: '2026-12-01', ate: '2026-12-15' }).map((c) => c.codigo), ['1']);
  assert.equal(STATUS_CHEQUES.filter((s) => s.padrao).length, 1);
  assert.deepEqual(TROCAS.compensado, ['devolvido']);
  assert.equal(movimentou(cheque('1', { movimentacoes: [{ data: '2026-12-10', status: 'compensado', conta: '5', movimento: '1000000', observacao: '' }] })), true);
});

test('Cheques: the form to the Function, digits of the holder document, and the first problem', () => {
  const f = { ...formVazio('2026-12-11'), empresa: '1', pessoa: '7', numero: ' 000851 ', valor: '4.800,00', vencimento: '2026-12-20', documentoTitular: '123.456.789-09' };
  const r = chequeDaFicha(f, '2026-12-11') as Record<string, unknown>;
  assert.equal(r.valor, 4800); assert.equal(r.numero, '000851'); assert.equal(r.documentoTitular, '12345678909');
  assert.match(chequeDaFicha({ ...f, pessoa: '' }, '2026-12-11') as string, /cliente/);
  assert.match(chequeDaFicha({ ...f, documentoTitular: '123' }, '2026-12-11') as string, /11 ou 14/);
  assert.match(chequeDaFicha({ ...f, vencimento: '' }, '2026-12-11') as string, /vencimento/);
  assert.equal(formDoCheque(cheque('1', { documentoTitular: '12345678000195', valor: 4800 })).documentoTitular, '12.345.678/0001-95');
});

test('Adiantamentos: advance titles by type, situation (open/cancelled), person and period; newest first', () => {
  const t = (codigo: string, x: Partial<TituloErp> = {}): TituloErp => ({ ...titulo({ codigo, situacao: '2', numero: `ADT-${codigo}` }), ...x });
  const lista = [t('1'), t('2', { tipo: 'R', emissao: '2026-12-05' }), t('3', { cancelamento: { motivo: 'erro', quando: '2026-12-02', uid: 'x' } })];
  assert.deepEqual(filtrarAdiantamentos(lista, FILTRO_ADIANTAMENTOS).map((x) => x.codigo), ['2', '1']);
  assert.deepEqual(filtrarAdiantamentos(lista, { ...FILTRO_ADIANTAMENTOS, situacao: 'cancelados' }).map((x) => x.codigo), ['3']);
  assert.deepEqual(filtrarAdiantamentos(lista, { ...FILTRO_ADIANTAMENTOS, tipo: 'P', situacao: 'ambos' }).map((x) => x.codigo), ['1', '3'].sort().reverse());
  assert.deepEqual(filtrarAdiantamentos(lista, { ...FILTRO_ADIANTAMENTOS, de: '2026-12-02' }).map((x) => x.codigo), ['2']);
  assert.deepEqual(filtrarAdiantamentos(lista, { ...FILTRO_ADIANTAMENTOS, numero: 'adt-1' }).map((x) => x.codigo), ['1']);
});

test('Consulta de Recibos: searches by number, then person, then period (open end allowed); the other fields filter', () => {
  const f = filtroRecibos('2026-12-15');
  assert.deepEqual([f.de, f.ate, f.situacao], ['2026-11-15', '2026-12-15', 'N']);
  assert.deepEqual(buscaDosRecibos(f), { por: 'periodo', de: '2026-11-15', ate: '2026-12-15' });
  assert.deepEqual(buscaDosRecibos({ ...f, numero: ' 692 ', pessoa: '7' }), { por: 'numero', valor: '692' });
  assert.equal(buscaDosRecibos({ ...f, numero: '69a' }), 'Número Recibo: só números.');
  assert.deepEqual(buscaDosRecibos({ ...f, pessoa: '7' }), { por: 'pessoa', valor: '7' });
  assert.deepEqual(buscaDosRecibos({ ...f, ate: '' }), { por: 'periodo', de: '2026-11-15', ate: '9999-12-31' }, 'open end');
  assert.match(String(buscaDosRecibos({ ...f, de: '' })), /Informe/);
  assert.match(String(buscaDosRecibos({ ...f, de: '2026-12-16' })), /fim vem antes/);
});

test('Consulta de Recibos: filters type (adiantamento apart), situation, company, period, person and título; newest first; number ignores the rest', () => {
  const item = (titulo: string, numero: string, pessoa: string) => ({ titulo, numero, sequencia: 1, parcelas: 1, pessoa, nomePessoa: `P${pessoa}`, vencimento: '2026-01-10',
    valor: 10, juros: 0, multa: 0, desconto: 0, liquido: 10 });
  const r = (codigo: string, x: Partial<ReciboConsulta>): ReciboConsulta => ({ codigo, tipo: 'P', empresa: '1', conta: '3', data: '2026-03-01', meio: '', historico: '',
    pessoas: ['7'], titulos: [], baixas: [], valor: 10, juros: 0, multa: 0, desconto: 0, total: 10, movimento: '', situacao: 'N', ...x });
  const rs = [
    r('10', { baixas: [item('1', 'NF 4525', '7')], data: '2026-03-02' }),
    r('11', { tipo: 'R', data: '2026-03-03', empresa: '2' }),
    r('12', { adiantamento: '55', data: '2026-03-01' }),
    r('13', { situacao: 'C', numero: '692', motivoCancelamento: 'data errada', data: '2028-07-22' }),
    r('14', { pessoas: ['8', '7'], baixas: [item('2', '128689', '8'), item('3', '1077', '7')], data: '2026-03-02' }),
  ];
  const base = { ...filtroRecibos('2026-03-15'), de: '2026-01-01', ate: '2026-12-31' };
  const codigos = (x: Partial<typeof base>) => filtrarRecibosErp(rs, { ...base, ...x }).map((y) => y.codigo);
  assert.deepEqual(codigos({}), ['11', '14', '10', '12'], 'normal ones, newest first, then the higher code');
  assert.deepEqual(codigos({ tipo: 'P' }), ['14', '10'], 'Pagar leaves the adiantamento out');
  assert.deepEqual(codigos({ tipo: 'A' }), ['12']);
  assert.deepEqual(codigos({ situacao: 'C', ate: '' }), ['13']);
  assert.deepEqual(codigos({ situacao: 'C' }), [], 'the period still filters');
  assert.deepEqual(codigos({ empresa: '2' }), ['11']);
  assert.deepEqual(codigos({ pessoa: '8' }), ['14']);
  assert.deepEqual(codigos({ titulo: 'nf 45' }), ['10']);
  assert.deepEqual(codigos({ numero: '692' }), ['13'], 'by number nothing else hides it');
  assert.equal(numeroDoRecibo(rs[3]), '692');
  assert.equal(numeroDoRecibo(rs[0]), '10');
  const nomes = (c: string) => ({ 7: 'SETE', 8: 'OITO', 9: 'NOVE' } as Record<string, string>)[c] ?? '';
  assert.deepEqual(pessoasDoRecibo(rs[4], nomes), [{ codigo: '8', nome: 'P8' }, { codigo: '7', nome: 'P7' }], 'names kept in the baixas');
  assert.deepEqual(pessoasDoRecibo({ ...rs[3], pessoas: ['9'] }, nomes), [{ codigo: '9', nome: 'NOVE' }], 'no baixas: name from the cadastro');
});

// ---------------- Orçamento e Projeções (2026-12-15) ----------------
import { filtroOrcamentoPadrao, matrizOrcamento, pedidoDoOrcamento, valorOrcado, variacaoOrcamento } from '../src/features/erp/financeiro/orcamentoRegras';
import { efetivada, FILTRO_PROJECOES, filtrarProjecoes, movimentoDaProjecao, tituloDaProjecao, type Projecao } from '../src/features/erp/financeiro/projecoesRegras';

const PLANOS = [
  { codigo: '1', conta: '3', descricao: 'RECEITAS', analitica: '' }, { codigo: '94', conta: '3.1', descricao: 'VENDAS', analitica: '1' },
  { codigo: '5', conta: '4', descricao: 'DESPESAS', analitica: '' }, { codigo: '6', conta: '4.1', descricao: 'COMPRAS', analitica: '' },
  { codigo: '116', conta: '4.1.01', descricao: 'MATERIAL', analitica: '1' }, { codigo: '117', conta: '4.1.02', descricao: 'FRETE', analitica: '1' },
  { codigo: '26', conta: '1.3.2.01.03', descricao: 'CONSORCIOS', analitica: '1', foraOrcamento: '1' },
];

test('Orçamento: real plan by classification, group-wide budget for any company, realized in module from the summed bank entries, synthetic sums', () => {
  const f = filtroOrcamentoPadrao('2026-03-10');
  assert.deepEqual([f.tipo, f.ano, f.mes], ['anual', '2026', '3']);
  const orcado = [
    { mes: 1, empresa: '1', plano: '116', centro: '4', valor: 1000 }, { mes: 1, empresa: '', plano: '117', centro: '', valor: 200 },
    { mes: 2, empresa: '2', plano: '116', centro: '4', valor: 500 }, { mes: 1, empresa: '1', plano: '26', centro: '', valor: 9 },
  ];
  const realizado = { '01|1|116|4': -800, '01|1|117|': -250.5, '01|2|116|4': -100, '02|2|116|4': -50, '01|1|94|4': 3000, '01|1|26|': -7 };
  const m = matrizOrcamento(f, PLANOS, orcado, realizado);
  assert.deepEqual(m.linhas.map((l) => l.classificacao), ['3', '3.1', '4', '4.1', '4.1.01', '4.1.02'], 'sorted, CONSORCIOS out of the budget');
  const l = (c: string, mm = m) => mm.linhas.find((x) => x.classificacao === c)!;
  assert.deepEqual([l('4.1.01').orcado[0], l('4.1.01').realizado[0], l('4.1.01').orcado[1], l('4.1.01').realizado[1]], [1000, 900, 500, 50]);
  assert.deepEqual([l('4.1').orcado[0], l('4.1').realizado[0], l('4').totalOrcado, l('4').totalRealizado], [1200, 1150.5, 1700, 1200.5]);
  assert.equal(l('3.1').totalRealizado, 3000);
  const ledur = matrizOrcamento({ ...f, empresa: '1', centro: '' }, PLANOS, orcado, realizado);
  assert.deepEqual([l('4.1.01', ledur).orcado[0], l('4.1.01', ledur).realizado[0], l('4.1.02', ledur).orcado[0]], [1000, 800, 200], 'group-wide budget counts');
  assert.deepEqual([l('4.1.02', ledur).proprio![0], l('4.1.01', ledur).proprio![0]], [0, 0], 'own = exactly this company and no centre');
  const centro4 = matrizOrcamento({ ...f, centro: '4', soMovimento: true }, PLANOS, orcado, realizado);
  assert.deepEqual(centro4.linhas.map((x) => x.classificacao), ['3', '3.1', '4', '4.1', '4.1.01']);
  const fev = matrizOrcamento({ ...f, tipo: 'mes', mes: '2' }, PLANOS, orcado, realizado);
  assert.deepEqual([fev.meses, l('4.1.01', fev).totalOrcado, l('4.1.01', fev).totalRealizado], [[2], 500, 50]);
  assert.equal(variacaoOrcamento(100, 80), -20);
  assert.equal(variacaoOrcamento(0, 80), 0);
});

test('Orçamento Gravar: only changed analytic values for the filter company/centre; empty deletes; invalid refused; nothing changed = null', () => {
  const f = { ...filtroOrcamentoPadrao('2026-03-10'), empresa: '1', centro: '4' };
  const m = matrizOrcamento(f, PLANOS, [{ mes: 1, empresa: '1', plano: '116', centro: '4', valor: 1000 }], {});
  assert.equal(valorOrcado('2.500,50'), 2500.5);
  assert.equal(valorOrcado(''), 0);
  assert.ok(Number.isNaN(valorOrcado('abc')));
  assert.equal(pedidoDoOrcamento(m, f, { '116-1': '1.000,00', '117-2': '' }), null);
  assert.deepEqual(pedidoDoOrcamento(m, f, { '116-1': '', '117-2': '2.500,5', '6-1': '99' }),
    { ano: 2026, empresa: '1', centro: '4', valores: [{ plano: '116', mes: 1, valor: 0 }, { plano: '117', mes: 2, valor: 2500.5 }] }, 'synthetic keys ignored');
  assert.match(String(pedidoDoOrcamento(m, f, { '117-3': '-5' })), /Valor inválido: "-5" \(FRETE, Mar\)/);
});

test('Projeções: pending/effective, filters, título and bank entry built from the projection', () => {
  const p = (x: Partial<Projecao>): Projecao => ({ codigo: '1', tipo: 'P', empresa: '1', pessoa: '508', numero: '', sequencia: '', vencimento: '2026-12-20', valor: '1500.5',
    plano: '116', centro: '4', historico: 'Folha de dezembro', titulo: '', movimento: '', ...x });
  const itens = [p({}), p({ codigo: '2', tipo: 'R', vencimento: '2026-12-10', valor: '90', empresa: '2' }), p({ codigo: '3', titulo: '1000009' }), p({ codigo: '4', vencimento: '2026-12-10', valor: '300' })];
  assert.deepEqual(filtrarProjecoes(itens, FILTRO_PROJECOES).map((x) => x.codigo), ['2', '4', '1'], 'pending by date');
  assert.deepEqual(filtrarProjecoes(itens, { ...FILTRO_PROJECOES, efetivada: 'sim' }).map((x) => x.codigo), ['3']);
  assert.deepEqual(filtrarProjecoes(itens, { ...FILTRO_PROJECOES, tipo: 'P', valorDe: '1.000,00' }).map((x) => x.codigo), ['1']);
  assert.deepEqual(filtrarProjecoes(itens, { ...FILTRO_PROJECOES, empresa: '2', ate: '2026-12-15' }).map((x) => x.codigo), ['2']);
  assert.ok(efetivada(itens[2]) && !efetivada(itens[0]));
  const escolha = { tipoDocumento: '7', situacao: '1' };
  const t = tituloDaProjecao(itens[0], escolha, '2026-12-15') as Record<string, unknown>;
  assert.deepEqual([t.numero, t.emissao, t.vencimento, t.valor, t.rateio], ['PRJ 1', '2026-12-15', '2026-12-20', 1500.5, [{ plano: '116', centro: '4', subcentro: '', valor: 1500.5 }]]);
  assert.equal((tituloDaProjecao(itens[3], escolha, '2026-12-15') as Record<string, unknown>).emissao, '2026-12-10', 'overdue: issued on the due date');
  assert.match(String(tituloDaProjecao(p({ pessoa: '' }), escolha, '2026-12-15')), /cliente\/fornecedor/);
  assert.match(String(tituloDaProjecao(itens[2], escolha, '2026-12-15')), /efetivada/);
  assert.equal(tituloDaProjecao(itens[0], { ...escolha, situacao: '' }, '2026-12-15'), 'Escolha a situação.');
  const mv = movimentoDaProjecao(itens[1], '5', '2026-12-15') as Record<string, unknown>;
  assert.deepEqual([mv.tipo, mv.conta, mv.data, mv.natureza, mv.valor, mv.plano], ['lancamento', '5', '2026-12-10', 'E', 90, '116']);
  assert.match(String(movimentoDaProjecao(itens[0], '5', '2026-12-15')), /data futura/);
  assert.equal(movimentoDaProjecao(itens[1], '', '2026-12-15'), 'Escolha a conta (banco ou caixa).');
});

// ---------------- Relatórios do Financeiro com dados reais (2026-12-15) ----------------
import type { MovimentoErp } from '../src/features/erp/financeiro/bancosRegras';
import {
  adiantamentosRelatorio, contasPagarReceber, fluxoDeCaixa as fluxoReal, orcadoRealizado as orcadoReal, pagamentosRecebimentos, pendenciasConciliacao as pendenciasReal,
  saldosBancarios as saldosReal, saldosNoDia, tituloRel, type Contexto,
} from '../src/features/erp/financeiro/relatoriosFinanceiroRegras';

const CTX: Contexto = {
  empresas: new Map([['1', { codigo: '1', descricao: 'LEDUR' }], ['2', { codigo: '2', descricao: 'ARTEBASE' }]]),
  contas: new Map([['3', { codigo: '3', descricao: 'BANRISUL', tipo: 'B', empresa: '1', ativo: '1' }], ['1', { codigo: '1', descricao: 'CAIXA', tipo: 'C', empresa: '1', ativo: '1' }],
    ['9', { codigo: '9', descricao: 'VELHA', tipo: 'B', empresa: '2', ativo: '' }]]),
  tiposDoc: new Map([['20', { codigo: '20', abreviatura: 'COM' }]]),
  pessoas: new Map([['508', { nome: 'AÇOS', uf: 'RS', cidade: 'ESTRELA' }], ['7', { nome: 'CLIENTE', uf: 'SC', cidade: 'JOINVILLE' }]]),
};
const tit = (x: Partial<TituloErp>): TituloErp => ({
  codigo: '1', tipo: 'P', empresa: '1', pessoa: '508', nomePessoa: 'AÇOS', numero: 'NF 1', sequencia: 1, parcelas: 1, grupo: '1', tipoDocumento: '20', situacao: '1',
  emissao: '2026-03-01', vencimento: '2026-03-10', programacao: '', valor: 1000, historico: '', linhaDigitavel: '', banco: '3', meio: '', condicao: '', descontoPontualidade: 0,
  multa: 0, juros: 0, competencia: '', referencia: { tipo: '', numero: '' }, rateio: [{ plano: '116', centro: '4', subcentro: '', valor: 1000 }], baixas: [], saldo: 1000,
  situacaoFinanceira: 'aberto', cancelamento: null, ...x,
});

test('Relatório Contas a Pagar/Receber (real): period, position balance, correction, analyses and the filters on plan, centre, UF and city', () => {
  const ts = [
    tit({}), tit({ codigo: '2', numero: 'NF 2', vencimento: '2026-03-20', baixas: [{ recibo: '9', data: '2026-03-15', conta: '3', valor: 400, juros: 0, multa: 0, desconto: 0 }], saldo: 600 }),
    tit({ codigo: '3', pessoa: '7', nomePessoa: 'CLIENTE', tipo: 'R', vencimento: '2026-03-12' }), tit({ codigo: '4', cancelamento: { motivo: 'x', quando: '', uid: '' } }),
    tit({ codigo: '5', vencimento: '2026-04-05', rateio: [{ plano: '117', centro: '5', subcentro: '', valor: 1000 }] }),
  ].map(tituloRel);
  const f = { empresa: '', tipo: 'P', periodo: 'vencimento', de: '2026-03-01', ate: '2026-03-31', analise: 'cliente', titulos: 'geral', pessoa: '', uf: '', cidade: '', situacao: '', banco: '',
    taxa: '', multa: '', descAntec: '', descPont: '', baseJuros: '2026-03-31', basePosicao: '', plano: '', centro: '', numero: '' };
  const l = contasPagarReceber(f, ts, CTX, '2026-03-31');
  assert.deepEqual(l.map((x) => [x.id, x.saldo, x.dias, x.empresa, x.tipoDoc]), [['1', 1000, 21, 'LEDUR', 'COM'], ['2', 600, 11, 'LEDUR', 'COM']], 'cancelled and other months out');
  assert.equal(contasPagarReceber({ ...f, basePosicao: '2026-03-14' }, ts, CTX, '2026-03-31')[1].saldo, 1000, 'before the payment');
  const corr = contasPagarReceber({ ...f, taxa: '3', multa: '2' }, ts, CTX, '2026-03-31')[0];
  assert.deepEqual([corr.juros, corr.multa, corr.corrigido], [21, 20, 1041]);
  assert.deepEqual(contasPagarReceber({ ...f, periodo: 'baixa' }, ts, CTX, '2026-03-31').map((x) => x.id), ['2']);
  assert.deepEqual(contasPagarReceber({ ...f, tipo: 'A', uf: 'SC' }, ts, CTX, '2026-03-31').map((x) => x.id), ['3']);
  assert.deepEqual(contasPagarReceber({ ...f, tipo: 'A', cidade: 'joinv' }, ts, CTX, '2026-03-31').map((x) => x.id), ['3']);
  assert.deepEqual(contasPagarReceber({ ...f, ate: '2026-04-30', plano: '117' }, ts, CTX, '2026-03-31').map((x) => x.id), ['5']);
  assert.deepEqual(contasPagarReceber({ ...f, analise: 'sintetica' }, ts, CTX, '2026-03-31'), [{ pessoa: 'AÇOS', qtde: 2, valor: 2000, saldo: 1600, juros: 0, multa: 0, descontos: 0, corrigido: 1600 }]);
  assert.deepEqual(contasPagarReceber({ ...f, tipo: 'A', analise: 'totais' }, ts, CTX, '2026-03-31').map((x) => `${x.tipoTitulo}|${x.resumo}|${x.qtde}`), ['Pagar|Vencidos|2', 'Receber|Vencidos|1']);
});

test('Relatório Pagamentos e Recebimentos (real): one line per título of the receipts in the period; cancelled out; grouped by account name', () => {
  const b = (titulo: string, pessoa: string, liquido: number) => ({ titulo, numero: `NF ${titulo}`, sequencia: 1, parcelas: 1, pessoa, nomePessoa: pessoa === '508' ? 'AÇOS' : 'CLIENTE',
    vencimento: '2026-03-01', valor: liquido, juros: 0, multa: 0, desconto: 0, liquido });
  const r = (codigo: string, x: Partial<ReciboConsulta>): ReciboConsulta => ({ codigo, tipo: 'P', empresa: '1', conta: '3', data: '2026-03-10', meio: '', historico: '', pessoas: [],
    titulos: [], baixas: [], valor: 0, juros: 0, multa: 0, desconto: 0, total: 0, movimento: '', situacao: 'N', ...x });
  const rs = [r('10', { baixas: [b('1', '508', 100), b('2', '7', 50)] }), r('11', { conta: '1', data: '2026-03-05', baixas: [b('3', '508', 30)] }), r('12', { situacao: 'C' }), r('13', { tipo: 'R', baixas: [b('4', '7', 9)] })];
  const f = { empresa: '', tipo: 'P', de: '2026-03-01', ate: '2026-03-31', conta: '', pessoa: '', quebra: 'conta' };
  const l = pagamentosRecebimentos(f, rs, CTX);
  assert.deepEqual(l.map((x) => `${x.grupo}|${x.recibo}|${x.titulo}|${x.pago}`), ['1 - CAIXA|11|NF 3/1|30', '3 - BANRISUL|10|NF 1/1|100', '3 - BANRISUL|10|NF 2/1|50']);
  assert.deepEqual(pagamentosRecebimentos({ ...f, pessoa: '7' }, rs, CTX).map((x) => x.titulo), ['NF 2/1']);
  assert.deepEqual(pagamentosRecebimentos({ ...f, quebra: 'dia' }, rs, CTX).map((x) => x.grupo), ['05/03/2026', '10/03/2026', '10/03/2026']);
});

test('Saldo no dia, Fluxo de Caixa, Saldos e Pendências (real)', () => {
  const saldos = { '3': { '2026-02': { entradas: 0, saidas: 0, saldo: 5000 } }, '1': { '2026-01': { entradas: 0, saidas: 0, saldo: 100 } } };
  const movs = [{ conta: '3', data: '2026-03-02', natureza: 'S' as const, valor: 200 }, { conta: '3', data: '2026-03-09', natureza: 'E' as const, valor: 50 }, { conta: '1', data: '2026-03-01', natureza: 'E' as const, valor: 10 }];
  assert.deepEqual(saldosNoDia(saldos, movs, '2026-03-05'), { '3': 4800, '1': 110 });
  const abertos = [tituloRel(tit({ vencimento: '2026-03-01', saldo: 300 })), tituloRel(tit({ codigo: '2', tipo: 'R', vencimento: '2026-03-07', saldo: 1000 })),
    tituloRel(tit({ codigo: '3', vencimento: '2026-04-30', saldo: 999 }))];
  const prj = [{ codigo: '1', tipo: 'P' as const, empresa: '1', pessoa: '', numero: '', sequencia: '', vencimento: '2026-03-08', valor: '50', plano: '1', centro: '', historico: '', titulo: '', movimento: '' }];
  const contas = [...CTX.contas.values()];
  const fl = fluxoReal({ empresa: '1', de: '2026-03-06', ate: '2026-03-10', agrupar: 'dia', resumoBancos: '', projPag: '', projRec: '', projecoes: 'true' },
    { abertos, contas, saldoVespera: { '3': 4800, '1': 110, '9': 0 }, projecoes: prj }, '2026-03-06');
  assert.deepEqual(fl.map((l) => `${l.periodo}|${l.saldoAcumulado}`), ['Saldo nos bancos até 05/03/2026|4910', 'Atrasados (antes de 06/03)|4610', '07/03/2026|5610', '08/03/2026|5560'],
    'only company 1 active accounts; overdue first; projection on its day; April out');
  const sb = saldosReal({ empresa: '', data: '2026-03-05' }, contas, { '3': 4800, '1': 110 }, { '3': { lancamentos: 2, extrato: 1 } }, CTX);
  assert.deepEqual(sb.map((l) => `${l.conta}|${l.tipo}|${l.saldo}|${l.a_conciliar}|${l.extrato_pendente}`), ['1 - CAIXA|Caixa|110|null|null', '3 - BANRISUL|Corrente|4800|2|1'], 'inactive with no balance out');
  const ex = [{ codigo: '3_a', conta: '3', data: '2026-03-02', valor: -200, historico: 'TARIFA', documento: '', fitid: 'a', conciliacao: null, ignorado: false },
    { codigo: '3_b', conta: '3', data: '2026-03-03', valor: -5, historico: 'IOF', documento: '', fitid: 'b', conciliacao: null, ignorado: true },
    { codigo: '3_c', conta: '3', data: '2026-03-04', valor: 9, historico: 'X', documento: '', fitid: 'c', conciliacao: '1000000', ignorado: false }];
  const mv = (x: Partial<MovimentoErp>): MovimentoErp => ({ codigo: '1', conta: '3', empresa: '1', data: '2026-03-02', natureza: 'S', valor: 10, historico: 'PG', documento: '', pessoa: '', nomePessoa: '',
    origem: { tipo: 'lancamento', codigo: '1' }, rateio: [], conciliacao: null, ...x });
  const pe = pendenciasReal({ conta: '', de: '2026-03-01', ate: '2026-03-31' }, ex, [mv({}), mv({ codigo: '2', saldoInicial: true }), mv({ codigo: '3', conta: '1' }), mv({ codigo: '4', conciliacao: '9' })], CTX);
  assert.deepEqual(pe.map((l) => `${l.lado}|${l.historico}|${l.valor}`), ['Só no ERP|PG|-10', 'Só no extrato|TARIFA|-200'], 'ignored, conciliated, opening balance and the cash account out');
});

test('Orçado × Realizado e Adiantamentos (real)', () => {
  const planos = [{ codigo: '116', conta: '4.1', descricao: 'MATERIAL', analitica: '1' }, { codigo: '5', conta: '4', descricao: 'DESPESAS', analitica: '' }];
  assert.deepEqual(orcadoReal({ empresa: '', ano: '2026', mes: '' }, planos, [{ mes: 1, empresa: '', plano: '116', centro: '', valor: 1000 }], { '01|1|116|': -800 }),
    [{ conta: '4.1 - MATERIAL', orcado: 1000, realizado: 800, diferenca: 200, percentual: 80 }]);
  assert.deepEqual(orcadoReal({ empresa: '', ano: '2026', mes: '2' }, planos, [{ mes: 1, empresa: '', plano: '116', centro: '', valor: 1000 }], {}), []);
  const ad = [tit({ codigo: '1', emissao: '2026-02-01', saldo: 100 }), tit({ codigo: '2', tipo: 'R', emissao: '2026-02-02', saldo: 0 }),
    tit({ codigo: '3', emissao: '2026-02-03', cancelamento: { motivo: 'x', quando: '', uid: '' } })];
  const f = { empresa: '', de: '2026-01-01', ate: '2026-12-31', tipo: 'A', situacao: 'abertos' };
  assert.deepEqual(adiantamentosRelatorio(f, ad).map((l) => l.id), ['1']);
  assert.deepEqual(adiantamentosRelatorio({ ...f, situacao: 'cancelados' }, ad).map((l) => l.id), ['3']);
  assert.deepEqual(adiantamentosRelatorio({ ...f, situacao: 'ambos', tipo: 'R' }, ad).map((l) => l.id), ['2']);
});

// ---------------- DRE Financeiro e Análise de Despesas e Receitas reais (2026-12-15) ----------------
import {
  analiseDespesasReceitas, anosDaDre, calcularDre, colunasDre, itemDeSaida, ratear, rotulosDaDre, valoresDoRealizado, type ItemDre,
} from '../src/features/erp/financeiro/dreRegras';

const PLANO_DRE = [
  { codigo: '89', conta: '3.1.1', descricao: 'RECEITA BRUTA', analitica: '' },
  { codigo: '90', conta: '3.1.1.01.01', descricao: 'VENDAS', analitica: '1' },
  { codigo: '91', conta: '3.1.1.01.02', descricao: 'SERVIÇOS', analitica: '1' },
  { codigo: '100', conta: '3.1.2', descricao: 'IMPOSTOS', analitica: '' },
  { codigo: '101', conta: '3.1.2.01.01', descricao: 'ICMS', analitica: '1' },
  { codigo: '102', conta: '3.1.2.01.02', descricao: 'PIS', analitica: '1', foraAnaliseDespesas: '1' },
];
const ESTRUTURA: ItemDre[] = [
  { codigo: '111', sequencia: 1, descricao: '(=) RECEITA BRUTA', linhas: [{ operador: '+', tipo: 'conta', codigo: '89' }] },
  { codigo: '112', sequencia: 2, descricao: '(-) DEDUÇÕES', linhas: [{ operador: '+', tipo: 'conta', codigo: '100' }] },
  { codigo: '113', sequencia: 3, descricao: '(=) RECEITA LÍQUIDA', linhas: [{ operador: '+', tipo: 'item', codigo: '111' }, { operador: '-', tipo: 'item', codigo: '112' }] },
  { codigo: '160', sequencia: 4, descricao: 'CMV - COMPOSIÇÃO', custo: true, linhas: [] },
  { codigo: '170', sequencia: 5, descricao: '(=) CICLO', linhas: [{ operador: '+', tipo: 'item', codigo: '170' }, { operador: '+', tipo: 'item', codigo: '113' }] },
];

test('DRE: items follow the Elevor structure, "(-)" items show outflows as positive and totals subtract them; months, years and the previous year', () => {
  const porAno = {
    2025: { '02|1|90|5': 300, '02|1|101|5': -30 },
    2026: { '01|1|90|5': 1000, '01|1|91|7': 200, '01|2|90|5': 999, '02|1|101|5': -120, '02|1|102|5': -10, '04|1|90|5': 50 },
  };
  const f = { de: '2026-01-01', ate: '2026-03-31', agrupamento: 'comparativo', sem_lancamento: '' };
  assert.deepEqual(anosDaDre(f), [2025, 2026]);
  const linhas = calcularDre(ESTRUTURA, PLANO_DRE, valoresDoRealizado(porAno, '1', ''), colunasDre(f), false);
  const item = (d: string) => linhas.find((l) => l.linha === d)!;
  assert.equal(itemDeSaida(ESTRUTURA[1]), true);
  assert.equal(item('(=) RECEITA BRUTA').total, 1200, 'empresa 2 and April stay out');
  assert.equal(item('(-) DEDUÇÕES').total, 130, 'outflows positive; PIS counts in the DRE (the mark is only for the Análise)');
  assert.equal(item('(=) RECEITA LÍQUIDA').total, 1070);
  assert.equal(item('(=) RECEITA LÍQUIDA').anterior, 270);
  assert.equal(item('(=) RECEITA LÍQUIDA').variacao, 296.3);
  assert.equal(item('CMV - COMPOSIÇÃO').total, 0);
  assert.equal(item('(=) CICLO').total, 1070, 'a reference to itself counts zero');
  assert.equal(item('(=) RECEITA BRUTA')._destaque, 1);
  const contas = linhas.filter((l) => l._nivel);
  assert.deepEqual(contas.map((l) => [l.linha, l.total]), [['3.1.1.01.01 - VENDAS', 1000], ['3.1.1.01.02 - SERVIÇOS', 200], ['3.1.2.01.01 - ICMS', 120], ['3.1.2.01.02 - PIS', 10]]);
  const mes = calcularDre(ESTRUTURA, PLANO_DRE, valoresDoRealizado(porAno, '', '5'), colunasDre({ ...f, agrupamento: 'mes' }), true);
  const bruta = mes.find((l) => l.linha === '(=) RECEITA BRUTA')!;
  assert.deepEqual([bruta.m1, bruta.m2, bruta.m3, bruta.m4], [1999, 0, 0, null], 'centre 5, both companies; months after the period are empty');
  assert.ok(mes.some((l) => l.linha === '3.1.1.01.02 - SERVIÇOS' && l.total === 0), 'Mostrar Contas sem Lançamento');
  assert.deepEqual([rotulosDaDre(f).m1, rotulosDaDre({ de: '2026-11-01' }).m3, rotulosDaDre(f).a2, rotulosDaDre(f).total], ['Jan/26', 'Jan/27', '2027', 'Período']);
});

test('Análise de Despesas e Receitas: groups by account, 3rd-degree account, centre, subcentre or person; marked accounts and other plans stay out', () => {
  const lancs = [
    { plano: '90', centro: '5', subcentro: '51', pessoa: 'CLIENTE A', valor: 1000 },
    { plano: '101', centro: '5', subcentro: '', pessoa: 'RECEITA', valor: -300 },
    { plano: '101', centro: '7', subcentro: '', pessoa: 'RECEITA', valor: -100 },
    { plano: '102', centro: '7', subcentro: '', pessoa: 'RECEITA', valor: -999 },
  ];
  const centros = new Map([['5', { codigo: '5', descricao: 'FÁBRICA' }]]);
  const an = analiseDespesasReceitas({ tipo_conta: 'ambas' }, lancs, PLANO_DRE, centros, new Map());
  assert.deepEqual(an.map((l) => [l.item, l.receitas, l.despesas, l.participacao]), [['3.1.2.01.01 - ICMS', null, 400, 100], ['3.1.1.01.01 - VENDAS', 1000, null, null]]);
  assert.deepEqual(analiseDespesasReceitas({ tipo_conta: 'ambas', tipo_analise: 'sintetica' }, lancs, PLANO_DRE, centros, new Map()).map((l) => l.item), ['3.1.2 - IMPOSTOS', '3.1.1 - RECEITA BRUTA']);
  assert.deepEqual(analiseDespesasReceitas({ tipo_conta: 'despesas', por: 'centro' }, lancs, PLANO_DRE, centros, new Map()).map((l) => [l.item, l.despesas]), [['5 - FÁBRICA', 300], ['7', 100]]);
  assert.deepEqual(analiseDespesasReceitas({ por: 'pessoa', plano: '89' }, lancs, PLANO_DRE, centros, new Map()).map((l) => l.item), ['CLIENTE A']);
  assert.deepEqual(analiseDespesasReceitas({ agrupar_subcentros: 'true', centro: '5' }, lancs, PLANO_DRE, centros, new Map()).map((l) => l.item), ['(sem subcentro)', '51']);
  assert.deepEqual(ratear(100, [{ plano: '1', centro: '', valor: 1 }, { plano: '2', centro: '', valor: 2 }]).map((l) => l.valor), [33.33, 66.67]);
});

// ---------------- Contabilidade (2026-12-15) ----------------
import {
  balancete, buscaDosLancamentos, filtrarLancamentos, filtroLancamentos, razao, saldosAntes, valoresContabeis, type IndiceContabil, type LancamentoContabil,
} from '../src/features/erp/contabilidade/contabilidadeRegras';

const PLANO_CONT = [
  { codigo: '1', conta: '1', descricao: 'ATIVO', analitica: '', tipoConta: '01' },
  { codigo: '252', conta: '1.1', descricao: 'BANCOS', analitica: '1', tipoConta: '01' },
  { codigo: '250', conta: '1.2', descricao: 'CLIENTES', analitica: '1', tipoConta: '01' },
  { codigo: '3', conta: '3', descricao: 'RESULTADO', analitica: '', tipoConta: '04' },
  { codigo: '269', conta: '3.1', descricao: 'VENDAS', analitica: '1', tipoConta: '04' },
  { codigo: '222', conta: '3.2', descricao: 'JUROS PAGOS', analitica: '1', tipoConta: '04' },
];
const INDICES: IndiceContabil[] = [
  { ano: 2024, valores: { '11|1|250': [1000, 0], '11|1|269': [0, 1000] } },
  { ano: 2025, valores: { '01|1|252': [600, 0], '01|1|250': [0, 600], '02|1|250': [500, 0], '02|1|269': [0, 500], '02|2|252': [77, 0], '02|2|269': [0, 77] }, iniciais: { '1|252': 5000 } },
];

test('Balancete: previous balance since the start (result accounts restart in January, opening balance of the year), debits, credits, synthetic sums', () => {
  const antes = saldosAntes(INDICES, PLANO_CONT, '1', '2025-02');
  assert.deepEqual(Object.fromEntries(antes), { '250': 400, '252': 5600 }, 'sales of 2024 do not carry into 2025');
  const b = balancete({ empresa: '1', de: '2025-02-10', ate: '2025-02-20', grau: '5' }, INDICES, PLANO_CONT);
  const por = Object.fromEntries(b.map((l) => [l.conta || 'total', [l.anterior, l.debito, l.credito, l.atual]]));
  assert.deepEqual(por['1'], [6000, 500, 0, 6500]);
  assert.deepEqual(por['1.2'], [400, 500, 0, 900]);
  assert.deepEqual(por['3.1'], [0, 0, 500, -500]);
  assert.equal(por['3.2'], undefined, 'zeroed accounts are hidden');
  assert.deepEqual(por.total, [6000, 500, 500, 6000]);
  assert.equal(b.find((l) => l.conta === '1')?._destaque, 1);
  assert.deepEqual(balancete({ empresa: '1', de: '2025-02-01', ate: '2025-02-28', grau: '1', zeradas: 'true' }, INDICES, PLANO_CONT).map((l) => l.conta), ['1', '3', '']);
  assert.deepEqual([...valoresContabeis(INDICES, '2').get('269')!], [['2025-02', 77]], 'DRE Contábil: credit − debit');
});

test('Razão: previous balance, days of the first month before the date, contra account, running balance; search and filters of the consultation', () => {
  const l = (numero: string, dia: string, linhas: LancamentoContabil['linhas'], extra: Partial<LancamentoContabil> = {}): LancamentoContabil => ({
    codigo: numero, numero, empresa: '1', data: dia, historico: '', complemento: `L${numero}`, pessoa: '9', origem: { tipo: 'receber' }, linhas, contas: linhas.map((x) => x.conta), valor: 0, ...extra,
  });
  const lancs = [
    l('3', '2025-02-15', [{ conta: '252', natureza: 'D', valor: 241.66, centro: '' }, { conta: '222', natureza: 'D', valor: 4.49, centro: '' }, { conta: '250', natureza: 'C', valor: 246.15, centro: '' }]),
    l('1', '2025-02-02', [{ conta: '252', natureza: 'D', valor: 100, centro: '' }, { conta: '250', natureza: 'C', valor: 100, centro: '' }]),
    l('2', '2025-02-10', [{ conta: '250', natureza: 'D', valor: 50, centro: '' }, { conta: '269', natureza: 'C', valor: 50, centro: '' }], { origem: { tipo: 'nota', nota: '22' } }),
  ];
  const conta = PLANO_CONT[2];
  const r = razao({ empresa: '1', de: '2025-02-05', ate: '2025-02-28' }, conta, lancs, 400, PLANO_CONT);
  assert.deepEqual(r.map((x) => [x.numero, x.contrapartida, x.debito, x.credito, x.saldo]), [
    ['', '', null, null, 300], ['2', '3.1 - VENDAS', 50, null, 350], ['3', 'Diversas', null, 246.15, 103.85], ['', '', 50, 246.15, 103.85],
  ]);
  assert.deepEqual(buscaDosLancamentos({ ...filtroLancamentos('2025-02-20'), numero: '4627' }), { por: 'numero', numero: '4627' });
  assert.equal(typeof buscaDosLancamentos({ ...filtroLancamentos('2025-02-20'), numero: '46x' }), 'string');
  assert.deepEqual(buscaDosLancamentos({ ...filtroLancamentos('2025-02-20'), conta: '252' }), { por: 'periodo', de: '2025-02-01', ate: '2025-02-20', conta: '252' });
  assert.deepEqual(filtrarLancamentos(lancs, { ...filtroLancamentos('2025-02-20'), origem: 'receber' }).map((x) => x.numero), ['3', '1']);
  assert.deepEqual(filtrarLancamentos(lancs, { ...filtroLancamentos('2025-02-20'), texto: 'l2' }).map((x) => x.numero), ['2']);
});
