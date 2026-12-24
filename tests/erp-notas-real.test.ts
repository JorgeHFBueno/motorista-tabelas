import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buscaDasNotas, cargasDaNota, codigoDaPessoa, dataHora, emTransito, entregueEm, estoquesDoItem, FILTRO_ENTREGAS_REAL, FILTRO_NOTAS, filtrarEntregas, filtrarNotas,
  impostosDaNota, impostosDoItem, linhasEmTransito, notasLigadas, ordenarNotas, quantidadeDaNota, retencoesDaNota, rotuloModelo, transportadoresDaNota, valoresDoXml,
  type CadastrosNotas, type CargaErp, type EntradaExpedicao, type NotaErp,
} from '../src/features/erp/notas/notasRegras';
import {
  cfopDaNatureza, cfopDoItem, comNatureza, efeitoNoEstoque, fatorSuspeito, formasDaNatureza, formDaExpedicao, formDaNota, formDasContagens, formDoPedido, formDoXml, formNotaVazio, ligarItens, notaParaGravar, novaForma,
  novoItem, novoRateio, quantidadeDoItem, repartir, totaisDaNota, type FormNotaErp,
} from '../src/features/erp/notas/notasForm';
import { lerNfe } from '../src/features/erp/notas/nfeXml';
import type { PedidoErp } from '../src/features/erp/pedidos/pedidosErp';
import type { EntradaPessoa } from '../src/features/erp/pessoas/pessoasRegras';

// Notas do ERP com dados reais (The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md): as regras puras, com notas fictícias.

const nota = (x: Partial<NotaErp>): NotaErp => ({ codigo: '1', numero: '10', tipo: 'S', situacao: 'normal', emissao: '2026-03-10', ...x });
const CHAVE = '43261111222333000181550010000012341000012345';
const cadastros: CadastrosNotas = {
  naturezas: new Map([['21', { codigo: '21', vendaMercadorias: '1' }], ['5', { codigo: '5', compraMercadorias: '1' }]]),
  nomePessoa: (c) => ({ 7: 'Construções São João' } as Record<string, string>)[c] ?? '',
  descricaoProduto: (c) => ({ 100: 'VIGA PRÉ-MOLDADA' } as Record<string, string>)[c] ?? '',
};
const f = (x: Partial<typeof FILTRO_NOTAS>) => ({ ...FILTRO_NOTAS, ...x });
const codigos = (lista: NotaErp[]) => lista.map((n) => n.codigo).join();

test('the search goes by access key, number, person or period', () => {
  assert.deepEqual(buscaDasNotas(f({ numero: `${CHAVE.slice(0, 4)} ${CHAVE.slice(4)}` })), { por: 'chave', valor: CHAVE });
  assert.deepEqual(buscaDasNotas(f({ numero: ' 1234 ', pessoa: '7' })), { por: 'numero', valor: '1234' });
  assert.deepEqual(buscaDasNotas(f({ pessoa: '7 - Construções', de: '2026-03-01' })), { por: 'pessoa', valor: '7', campo: 'emissao', de: '2026-03-01', ate: '' });
  assert.deepEqual(buscaDasNotas(f({ periodo: 'entrada', de: '2026-03-01', ate: '2026-03-18' })), { por: 'periodo', campo: 'entrada', de: '2026-03-01', ate: '2026-03-18' });
  assert.equal(typeof buscaDasNotas(f({})), 'string');
  assert.equal(typeof buscaDasNotas(f({ pessoa: 'joão' })), 'string');
  assert.equal(typeof buscaDasNotas(f({ de: '2026-03-18', ate: '2026-03-01' })), 'string');
});

test('codigoDaPessoa takes the code, and a name is not a code', () => {
  assert.equal(codigoDaPessoa('1021 - NOME'), '1021');
  assert.equal(codigoDaPessoa(' 1021 '), '1021');
  assert.equal(codigoDaPessoa('3 irmãos'), '');
  assert.equal(codigoDaPessoa(''), '');
});

test('filters by model, person, product, nature, cost center and status', () => {
  const notas = [
    nota({ codigo: '1', modelo: 'GER', pessoa: '7', natureza: '21', itens: [{ produto: '100', cfop: '5101' }], rateio: [{ centro: '5', subcentro: '', valor: 1 }] }),
    nota({ codigo: '2', modelo: '55', natureza: '5', tipo: 'E', entrada: '2026-03-12', emissao: '2026-02-27', cfop: '1101', mensagemAdicional: 'Obra Centro' }),
    nota({ codigo: '3', modelo: '03', situacao: 'cancelada' }),
    nota({ codigo: '4', referenciadas: [{ nota: '1', chave: '' }] }),
  ];
  const achadas = (x: Partial<typeof FILTRO_NOTAS>) => codigos(filtrarNotas(notas, f({ situacao: '', ...x }), cadastros));
  assert.equal(achadas({}), '1,2,3,4');
  assert.equal(achadas({ situacao: 'normal' }), '1,2,4');
  assert.equal(achadas({ modelo: 'GER' }), '1');
  assert.equal(achadas({ modelo: 'outros' }), '3,4');
  assert.equal(achadas({ modelo: 'referenciada' }), '4');
  assert.equal(achadas({ pessoa: 'sao joao' }), '1');
  assert.equal(achadas({ pessoa: '7 - Construções São João' }), '1');
  assert.equal(achadas({ produto: '100' }), '1');
  assert.equal(achadas({ produto: '10' }), '');
  assert.equal(achadas({ produto: 'pre-moldada' }), '1');
  assert.equal(achadas({ descricaoProduto: 'viga' }), '1');
  assert.equal(achadas({ compras: '' }), '1,3,4');
  assert.equal(achadas({ vendas: '' }), '2,3,4');
  assert.equal(achadas({ cfop: '5101' }), '1');
  assert.equal(achadas({ cfop: '1101' }), '2');
  assert.equal(achadas({ centro: '5' }), '1');
  assert.equal(achadas({ mensagem: 'obra' }), '2');
  assert.equal(achadas({ de: '2026-03-01', ate: '2026-03-31' }), '1,3,4');
  assert.equal(achadas({ periodo: 'entrada', ate: '2026-03-31' }), '2');
});

test('by number, the period and the status do not count', () => {
  const lista = filtrarNotas([nota({ codigo: '3', situacao: 'cancelada', emissao: '2024-01-01' })], f({ numero: '10', de: '2026-03-01', ate: '2026-03-18' }), cadastros);
  assert.equal(codigos(lista), '3');
});

test('orders by issue date and then by code as a number', () => {
  assert.equal(codigos(ordenarNotas([nota({ codigo: '9' }), nota({ codigo: '10' }), nota({ codigo: '2', emissao: '2026-03-11' })])), '2,10,9');
});

test('dates: ISO, Brazilian text and the 2000-01-01 placeholder of the delivery', () => {
  assert.equal(dataHora('2026-03-10T08:15:30'), '10/03/2026 08:15');
  assert.equal(dataHora('2026-03-10'), '10/03/2026');
  assert.equal(dataHora('10/03/2026 08:15:30'), '10/03/2026 08:15');
  assert.equal(dataHora(undefined), '');
  assert.equal(entregueEm(nota({ entrega: { entregue: true, em: '2000-01-01' } })), '');
  assert.equal(entregueEm(nota({ entrega: { entregue: true, em: '2024-10-15T08:57:11' } })), '2024-10-15T08:57:11');
});

test('labels the model, and unknown ones by code', () => {
  assert.deepEqual(['GER', '55', 'NFS', '03', undefined].map(rotuloModelo), ['Gerencial', 'NF-e', 'NFS-e', 'Modelo 03', '']);
});

test('taxes and withholdings: only the nonzero ones', () => {
  assert.deepEqual(impostosDaNota(nota({ valorIcms: 17, valorIpi: 0, baseIpi: 100 })), [{ rotulo: 'ICMS', base: 0, aliquota: 0, valor: 17 }]);
  assert.deepEqual(retencoesDaNota(nota({ retencoes: { inss: 11, baseInss: 100 } })), [{ rotulo: 'INSS', base: 100, aliquota: 0, valor: 11 }]);
  assert.deepEqual(retencoesDaNota(nota({})), []);
  assert.deepEqual(impostosDoItem({ valorIcms: 17, baseIcms: 100, aliquotaIcms: 17, stRetido: { valor: 2, base: 10, aliquota: 18 }, cbsIbs: { cbs: 0.9, base: 100, aliquotaCbs: 0.9 } }).map((l) => [l.rotulo, l.valor]),
    [['ICMS', 17], ['ICMS ST retido na compra', 2], ['CBS', 0.9]]);
});

test('supplier XML values: labelled and in order', () => {
  assert.deepEqual(valoresDoXml({ xml: { fator: 50, cfop: '5101', quantidade: 2, unidade: 'SC' } }), [['CFOP', '5101'], ['Quantidade', 2], ['Unidade', 'SC'], ['Fator', 50]]);
  assert.deepEqual(valoresDoXml({}), []);
});

test('item stock: one type with the owner, or several', () => {
  assert.deepEqual(estoquesDoItem({ tipoEstoque: '3', terceiro: '7' }), [{ tipoEstoque: '3', terceiro: '7' }]);
  assert.equal(estoquesDoItem({ estoques: [{ tipoEstoque: '1' }, { tipoEstoque: '3', terceiro: '7' }] }).length, 2);
  assert.deepEqual(estoquesDoItem({}), []);
});

test('linked notes: the referenced one keeps the key and does not repeat', () => {
  assert.deepEqual(notasLigadas(nota({ notaReferencia: '5', notaOrigem: '6', referenciadas: [{ nota: '5', chave: CHAVE }] })),
    [{ rotulo: 'Referenciada', nota: '5', chave: CHAVE }, { rotulo: 'Nota de origem', nota: '6', chave: '' }]);
});

test('deliveries: only valid outgoing notes, carrier from the note or from the loads of its orders', () => {
  const carga = (codigo: string, transportador: string, pedidos: string[]): EntradaExpedicao => ({ codigo, data: '', empresa: '1', status: 'finalizada', placa: '', transportador, pedidos, quantidade: 1 });
  const x = carga('70', '900', ['1', '2']);
  const cargas = new Map([['1', [x]], ['2', [x, carga('71', '', ['2'])]]]);
  const notas = [
    nota({ codigo: '1', pedidos: ['1', '2'], entrega: { entregue: true }, itens: [{ quantidade: 0.1 }, { quantidade: 0.2 }] }), nota({ codigo: '2', tipo: 'E' }),
    nota({ codigo: '3', situacao: 'cancelada' }), nota({ codigo: '4', transporte: { transportador: '901' } }), nota({ codigo: '5', emissao: '2025-01-01' }),
  ];
  assert.deepEqual(cargasDaNota(notas[0], cargas).map((c) => c.codigo), ['70', '71']);
  const transportadores = (n: NotaErp) => transportadoresDaNota(n, cargasDaNota(n, cargas));
  const achadas = (a: Partial<typeof FILTRO_ENTREGAS_REAL>) => codigos(filtrarEntregas(notas, { ...FILTRO_ENTREGAS_REAL, ...a }, () => '', transportadores));
  assert.equal(achadas({}), '4,1,5');
  assert.equal(achadas({ de: '2026-03-01' }), '4,1');
  assert.equal(achadas({ de: '2026-03-01', numeros: ['10'] }), '4,1,5');
  assert.equal(achadas({ tipo: 'entregues' }), '1');
  assert.equal(achadas({ tipo: 'nao_entregues' }), '4,5');
  assert.equal(achadas({ transportador: '900' }), '1');
  assert.equal(achadas({ transportador: '901' }), '4');
  assert.equal(quantidadeDaNota(notas[0]), 0.3);
});

test('in transit: finished load, left and not arrived, one line per note', () => {
  const carga: CargaErp = {
    codigo: '80', status: 'finalizada', empresa: '1', dataSaida: '2026-03-10',
    itens: [{ pedido: '1', nota: '50' }, { pedido: '2', nota: '50' }, { pedido: '1' }, { pedido: '1' }],
  };
  assert.equal(emTransito(carga), true);
  assert.equal(emTransito({ ...carga, dataChegada: '2026-03-11' }), false);
  assert.equal(emTransito({ ...carga, status: 'aberta' }), false);
  assert.equal(emTransito({ ...carga, dataSaida: undefined }), false);
  assert.deepEqual(linhasEmTransito([carga], '', '2026-03-18').map((l) => [l.nota, l.pedidos.join(), l.dias]), [['50', '1,2', 8], ['', '1', 8]]);
  assert.equal(linhasEmTransito([carga], '2', '2026-03-18').length, 0);
});

// ---------------- o formulário

const pessoa = (codigo: string, x: Partial<EntradaPessoa> = {}): EntradaPessoa => ({
  codigo, nome: `Pessoa ${codigo}`, fantasia: '', tipo: 'J', documento: '', cidade: 'Venâncio Aires', uf: 'RS', telefone: '', cliente: true, fornecedor: true, transportador: false, ativo: true, ...x,
});
const PESSOAS = new Map([pessoa('7'), pessoa('8', { documento: '11.222.333/0001-81', uf: 'SC' }), pessoa('9', { documento: '11222333000181', ativo: false })].map((p) => [p.codigo, p]));
const EMPRESAS = [{ codigo: '1', cnpj: '99.888.777/0001-66' }, { codigo: '3', cnpj: '44555666000199' }];
const COMPRA = { codigo: '2', tipo: 'E', estoqueProprio: '+', tipoDocumentoPagar: '20', planoContas: '116', cfopDentro: '1102', cfopFora: '2102', cfopDentroST: '1403', pagaBoleto: '1' };
const CONSUMO = { codigo: '22', tipo: 'S', serie: 'GER', estoqueProprio: '-', planoContas: '172', cfopDentro: '5102', cfopFora: '6102' };
const FERRAMENTA = { codigo: '12', tipo: 'S', serie: 'GER', estoqueProprio: '-', estoqueRetirado: '+' };
const XML = `<nfeProc><NFe><infNFe Id="NFe${CHAVE}"><ide><mod>55</mod><serie>1</serie><nNF>1234</nNF><dhEmi>2026-11-20T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>11222333000181</CNPJ><xNome>FORNECEDOR</xNome></emit><dest><CNPJ>99888777000166</CNPJ><xNome>EMPRESA</xNome></dest>
<det nItem="1"><prod><cProd>CIM</cProd><cEAN>7890000000017</cEAN><xProd>CIMENTO SC 50KG</xProd><CFOP>6101</CFOP><uCom>SC</uCom><qCom>10</qCom><vUnCom>30</vUnCom><vProd>300.00</vProd><vFrete>10.00</vFrete><vOutro>1.00</vOutro></prod>
<imposto><IPI><IPITrib><CST>50</CST><pIPI>5</pIPI><vIPI>15.00</vIPI></IPITrib></IPI></imposto></det>
<det nItem="2"><prod><cProd>PRG</cProd><xProd>PREGO</xProd><CFOP>5101</CFOP><uCom>KG</uCom><qCom>3</qCom><vUnCom>7.3333333333</vUnCom><vProd>22.00</vProd><vDesc>2.00</vDesc></prod><imposto/></det>
<total><ICMSTot><vProd>322.00</vProd><vFrete>10.00</vFrete><vDesc>2.00</vDesc><vOutro>1.00</vOutro><vIPI>15.00</vIPI><vNF>346.00</vNF></ICMSTot></total>
<cobr><dup><nDup>001</nDup><dVenc>2026-12-20</dVenc><vDup>173.00</vDup></dup><dup><nDup>002</nDup><dVenc>2027-01-20</dVenc><vDup>173.00</vDup></dup></cobr></infNFe></NFe>
<protNFe><infProt><dhRecbto>2026-11-20T10:01:02-03:00</dhRecbto><nProt>143260000000001</nProt></infProt></protNFe></nfeProc>`;
const doc = (x: Record<string, unknown> | string) => { if (typeof x === 'string') assert.fail(x); return x; };
const form = (x: FormNotaErp | string) => { if (typeof x === 'string') assert.fail(x); return x; };

test('the supplier XML fills the note: company, active supplier, instalments, freight per item, and the products it knows', () => {
  const x = lerNfe(XML);
  assert.deepEqual([x.protocolo, x.autorizadaEm, x.itens[0].frete, x.itens[0].outros], ['143260000000001', '2026-11-20T10:01:02', 10, 1]);
  assert.match(String(formDoXml(x, true, { empresas: EMPRESAS, pessoas: PESSOAS })), /não foi emitido por nenhuma/);
  let f = form(formDoXml(x, false, { empresas: EMPRESAS, pessoas: PESSOAS }));
  assert.deepEqual([f.cab.empresa, f.cab.pessoa, f.cab.numero, f.cab.serie, f.total], ['1', '8 - Pessoa 8', '1234', '1', 346]);
  assert.match(String(notaParaGravar(f, COMPRA, PESSOAS.get('8'))), /2 itens estão sem produto/);
  const produtos = [{ codigo: '500', codigosFornecedor: [{ fornecedor: '8', codigo: 'OUTRO', multiplicador: 50, divisor: 0, codigoBarras: '7890000000017' }] }, { codigo: '501', codigosFornecedor: [{ fornecedor: '7', codigo: 'PRG', multiplicador: 0, divisor: 0, codigoBarras: '' }] }];
  f = { ...comNatureza(f, COMPRA, undefined), itens: ligarItens(f.itens, '8', produtos, new Map()), rateio: [novoRateio({ centro: '5' })] };
  assert.deepEqual(f.itens.map((i) => [i.produto, i.fator, quantidadeDoItem(i)]), [['500', '50', 500], ['', '1', 3]]);
  f.itens[1].produto = '501';
  assert.deepEqual([f.itens.map((i) => cfopDoItem(i, COMPRA, PESSOAS.get('8'))), f.formas.map((g) => g.forma), f.cab.plano], [['2.102', '1.102'], ['4', '4'], '116']);
  assert.deepEqual([fatorSuspeito(f.itens[0], 'KG'), fatorSuspeito({ ...f.itens[0], fator: '1' }, 'KG'), fatorSuspeito(f.itens[1], 'kg')], [false, true, false]);
  const g = doc(notaParaGravar(f, COMPRA, PESSOAS.get('8'))) as { itens: Array<Record<string, unknown>>; [k: string]: unknown };
  assert.deepEqual([g.valorTotal, g.pessoa, g.rateio, g.formasPagamento], [346, '8', [{ centro: '5', subcentro: '', valor: 346 }], [{ forma: '4', vencimento: '2026-12-20', banco: '', valor: 173 }, { forma: '4', vencimento: '2027-01-20', banco: '', valor: 173 }]]);
  assert.deepEqual(['quantidade', 'valorUnitario', 'valorTotal', 'valorFrete', 'valorDespesas', 'valorIpi'].map((k) => g.itens[0][k]), [500, 0.6, 300, 10, 1, 15]);
  assert.deepEqual((g.itens[0].xml as { quantidade: number }).quantidade, 10);
});

test('typed note: the shared values add up item by item; own NFS-e is net of the withholdings, a supplier one is not', () => {
  assert.deepEqual(repartir(10, [1, 1, 1, 0]), [3.33, 3.33, 3.34, 0]);
  const vazia = formNotaVazio(true);
  const f = { ...comNatureza(vazia, CONSUMO, undefined), itens: [novoItem({ produto: '1', quantidade: '3', valorUnitario: '10,555' }), novoItem({ produto: '2', quantidade: '1', valorUnitario: '5' })], rateio: [novoRateio({ centro: '5' })] };
  f.cab = { ...f.cab, empresa: '1', pessoa: '7 - Pessoa 7', valorFrete: '10', valorDesconto: '0,67' };
  assert.equal(f.cab.modelo, 'GER');
  assert.equal(totaisDaNota(f).total, 46);
  const g = doc(notaParaGravar(f, CONSUMO, PESSOAS.get('7'))) as { itens: Array<Record<string, number>>; [k: string]: unknown };
  assert.equal(g.itens.reduce((s, i) => s + i.valorFrete, 0), 10);
  assert.ok(!('valorTotal' in g) && !('valorTotal' in g.itens[0]), 'the Function does the sums');
  assert.deepEqual([g.formasPagamento, g.itens.map((i) => i.cfop)], [[], ['5.102', '5.102']]);
  assert.match(String(notaParaGravar({ ...f, cab: { ...f.cab, valorFrete: 'x' } }, CONSUMO, undefined)), /Frete: número inválido/);
  assert.match(String(notaParaGravar({ ...f, cab: { ...f.cab, pessoa: 'joão' } }, CONSUMO, undefined)), /Escolha a pessoa/);
  const servico = (propria: boolean) => totaisDaNota({ ...formNotaVazio(propria), cab: { ...vazia.cab, modelo: 'NFS', inss: '100' }, itens: [novoItem({ produto: '1', servico: true, quantidade: '1', valorUnitario: '1000' })], formas: [novaForma({ valor: '900' })] });
  assert.deepEqual([servico(true).total, servico(true).aPagar, servico(false).total, servico(false).aPagar], [900, 900, 1000, 900]);
});

test('what the nature does: words, CFOP with ST, allowed payments; changing it keeps what was typed', () => {
  assert.equal(efeitoNoEstoque(FERRAMENTA), 'sai do Próprio e entra no Retirado (da pessoa da nota)');
  assert.equal(efeitoNoEstoque({ codigo: '32', tipo: 'S' }), 'não mexe no estoque');
  assert.match(efeitoNoEstoque({ codigo: '16', naturezaTransferencia: '17', empresaTransferencia: '1' }), /segunda nota.*empresa 1/);
  assert.deepEqual([cfopDaNatureza(COMPRA, true, true), cfopDaNatureza(COMPRA, false, true), cfopDaNatureza(undefined, true)], ['1.403', '2.102', '']);
  assert.deepEqual([formasDaNatureza(COMPRA), formasDaNatureza(CONSUMO).length], [['4'], 5]);
  const f = comNatureza({ ...formNotaVazio(true), cab: { ...formNotaVazio(true).cab, mensagem: 'digitada' } }, { codigo: '10', tipo: 'S', serie: 'SE', mensagemNotaFiscal: 'da natureza' }, undefined);
  assert.deepEqual([f.cab.modelo, f.cab.serie, f.cab.mensagem], ['NFS', 'SE', 'digitada']);
});

test('from the pedido, the load or another note', () => {
  const p: PedidoErp = {
    codigo: '882', numero: '1500', tipo: 'V', status: '0', situacao: 'normal', data: '2026-12-01', empresa: '1', cliente: '7', centro: '6', subcentro: '111', natureza: '23',
    itens: [{ item: 1, produto: '100', quantidade: 8, valorUnitario: 10, desconto: 4, valorTotal: 76, faturado: 3 }, { item: 2, produto: '101', quantidade: 1, valorUnitario: 5, valorTotal: 5, faturado: 1 }],
  };
  const vazia = formNotaVazio(true);
  const f = form(formDoPedido(vazia, p, PESSOAS));
  assert.deepEqual(f.itens.map((i) => [i.produto, i.quantidade, i.valorUnitario, i.pedido]), [['100', '5', '9,5', { codigo: '882', item: 1 }]]);
  assert.deepEqual([f.cab.pessoa, f.rateio[0].centro, f.rateio[0].subcentro], ['7 - Pessoa 7', '6', '111']);
  assert.match(String(formDoPedido(vazia, { ...p, tipo: 'C' }, PESSOAS)), /de compra/);
  assert.match(String(formDoPedido(vazia, { ...p, itens: [p.itens![1]] }, PESSOAS)), /todo faturado/);
  const carga = { codigo: '50', data: '2026-12-10', status: 'finalizada' as const, empresa: '3', placa: 'ABC1D23', itens: [
    { pedido: '882', item: 1, produto: '100', quantidade: 2, fase: '1' }, { pedido: '882', item: 1, produto: '100', quantidade: 1, fase: '2' }, { pedido: '882', item: 2, produto: '101', quantidade: 1, nota: '9' }, { pedido: '883', item: 1, produto: '100', quantidade: 1 },
  ] };
  const c = form(formDaExpedicao(vazia, carga, [p, { ...p, codigo: '883', cliente: '8' }], PESSOAS));
  assert.deepEqual([c.itens.map((i) => i.quantidade), c.cab.empresa, c.cab.expedicao, c.cab.placa], [['3'], '3', '50', 'ABC1D23']);
  assert.match(String(formDaExpedicao(vazia, { ...carga, itens: [] }, [], PESSOAS)), /não tem item sem nota/);
  const copia = formDaNota(nota({ emissaoPropria: true, pessoa: '7', natureza: '22', modelo: 'GER', itens: [{ item: 1, produto: '100', quantidade: 2, valorTotal: 9, pedido: { codigo: '882', item: 1 } }], rateio: [{ centro: '5', subcentro: '', valor: 9 }] }), PESSOAS);
  assert.deepEqual([copia.itens[0].valorUnitario, copia.itens[0].pedido, copia.cab.numero, copia.rateio[0].valor], ['4,5', undefined, '', '']);
});

test('contagens: soma os produtos, usa o preço de venda, e recusa empresas diferentes, vazia e mais de 200 produtos', () => {
  const c = (codigo: string, empresa: string, itens: Array<{ produto: string; quantidade?: number }>) => ({ codigo, empresa, data: '2026-03-01', tipoEstoque: '1', itens });
  const precos = new Map([['7', { preco: 12.5 }], ['8', { preco: 0 }]]);
  const x = formDasContagens(formNotaVazio(true), [c('1', '3', [{ produto: '7', quantidade: 2 }, { produto: '8', quantidade: 1.5 }]), c('2', '3', [{ produto: '7', quantidade: 3 }, { produto: '9', quantidade: 0 }])], precos);
  assert.ok(typeof x !== 'string');
  assert.equal(x.cab.empresa, '3');
  assert.deepEqual(x.itens.map((i) => [i.produto, i.quantidade, i.valorUnitario]), [['7', '5', '12,5'], ['8', '1,5', '']]);
  assert.match(String(formDasContagens(formNotaVazio(true), [c('1', '1', []), c('2', '3', [])], precos)), /empresas diferentes/);
  assert.match(String(formDasContagens(formNotaVazio(true), [c('1', '1', [{ produto: '7' }])], precos)), /não têm produto/);
  const muitos = Array.from({ length: 201 }, (_, i) => ({ produto: String(i), quantidade: 1 }));
  assert.match(String(formDasContagens(formNotaVazio(true), [c('1', '1', muitos)], precos)), /201 produtos/);
});
