import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buscaDasNotas, cargasDaNota, codigoDaPessoa, dataHora, emTransito, entregueEm, estoquesDoItem, FILTRO_ENTREGAS_REAL, FILTRO_NOTAS, filtrarEntregas, filtrarNotas,
  impostosDaNota, impostosDoItem, linhasEmTransito, notasLigadas, ordenarNotas, quantidadeDaNota, retencoesDaNota, rotuloModelo, transportadoresDaNota, valoresDoXml,
  type CadastrosNotas, type CargaErp, type EntradaExpedicao, type NotaErp,
} from '../src/features/erp/notas/notasRegras';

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
