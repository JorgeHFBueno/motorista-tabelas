import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NotaErp } from '../src/features/erp/notas/notasRegras';
import type { EntradaPessoa, PessoaErp } from '../src/features/erp/pessoas/pessoasRegras';
import type { EntradaProducao } from '../src/features/erp/producao/producaoRegras';
import type { EntradaProduto } from '../src/features/erp/produtos/produtosRegras';
import { cargaParaGravar, carteiraDaCarga, formDaCarga, pedidosParaCarga } from '../src/features/erp/pedidos/expedicoesForm';
import {
  doNumero, encerra, FILTRO_EXPEDICOES_ERP, FILTRO_PEDIDOS_ERP, filtrarExpedicoesErp, filtrarPedidosErp, levaDoPedido, nomeDaFase, nomeEm, nomesDoCatalogo, painelPedidosErp,
  partesDoItem, passaPessoa, porPedido, statusEmOrdem, statusEncerrados, totaisDoPedido, totalDaCarga, type EntradaExpedicao, type EntradaPedido, type ExpedicaoErp,
  type PedidoErp,
} from '../src/features/erp/pedidos/pedidosErp';
import { formDoPedido, formVazio, paraGravar, semOpPorItem, totaisDoForm, totalDoItem, type ItemForm } from '../src/features/erp/pedidos/pedidosForm';
import { relatorioComercial, RELATORIOS_COMERCIAL } from '../src/features/erp/pedidos/relatoriosComercial';
import {
  avisoComissoes, linhasDaCarteira, linhasDeCanhotos, linhasDeExpedicoes, linhasDePedidos, numerosDigitados, pedidosDaCarteira, pedidosDoRelatorio, type CadastrosComercial,
} from '../src/features/erp/pedidos/relatoriosComercialRegras';

// Pedidos e Expedição do ERP com dados reais (The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md): os filtros, o painel, a ficha e as
// contas dos relatórios, sobre documentos no formato da limpeza (campo ausente = vazio ou zero).

const pessoa = (codigo: string, nome: string, extra: Partial<EntradaPessoa> = {}): EntradaPessoa => ({
  codigo, nome, fantasia: '', tipo: 'J', documento: '', cidade: 'Venâncio Aires', uf: 'RS', telefone: '', cliente: true, fornecedor: false, transportador: false, ativo: true, ...extra,
});
const produto = (codigo: string, descricao: string, grupo: string, marca = ''): EntradaProduto => ({
  codigo, descricao, reduzida: '', referencia: '', ncm: '', unidade: 'UN', grupo, marca, tipo: 'peca', ativo: true, custo: 0, preco: 0, estoque: 0,
} as EntradaProduto);
const PESSOAS = new Map([pessoa('7', 'Construtora Água Viva', { fantasia: 'AGUA VIVA' }), pessoa('8', 'João da Silva', { uf: 'SC', cidade: 'Chapecó' }), pessoa('90', 'Transportes Modelo')].map((p) => [p.codigo, p]));
const PRODUTOS = new Map([produto('100', 'PILAR 30X30', '22'), produto('200', 'VIGA PROTENDIDA', '21', 'NOBRE'), produto('300', 'LAJE ALVEOLAR', '23')].map((p) => [p.codigo, p]));
const GRUPOS = [{ codigo: '20', descricao: 'PRÉ-FABRICADOS', pai: '' }, { codigo: '21', descricao: 'VIGAS', pai: '20' }, { codigo: '22', descricao: 'PILARES', pai: '20' }];
// Os nomes são os do Elevor; o Aberto e o Finalizado ficam com códigos quaisquer, e um deles é o 0.
const STATUS = [
  { codigo: '0', descricao: '02-Aberto', mostrarPainel: 'true' }, { codigo: '1', descricao: '01-Orçamento', mostrarPainel: 'true' }, { codigo: '2', descricao: 'Finalizado', mostrarPainel: 'true' },
  { codigo: '9', descricao: '14 - CONTRATO ASSINADO', mostrarPainel: 'true' }, { codigo: '5', descricao: '09-Liberado Faturamento', mostrarPainel: 'true' },
  { codigo: '6', descricao: 'Proposta Enviada', mostrarPainel: 'false' }, { codigo: '7', descricao: 'Apresentação', mostrarPainel: 'true' },
];
const entrada = (codigo: string, extra: Partial<EntradaPedido> = {}): EntradaPedido => ({
  codigo, numero: codigo, tipo: 'V', empresa: '1', status: '0', situacao: 'normal', data: '2026-03-10', dataEntrega: '', cliente: '7', nomeCliente: 'Construtora Água Viva', vendedor: '2',
  centro: '1', subcentro: '', valor: 100, pendente: 1, produtos: ['100'], ...extra,
});
const INDICE = [
  entrada('50', { numero: '40', data: '2026-03-16', centro: '4', subcentro: '12', produtos: ['200'] }), entrada('41', { status: '2', pendente: 0 }),
  entrada('40', { numero: '39', cliente: '8', nomeCliente: 'João da Silva', status: '1', data: '2026-02-01' }), entrada('30', { situacao: 'cancelado' }),
  entrada('20', { pendente: 0, produtos: [] }), entrada('10', { tipo: 'C', dataEntrega: '2026-03-20' }),
];
const CARGAS: EntradaExpedicao[] = [
  { codigo: '901', data: '2026-03-12', empresa: '1', status: 'aberta', placa: 'ABC-1D23', transportador: '90', pedidos: ['50'], quantidade: 3 },
  { codigo: '900', data: '2026-03-01', empresa: '2', status: 'finalizada', placa: '', transportador: '', pedidos: ['41', '50'], quantidade: 7 },
];
const CADASTROS = { pessoas: PESSOAS, produtos: PRODUTOS, grupos: GRUPOS, cargasPorPedido: porPedido(CARGAS) };
const achar = (f: Partial<typeof FILTRO_PEDIDOS_ERP>) => filtrarPedidosErp(INDICE, { ...FILTRO_PEDIDOS_ERP, ...f }, CADASTROS).map((p) => p.codigo);
const todos = { tipo: '', situacao: '', opcao: '' };

test('Consulta de Pedidos: opens on open sales; number first, then the Elevor code; client, product, group, load and period', () => {
  assert.deepEqual(achar({}), ['50', '40']);
  assert.deepEqual(achar({ opcao: 'entregues' }), ['41'], 'an order without items is not delivered');
  assert.deepEqual(achar({ ...todos, numero: '40' }), ['50'], 'the number wins over the code');
  assert.deepEqual(achar({ ...todos, numero: ' 30 ' }), ['30']);
  assert.deepEqual(achar({ ...todos, numero: '50' }), ['50'], 'no order has number 50: the code');
  assert.deepEqual(achar({ ...todos, status: '0' }), ['50', '30', '20', '10'], 'status 0 is a status, not empty');
  assert.deepEqual(achar({ cliente: 'joao' }), ['40']);
  assert.deepEqual(achar({ cliente: '7 - Construtora Água Viva' }), ['50']);
  assert.deepEqual(achar({ uf: 'SC', cidade: 'chapeco' }), ['40']);
  assert.deepEqual(achar({ produto: 'viga' }), ['50']);
  assert.deepEqual(achar({ grupo: '20' }), ['50', '40'], 'a group brings the ones inside it');
  assert.deepEqual(achar({ grupo: '21' }), ['50']);
  assert.deepEqual(achar({ ...todos, expedicao: '900' }), ['50', '41']);
  assert.deepEqual(achar({ transportador: '90' }), ['50']);
  assert.deepEqual(achar({ subcentro: '12', centro: '4' }), ['50']);
  assert.deepEqual(achar({ de: '2026-03-01', ate: '2026-03-31' }), ['50']);
  assert.deepEqual(achar({ ...todos, periodo: 'entrega', de: '2026-03-01' }), ['10'], 'without a delivery date, out of the period');
  assert.equal(doNumero(INDICE, '')(INDICE[0]), true);
  assert.equal(passaPessoa('agua viva', '7', undefined, 'Construtora Água Viva'), true, 'the index name covers a missing person');
});

test('Painel: columns follow the process number, without the finished status; cards are the orders not cancelled', () => {
  assert.deepEqual(statusEmOrdem(STATUS).map((s) => s.descricao).slice(0, 4), ['01-Orçamento', '02-Aberto', '09-Liberado Faturamento', '14 - CONTRATO ASSINADO']);
  assert.deepEqual([...statusEncerrados(STATUS)], ['2']);
  assert.equal(encerra('10 - Finalizado'), true);
  assert.equal(encerra('09-Liberado Faturamento'), false);
  const colunas = painelPedidosErp(INDICE, STATUS, { empresa: '', vendedor: '', centro: '' }, '2026-03-18');
  assert.deepEqual(colunas.map((c) => c.codigo), ['1', '0', '5', '9', '7']);
  assert.deepEqual(colunas[1].cartoes.map((c) => [c.pedido.codigo, c.dias]), [['50', 2], ['20', 8], ['10', 8]]);
  assert.deepEqual(painelPedidosErp(INDICE, STATUS, { empresa: '', vendedor: '', centro: '4' }, '2026-03-18').flatMap((c) => c.cartoes.map((x) => x.pedido.codigo)), ['50']);
});

const carga = (codigo: string, status: ExpedicaoErp['status'], itens: ExpedicaoErp['itens'], extra: Partial<ExpedicaoErp> = {}): ExpedicaoErp =>
  ({ codigo, data: '2026-03-12', status, empresa: '1', itens, pedidos: [...new Set((itens ?? []).map((i) => i.pedido))], ...extra });
const PEDIDO: PedidoErp = {
  codigo: '50', numero: '40', tipo: 'V', status: '0', situacao: 'normal', data: '2026-03-16', empresa: '1', cliente: '7', vendedor: '2', subcentro: '12', natureza: '23', valor: 1080,
  desconto: 20, frete: 100, observacoes: 'Entregar cedo', pagamentos: [{ forma: '4', valor: 540, vencimento: '2026-04-20', banco: '5' }, { forma: '4', valor: 540, vencimento: '2026-03-20' }],
  itens: [
    { item: 1, produto: '100', quantidade: 10, valorUnitario: 80, valorTotal: 800, entregue: 6, faturado: 6, fases: [{ fase: '8', quantidade: 5 }, { fase: '2', quantidade: 5 }] },
    { item: 2, produto: '200', quantidade: 2, valorUnitario: 100, valorTotal: 200, entregue: 2 },
  ],
};

test('Pedido: totals close with the value, and the fases take the delivery from the finished loads', () => {
  assert.deepEqual(totaisDoPedido(PEDIDO), { produtos: 1000, desconto: 20, frete: 100, acrescimo: 0, total: 1080 });
  assert.deepEqual(totaisDoPedido({}), { produtos: 0, desconto: 0, frete: 0, acrescimo: 0, total: 0 });
  const cargas = [
    carga('900', 'finalizada', [{ pedido: '50', item: 1, produto: '100', quantidade: 4, fase: '2' }, { pedido: '50', item: 1, produto: '100', quantidade: 2 }, { pedido: '99', item: 1, produto: '100', quantidade: 9, fase: '8' }]),
    carga('901', 'aberta', [{ pedido: '50', item: 1, produto: '100', quantidade: 3, fase: '8' }]),
  ];
  const partes = partesDoItem('50', PEDIDO.itens![0], cargas);
  assert.deepEqual(partes.map((x) => [x.fase?.fase, x.entregue, x.emCarga, x.falta]), [['8', 2, 3, 3], ['2', 4, 0, 1]]);
  assert.equal(partes.reduce((s, x) => s + x.entregue, 0), 6, 'the fases add up to what the item delivered');
  assert.deepEqual(partesDoItem('50', PEDIDO.itens![0], []).map((x) => x.entregue), [5, 1], 'without loads, in the order of the fases');
  assert.deepEqual(partesDoItem('50', PEDIDO.itens![1], cargas), [{ fase: null, quantidade: 2, entregue: 2, emCarga: 0, falta: 0 }]);
  assert.deepEqual(levaDoPedido(cargas[0], '50'), { itens: 2, quantidade: 6 });
  assert.equal(totalDaCarga(cargas[0]), 15);
  assert.equal(nomeDaFase({ pavimento: '1', fase: '8' }, new Map([['1', 'TÉRREO'], ['8', 'PILARES']])), 'TÉRREO / PILARES');
  assert.equal(nomeEm(nomesDoCatalogo([{ codigo: '2', nome: 'Ana' }]), '2'), 'Ana');
  assert.equal(nomeEm(new Map(), '77'), '77', 'a code without a register still shows');
});

test('Expedição: the portfolio offers what is still to deliver, and the form gives back what it read', () => {
  const cargas = [
    carga('900', 'finalizada', [{ pedido: '50', item: 1, produto: '100', quantidade: 4, fase: '2' }, { pedido: '50', item: 1, produto: '100', quantidade: 2, fase: '8' }]),
    carga('901', 'aberta', [{ pedido: '50', item: 1, produto: '100', quantidade: 2, fase: '8' }]),
  ];
  assert.deepEqual(carteiraDaCarga([PEDIDO], cargas).map((l) => [l.chave, l.quantidade, l.entregue, l.emCarga, l.pendente]), [['50|1||8|', 5, 2, 2, 1], ['50|1||2|', 5, 4, 0, 1]], 'item 2 is delivered');
  const resto = { ...PEDIDO, itens: [{ ...PEDIDO.itens![0], quantidade: 13, entregue: 0 }] };
  assert.deepEqual(carteiraDaCarga([resto], []).map((l) => [l.fase, l.pendente]), [['8', 5], ['2', 5], ['', 3]], 'what the fases do not cover goes without a fase');

  const entrada = (x: Partial<EntradaPedido>) => ({ codigo: '50', numero: '40', tipo: 'V', situacao: 'normal', status: '0', empresa: '1', pendente: 4, nomeCliente: 'João Silva', subcentro: '12', ...x }) as EntradaPedido;
  const indice = [entrada({}), entrada({ codigo: '51', numero: '50', empresa: '2' }), entrada({ codigo: '52', status: '9' }), entrada({ codigo: '53', tipo: 'C' }), entrada({ codigo: '54', situacao: 'cancelado' }), entrada({ codigo: '55', pendente: 0 })];
  const achar = (f: object) => pedidosParaCarga(indice, { empresa: '', pedido: '', cliente: '', obra: '', ...f }, [{ codigo: '9', naoPermiteExpedicao: 'true' }], new Map([['12', 'Obra Centro']])).map((p) => p.codigo);
  assert.deepEqual([achar({}), achar({ pedido: '50' }), achar({ empresa: '1' }), achar({ cliente: 'joao' }), achar({ obra: 'centro' }), achar({ obra: 'norte' })], [['50', '51'], ['51'], ['50'], ['50', '51'], ['50', '51'], []]);

  const x = carga('901', 'aberta', [{ pedido: '50', item: 1, produto: '100', quantidade: 2.5, fase: '8', nota: '7' }], { transportador: '90', placa: 'ABC1D23', modalidadeFrete: '1' });
  const f = formDaCarga(x);
  const g = cargaParaGravar(f, '901') as Record<string, unknown>;
  assert.deepEqual([g.codigo, g.transportador, g.itens], ['901', '90', [{ pedido: '50', item: 1, pavimento: '', fase: '8', subfase: '', quantidade: 2.5 }]]);
  assert.equal(cargaParaGravar({ ...f, itens: [] }), 'A expedição precisa de pelo menos um item.');
  assert.equal(cargaParaGravar({ ...f, itens: [{ ...f.itens[0], quantidade: 'x' }] }), 'Linha 1: informe a quantidade.');
  assert.equal(cargaParaGravar({ ...f, cab: { ...f.cab, empresa: '' } }), 'Escolha a empresa.');
  assert.match(String(cargaParaGravar({ ...f, cab: { ...f.cab, transportador: 'Trans' } })), /transportador da lista/);
});

test('Consulta de Expedições: opens on Aberto; order status, plate, carrier and period', () => {
  const pedidos = new Map(INDICE.map((p) => [p.codigo, p]));
  const cargas = (f: Partial<typeof FILTRO_EXPEDICOES_ERP>) => filtrarExpedicoesErp(CARGAS, { ...FILTRO_EXPEDICOES_ERP, ...f }, pedidos).map((x) => x.codigo);
  assert.deepEqual(cargas({}), ['901']);
  assert.deepEqual(cargas({ status: '' }), ['901', '900']);
  assert.deepEqual(cargas({ status: '', statusPedido: '2' }), ['900']);
  assert.deepEqual(cargas({ status: '', statusPedido: '0' }), ['901', '900']);
  assert.deepEqual(cargas({ status: '', identificacao: 'abc1d' }), ['901']);
  assert.deepEqual(cargas({ status: '', empresa: '2' }), ['900']);
  assert.deepEqual(cargas({ status: '', de: '2026-03-02' }), ['901']);
  assert.deepEqual(cargas({ status: '', numero: '900', transportador: '' }), ['900']);
});

const C: CadastrosComercial = {
  pessoas: PESSOAS, produtos: PRODUTOS, grupos: GRUPOS, vendedores: new Map([['2', 'Ana']]), status: nomesDoCatalogo(STATUS), subcentros: new Map([['12', 'OBRA CENTRO']]),
  fases: new Map([['8', 'PILARES'], ['2', 'VIGAS']]), naturezas: new Map([['23', { codigo: '23', vendaMercadorias: '1', compraMercadorias: '' }]]),
};

test('Relatório de Pedidos: order filters, one line per item, groups, synthetic totals and the optional columns', () => {
  const base = { tipo: 'V', situacao: 'normal', faturamento: 'geral', tipo_analise: 'analitica', quebra: 'cliente' };
  const passa = (f: Record<string, string>) => pedidosDoRelatorio([PEDIDO], { ...base, ...f }, C).length === 1;
  assert.ok(passa({}));
  assert.ok(passa({ faturamento: 'faturados' }) && !passa({ faturamento: 'pendentes' }));
  assert.ok(passa({ banco: '5' }) && !passa({ banco: '6' }));
  assert.ok(passa({ vendas: 'true' }) && !passa({ compras: 'true' }) && passa({ compras: 'true', vendas: 'true' }));
  assert.ok(passa({ cliente: 'água' }) && !passa({ cliente: '8' }) && !passa({ tipo: 'C' }) && !passa({ uf: 'SC' }));
  const ops = porPedido([{ codigo: '70', produto: '100', situacao: 'normal', pedidos: ['50'] }, { codigo: '71', produto: '100', situacao: 'cancelada', pedidos: ['50'] }] as EntradaProducao[]);
  const linhas = linhasDePedidos([PEDIDO], base, C, { ops, notas: new Map([['50', ['4525/1']]]) });
  assert.deepEqual(linhas.map((l) => [l.grupo, l.produto, l.saldo, l.valor_saldo]), [['Construtora Água Viva', '100 - PILAR 30X30', 4, 320], ['Construtora Água Viva', '200 - VIGA PROTENDIDA', 0, 0]]);
  assert.deepEqual([linhas[0].producao, linhas[1].producao, linhas[0].notas, linhas[0].vencimentos], ['70', '', '4525/1', '20/03/2026, 20/04/2026']);
  assert.equal(linhasDePedidos([PEDIDO], { ...base, sem_frete: 'true' }, C)[0].total_pedido, 980);
  assert.deepEqual(linhasDePedidos([PEDIDO], { ...base, quebra: 'obra', agrupar_vendedor: 'true', opcao: 'pendentes' }, C).map((l) => l.grupo), ['Ana / OBRA CENTRO']);
  assert.deepEqual(linhasDePedidos([PEDIDO], { ...base, marca: 'nobre' }, C).map((l) => l.item), [2]);
  const [s] = linhasDePedidos([PEDIDO], { ...base, tipo_analise: 'sintetica' }, C);
  assert.deepEqual([s.item_grupo, s.quantidade, s.entregue, s.valor_total], ['Construtora Água Viva', 12, 8, 1000]);
  const outro: PedidoErp = { ...PEDIDO, codigo: '51', numero: '41', dataEntrega: '2026-02-20' };
  assert.deepEqual(linhasDePedidos([{ ...PEDIDO, dataEntrega: '2026-03-05' }, outro], { ...base, quebra: 'entrega' }, C).map((l) => l.grupo), ['20/02/2026', '20/02/2026', '05/03/2026', '05/03/2026']);
});

test('Carteira a Entregar: open sales out of the finished status, by obra and fase, with the open loads', () => {
  const abertos = (f: Record<string, string>) => pedidosDaCarteira([...INDICE, entrada('60', { status: '2' })], f, statusEncerrados(STATUS), PESSOAS).map((p) => p.codigo);
  assert.deepEqual(abertos({}), ['50', '40']);
  assert.deepEqual(abertos({ status: '1' }), ['40']);
  const linhas = linhasDaCarteira([PEDIDO], [carga('901', 'aberta', [{ pedido: '50', item: 1, produto: '100', quantidade: 3, fase: '2' }])], {}, C);
  assert.deepEqual(linhas.map((l) => [l.obra, l.fase, l.entregue, l.em_carga, l.falta]), [['OBRA CENTRO', 'VIGAS', 1, 3, 4]]);
  assert.equal(linhasDaCarteira([PEDIDO], [], { ate: '2026-12-31' }, C).length, 0, 'without a delivery date, out of "Entrega até"');
  assert.equal(linhasDaCarteira([{ ...PEDIDO, subcentro: undefined }], [], {}, C)[0].obra, '(sem obra) Construtora Água Viva');
});

test('Expedições and Canhotos: names from the registers, the carrier from the load when the note has none', () => {
  const pedidos = new Map(INDICE.map((p) => [p.codigo, p]));
  const cargas = [carga('901', 'aberta', [{ pedido: '50', item: 1, produto: '100', quantidade: 3 }], { transportador: '90' }), carga('900', 'finalizada', [{ pedido: '41', item: 1, produto: '100', quantidade: 7 }], { data: '2026-03-01' })];
  assert.deepEqual(linhasDeExpedicoes(cargas, {}, C, pedidos).map((l) => [l.numero, l.pedidos, l.obras, l.transportador, l.quantidade]), [['900', '41', '', '', 7], ['901', '40', 'OBRA CENTRO', 'Transportes Modelo', 3]]);
  assert.deepEqual(linhasDeExpedicoes(cargas, { transportador: 'modelo' }, C, pedidos).map((l) => l.numero), ['901']);

  const nota = (codigo: string, extra: Partial<NotaErp> = {}): NotaErp => ({ codigo, numero: codigo, tipo: 'S', situacao: 'normal', emissao: '2026-03-10', pessoa: '7', empresa: '1', valorTotal: 10, ...extra });
  const notas = [nota('1', { pedidos: ['50'] }), nota('2', { situacao: 'cancelada' }), nota('3', { tipo: 'E', pessoa: '8' }), nota('4', { natureza: '23', transporte: { nome: 'O PRÓPRIO' } })];
  const canhotos = (f: Record<string, string>) => linhasDeCanhotos(notas, f, C, porPedido(CARGAS));
  assert.deepEqual(canhotos({ agrupar: 'true' }).map((l) => [l.id, l.grupo_transportador]), [['3', '(sem transportador)'], ['4', 'O PRÓPRIO'], ['1', 'Transportes Modelo']]);
  assert.deepEqual(canhotos({ vendas: 'true' }).map((l) => l.id), ['1', '4']);
  assert.deepEqual(canhotos({ compras: 'true' }).map((l) => l.id), ['3']);
  assert.deepEqual(canhotos({ transportador: '90' }).map((l) => l.id), ['1']);
  const enderecos = new Map([['8', { endereco: 'RUA A', numero: '10', complemento: '', bairro: 'CENTRO', cep: '95800000' } as PessoaErp]]);
  const [etiqueta] = linhasDeCanhotos([notas[2]], {}, C, new Map(), enderecos);
  assert.deepEqual([etiqueta.pessoa, etiqueta.endereco, etiqueta.cidade], ['João da Silva (8)', 'RUA A, 10', 'Chapecó / SC']);
  assert.deepEqual(numerosDigitados('4525, 4526;x 10'), ['4525', '4526', '10']);
});

test('Reports read the real data on Gerar and open inside the backup; Comissões says why it is empty', () => {
  for (const r of RELATORIOS_COMERCIAL) {
    assert.ok(r.carregar && !r.gerar, r.id);
    assert.ok(!r.filtros.some((f) => ['empresa', 'grupo', 'categoria', 'marca', 'produto', 'fornecedor', 'pessoa'].includes(f.tipo)), `${r.id}: a filter would list the samples`);
    for (const f of r.filtros) if (f.par) assert.ok(r.filtros.some((x) => x.nome === f.par), `${r.id}: ${f.par}`);
  }
  assert.equal(relatorioComercial('pedidos')!.filtros.find((f) => f.nome === 'de')!.padrao, '2026-03-01');
  assert.match(avisoComissoes([{ codigo: '1', comissao: '0' }, { codigo: '2', comissao: '' }]), /^Não há comissão/);
  assert.match(avisoComissoes([{ codigo: '1', comissao: '2,5' }]), /^1 vendedor/);
});

const GRAVADO = {
  codigo: '882', numero: '882', tipo: 'V', status: '0', situacao: 'normal', data: '2026-02-10', dataEntrega: '2026-04-01', dataSaida: '2026-04-02', empresa: '1', cliente: '7', valor: 33.01, desconto: 2, frete: 5,
  itens: [
    { item: 1, produto: '100', quantidade: 1234.5, valorUnitario: 0.013371, valorTotal: 20.01, desconto: 0, entregue: 4, faturado: 0, dataEntrega: '2026-04-01', fases: [{ pavimento: '', fase: '8', subfase: '', quantidade: 10, entregue: 4 }] },
    { item: 3, produto: '200', quantidade: 5, valorUnitario: 2, valorTotal: 10, desconto: 0, entregue: 0, faturado: 0 },
  ],
  pagamentos: [{ forma: '4', valor: 20, titulo: '70' }, { forma: '6', valor: 3 }, { forma: '1', valor: 10, vencimento: '2026-05-01' }],
} as unknown as PedidoErp;

test('Pedido form: the record goes to the fields and back without changing; surcharge derived; the imported total stays while the price does', () => {
  const f = formDoPedido(GRAVADO);
  assert.deepEqual([f.cab.desconto, f.cab.frete, f.cab.acrescimo, f.itens[0].quantidade, f.itens[0].valorUnitario], ['2', '5', '', '1234,5', '0,013371']);
  assert.deepEqual(totaisDoForm(f), { produtos: 30.01, total: 33.01, pagamentos: 33 });
  assert.equal(totalDoItem(f.itens[0]), 20.01, 'the Elevor rounding');
  assert.equal(totalDoItem({ ...f.itens[0], quantidade: '1000' }), 13.37);
  assert.deepEqual(f.pagamentos.map((g) => [g.linha, g.presa]), [[0, true], [1, false], [2, false]]);
  const d = paraGravar(f, '882') as { codigo: string; cliente: string; itens: Array<Record<string, unknown>>; pagamentos: Array<Record<string, unknown>> };
  assert.deepEqual([d.codigo, d.cliente, d.itens[0].item, d.itens[0].quantidade, d.itens[1].item, d.pagamentos[2].linha], ['882', '7', 1, 1234.5, 3, 2]);
  assert.deepEqual(d.itens[0].fases, [{ pavimento: '', fase: '8', subfase: '', quantidade: 10 }]);
});

test('Pedido form: the copy is a new pedido, without deliveries, delivery dates, credits or links; invalid numbers are named', () => {
  const f = formDoPedido(GRAVADO, true);
  assert.deepEqual([f.cab.dataEntrega, f.cab.dataSaida, f.itens[0].item, f.itens[0].entregue, f.itens[0].dataEntrega, f.itens[0].fases[0].entregue], ['', '', undefined, 0, '', 0]);
  assert.deepEqual(f.pagamentos.map((g) => [g.linha, g.forma, g.presa, g.vencimento]), [[undefined, '4', false, ''], [undefined, '1', false, '']]);
  assert.notEqual(f.cab.data, GRAVADO.data);
  assert.ok(!('codigo' in (paraGravar(f) as object)));
  const item = (x: Partial<ItemForm>) => ({ ...formVazio('1', '0'), itens: [{ ...f.itens[0], ...x }] });
  assert.equal(totalDoItem(item({ quantidade: '3', valorUnitario: '10,555', desconto: '0,67' }).itens[0]), 31, 'rounds like the Function');
  assert.equal(paraGravar(item({ quantidade: 'x' })), 'Item 1: quantidade inválida.');
  assert.equal(paraGravar(item({ fases: [{ pavimento: '', fase: '8', subfase: '', quantidade: 'x', entregue: 0 }] })), 'Item 1, fase 1: quantidade inválida.');
  assert.equal(paraGravar({ ...f, cab: { ...f.cab, frete: 'abc' } }), 'Valor Frete: número inválido.');
});

test('Gerar OPs: what is still without an OP; one OP for two items is split in order; the cancelled one does not count', () => {
  const op = (quantidade: number, itens: number[], situacao = 'normal') => ({ situacao, quantidade, pedidos: itens.map((item) => ({ pedido: '882', item })) }) as Parameters<typeof semOpPorItem>[2][number];
  const itens = [{ item: 1, quantidade: 4 }, { item: 2, quantidade: 6 }] as Parameters<typeof semOpPorItem>[1];
  const falta = (...ops: ReturnType<typeof op>[]) => [...semOpPorItem('882', itens, ops).values()];
  assert.deepEqual(falta(), [4, 6]);
  assert.deepEqual(falta(op(7, [1, 2])), [0, 3]);
  assert.deepEqual(falta(op(3, [1], 'cancelada'), op(9, [2])), [4, 0]);
  assert.deepEqual([...semOpPorItem('883', itens, [op(7, [1, 2])]).values()], [4, 6]);
});
