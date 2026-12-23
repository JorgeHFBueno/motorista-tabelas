import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIA_DOS_DADOS } from '../src/features/erp/diaDosDados';
import type { EntradaEstoque } from '../src/features/erp/leituraErp';
import type { EntradaPessoa } from '../src/features/erp/pessoas/pessoasRegras';
import type { EntradaProduto } from '../src/features/erp/produtos/produtosRegras';
import {
  blocosDoKardex, chaveDaPosicao, compararContagem, filtrarContagens, filtroDeProdutos, FILTROS_KARDEX, linhasConferencia, linkDaOrigem, mesesAntes,
  movimentoDe, nomesDeEmpresas, origemDoMovimento, posicaoNaData, problemaDoKardex, produtosDoTexto, resolverProduto, rotuloDaChave, saldoAntes, statusDaContagem,
  type ContagemErp, type FiltrosConferencia, type MovimentoKardex,
} from '../src/features/erp/estoques/estoquesRegras';
import { opcoesDoFiltro, padraoDoFiltro, RELATORIOS_ESTOQUE } from '../src/features/erp/estoques/relatoriosEstoque';
import {
  relAcertos, relCurvaAbc, relGiro, relKardex, relNotas, relPosicao, relSemGiro, type ContextoEstoque, type NotaRel,
} from '../src/features/erp/estoques/relatoriosEstoqueRegras';

// Estoques do ERP com dados reais (The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md). Os documentos abaixo são inventados.

const produto = (codigo: string, descricao: string, resto: Partial<EntradaProduto> = {}): EntradaProduto => ({
  codigo, descricao, reduzida: '', referencia: '', ncm: '', unidade: 'UN', grupo: '2', marca: '', tipo: 'insumo', ativo: true, custo: 0, preco: 0, estoque: 0, ...resto,
});
const PRODUTOS = [
  produto('10006', 'CIMENTO CP V', { unidade: 'KG', marca: 'VOTORAN' }), produto('10014', 'AREIA MÉDIA', { grupo: '3' }), produto('10022', 'FILTRO DE ÓLEO', { grupo: '9', tipo: 'uso_consumo' }),
  produto('10030', 'FRETE', { tipo: 'servico' }), produto('10049', 'VIGA ANTIGA', { ativo: false, tipo: 'peca', grupo: '9' }),
];
const GRUPOS = [{ codigo: '1', descricao: 'MATÉRIA-PRIMA', pai: '' }, { codigo: '2', descricao: 'CIMENTOS', pai: '1' }, { codigo: '3', descricao: 'AGREGADOS', pai: '1' }, { codigo: '9', descricao: 'OUTROS', pai: '' }];
const CAMINHOS = new Map([['1', 'MATÉRIA-PRIMA'], ['2', 'MATÉRIA-PRIMA › CIMENTOS'], ['3', 'MATÉRIA-PRIMA › AGREGADOS'], ['9', 'OUTROS']]);
const pessoa = (codigo: string, nome: string, tipo: 'F' | 'J') => ({ codigo, nome, tipo }) as EntradaPessoa;
const ctx: ContextoEstoque = {
  produtos: new Map(PRODUTOS.map((p) => [p.codigo, p])), pessoas: new Map([['50', pessoa('50', 'Cliente Exemplo', 'J')], ['51', pessoa('51', 'Maria Exemplo', 'F')]]),
  empresas: new Map([['1', 'LEDUR'], ['3', 'OUTRA']]), grupos: GRUPOS, caminhos: CAMINHOS,
};
const mov = (seq: number, dia: string, tipo: 'E' | 'S', quantidade: number, saldoApos: number, resto: Partial<MovimentoKardex> = {}): MovimentoKardex => {
  const m = { codigo: String(seq), seq, empresa: '1', produto: '10006', tipoEstoque: '1', data: dia, tipo, quantidade, saldoApos, custoMedioApos: 2, ...resto };
  return { ...m, chave: `${m.produto}|${m.empresa}|${m.tipoEstoque}|${m.terceiro ?? ''}` };
};
const pos = (produtoCodigo: string, saldo: number, resto: Partial<EntradaEstoque> = {}): EntradaEstoque => ({
  produto: produtoCodigo, empresa: '1', tipo: '1', cliente: '', saldo, custo: 1, custoMedio: 2, minimo: 0, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '', ...resto,
});

test('os períodos abrem dentro do backup', () => {
  assert.deepEqual([FILTROS_KARDEX.de, FILTROS_KARDEX.ate], ['2025-03-18', '']);
  assert.equal(mesesAntes('2026-03-31', 1), '2026-02-28');
  assert.equal(mesesAntes('2026-01-15', -3), '2026-04-15');
  for (const def of RELATORIOS_ESTOQUE) {
    assert.ok(def.carregar, def.id);
    for (const f of def.filtros.filter((x) => x.tipo === 'data')) assert.ok(padraoDoFiltro(f) >= '2026-01-01' && padraoDoFiltro(f) <= DIA_DOS_DADOS, `${def.id}.${f.nome}`);
    // Nenhum filtro ligado tira as opções dos dados de exemplo.
    for (const f of def.filtros) assert.ok(!['empresa', 'grupo', 'marca', 'produto', 'categoria', 'fornecedor', 'pessoa'].includes(f.tipo), `${def.id}.${f.nome}`);
  }
  assert.deepEqual(opcoesDoFiltro({ nome: 't', rotulo: '', tipo: 'tipoEstoque' }).map((o) => o.valor), ['1', '2', '3']);
});

test('produto pelo texto: código, "código - descrição" ou parte da descrição sem acento', () => {
  assert.deepEqual(produtosDoTexto(PRODUTOS, '10014').map((p) => p.codigo), ['10014']);
  assert.deepEqual(produtosDoTexto(PRODUTOS, '10014 - AREIA MÉDIA').map((p) => p.codigo), ['10014']);
  assert.deepEqual(produtosDoTexto(PRODUTOS, 'oleo').map((p) => p.codigo), ['10022']);
  assert.deepEqual(produtosDoTexto(PRODUTOS, '  '), []);
  assert.equal(resolverProduto(PRODUTOS, 'xyz'), 'Produto não encontrado.');
  assert.match(String(resolverProduto(PRODUTOS, 'a')), /produtos têm esse texto/);
  const passa = filtroDeProdutos(ctx.produtos, GRUPOS, { grupo: '1' });
  assert.deepEqual(PRODUTOS.filter((p) => passa(p.codigo)).map((p) => p.codigo), ['10006', '10014', '10030']);
  assert.equal(filtroDeProdutos(ctx.produtos, GRUPOS, {})('fora'), true);
  assert.equal(filtroDeProdutos(ctx.produtos, GRUPOS, { marca: 'VOTORAN' })('fora'), false);
});

const MOVS = [
  mov(3, '2026-02-10', 'S', 30, 70, { origem: { tipo: 'producao', codigo: '77' } }),
  mov(1, '2026-01-05', 'E', 60, 100, { origem: { tipo: 'nota', codigo: '900', numero: '1234' }, pessoa: '50' }),
  mov(9, '2026-02-10', 'S', 5, 65, { origem: { tipo: 'contagem' }, observacao: 'Contagem 12' }),
  mov(4, '2026-02-01', 'E', 8, 8, { tipoEstoque: '3', terceiro: '50', origem: { tipo: 'nota', codigo: '901', numero: '1235' } }),
  mov(5, '2026-02-02', 'S', 4, -4, { empresa: '3', origem: { tipo: 'manual' } }),
];

test('Kardex: um bloco por chave, na ordem da data e do seq, com o saldo anterior e sem misturar saldos', () => {
  const blocos = blocosDoKardex(MOVS, {});
  assert.deepEqual(blocos.map((b) => b.chave), ['10006|1|1|', '10006|1|3|50', '10006|3|1|']);
  assert.deepEqual(blocos.map((b) => b.anterior), [40, 0, 0]);
  assert.deepEqual(blocos[0].movimentos.map((m) => m.seq), [1, 3, 9]);
  for (const b of blocos) {
    let saldo = b.anterior;
    for (const m of b.movimentos) { saldo += m.tipo === 'E' ? m.quantidade! : -m.quantidade!; assert.equal(saldo, m.saldoApos); }
  }
  // O filtro de Tipo esconde movimentos, mas o saldo anterior continua o do período.
  const acertos = blocosDoKardex(MOVS, { empresa: '1', tipoEstoque: '1', tipo: 'acerto' });
  assert.deepEqual(acertos.map((b) => [b.anterior, b.movimentos.length]), [[40, 1]]);
  assert.equal(rotuloDaChave(blocos[1], ctx), '10006 - CIMENTO CP V (KG) · LEDUR · Retirado · Cliente Exemplo');
});

test('Kardex: tipo, origem e link de cada movimento; quantidade e saldo ausentes valem zero', () => {
  const [op, nota, contagem, , manual] = MOVS;
  assert.deepEqual([op, nota, contagem, manual].map(movimentoDe), ['saida', 'entrada', 'acerto', 'saida']);
  assert.deepEqual([op, nota, contagem, manual].map(origemDoMovimento), ['Produção OP 77', 'Nota 1234', 'Contagem', 'Lançamento manual']);
  assert.deepEqual([op, nota, contagem, manual].map(linkDaOrigem), ['/erp/producoes/77', '/erp/notas/900', '', '']);
  assert.equal(saldoAntes({ ...op, quantidade: undefined, saldoApos: undefined }), 0);
});

test('Kardex sem produto: só até 3 meses', () => {
  assert.equal(problemaDoKardex({ ...FILTROS_KARDEX, produto: '10006' }), '');
  assert.match(problemaDoKardex(FILTROS_KARDEX), /até 3 meses/);
  assert.match(problemaDoKardex({ ...FILTROS_KARDEX, de: '' }), /até 3 meses/);
  assert.equal(problemaDoKardex({ ...FILTROS_KARDEX, de: '2025-12-18', ate: '2026-03-18' }), '');
  assert.match(problemaDoKardex({ ...FILTROS_KARDEX, produto: '10006', de: '2026-03-01', ate: '2026-02-01' }), /maior/);
});

const POSICAO = [
  pos('10006', 65, { ultimaEntrada: '2026-01-05', ultimaSaida: '2026-02-10', minimo: 100 }), pos('10006', -4, { empresa: '3', ultimaSaida: '2026-02-02' }),
  pos('10006', 8, { tipo: '3', cliente: '50' }), pos('10014', 10, { custoMedio: 5, ultimaSaida: '2025-06-01', maximo: 5 }), pos('10049', 3),
];

test('posição numa data: o saldo de antes do primeiro movimento posterior; a chave que hoje está zerada volta', () => {
  const zerada = mov(20, '2026-02-15', 'S', 7, 0, { produto: '10022' });
  const antes = posicaoNaData(POSICAO, [...MOVS, zerada], '1', '2026-01-31');
  const saldo = (chave: string) => antes.find((e) => chaveDaPosicao(e) === chave)?.saldo;
  assert.equal(saldo('10006|1|1|'), 100);
  assert.equal(saldo('10006|1|3|50'), 0);
  assert.equal(saldo('10014|1|1|'), 10);
  assert.equal(saldo('10022|1|1|'), 7);
  assert.ok(antes.every((e) => e.empresa === '1'));
  assert.deepEqual(antes[0].ultimaSaida, '');
  assert.deepEqual(antes[0].ultimaEntrada, '2026-01-05');
});

const FILTROS: FiltrosConferencia = {
  empresa: '', tipoEstoque: '1', grupo: '', marca: '', produto: '', qualquer: '', componente: '', codigo: '', referencia: '', descricao: '', descricao_reduzida: '', ncm: '',
  saldo: '', tipoProduto: '', abaixoMinimo: false, acimaMaximo: false, agrupamento: 'nenhum', situacao: 'ativos', ordem: 'descricao',
};
const conferir = (f: Partial<FiltrosConferencia>, usam: Set<string> | null = null) =>
  linhasConferencia(POSICAO, ctx.produtos, GRUPOS, CAMINHOS, { ...FILTROS, ...f }, usam).map((l) => `${l.produto}/${l.empresa}`);

test('Conferência: filtros, ordem e o Zerado com os produtos sem linha na posição', () => {
  assert.deepEqual(conferir({}), ['10014/1', '10006/1', '10006/3']);
  assert.deepEqual(conferir({ situacao: 'todos', ordem: 'codigo' }), ['10006/1', '10006/3', '10014/1', '10049/1']);
  assert.deepEqual(conferir({ grupo: '1', empresa: '1', agrupamento: 'grupo' }), ['10014/1', '10006/1']);
  assert.deepEqual(conferir({ saldo: 'negativo' }), ['10006/3']);
  assert.deepEqual(conferir({ abaixoMinimo: true }), ['10006/1']);
  assert.deepEqual(conferir({ acimaMaximo: true }), ['10014/1']);
  assert.deepEqual(conferir({ tipoEstoque: '3' }), ['10006/1']);
  assert.deepEqual(conferir({ qualquer: 'agregados' }), ['10014/1']);
  assert.deepEqual(conferir({}, new Set(['10014'])), ['10014/1']);
  // O serviço não entra no Zerado.
  assert.deepEqual(conferir({ saldo: 'zero' }), ['10022/']);
});

test('contagens: filtro, status sem interpretar o código e comparação com a posição atual', () => {
  const contagens: ContagemErp[] = [
    { codigo: '2', empresa: '1', data: '2024-05-10', status: '3', tipoEstoque: '1', usuarioElevor: '21', itens: [{ produto: '10006', quantidade: 60 }, { produto: '10006', quantidade: 5 }, { produto: '10014' }] },
    { codigo: '10', empresa: '3', data: '2025-01-10', status: '0', tipoEstoque: '1' },
  ];
  const f = { empresa: '', codigo: '', de: '', ate: '', usuario: '' };
  assert.deepEqual(filtrarContagens(contagens, f).map((c) => c.codigo), ['10', '2']);
  assert.deepEqual(filtrarContagens(contagens, { ...f, ate: '2024-12-31', usuario: '21' }).map((c) => c.codigo), ['2']);
  assert.equal(statusDaContagem('0'), 'Código 0 do Elevor');
  assert.deepEqual([statusDaContagem('0', '17'), statusDaContagem('0', '1000000'), statusDaContagem('3', '1000000')], ['Código 0 do Elevor', 'Aberto', 'Estoque Atualizado']);
  assert.deepEqual(compararContagem(contagens[0], POSICAO).map((l) => [l.produto, l.quantidade, l.sistema, l.diferenca]), [['10006', 65, 65, 0], ['10014', 0, 10, -10]]);
  assert.deepEqual(compararContagem(contagens[1], POSICAO), []);
});

test('relatório Posição: soma as empresas, médio pelos saldos positivos e negativo sem valor', () => {
  const linhas = relPosicao(POSICAO, ctx, { tipoEstoque: '1', saldo: '' });
  assert.deepEqual(linhas.map((l) => [l.grupo, l.codigo, l.saldo, l.valor]), [
    ['MATÉRIA-PRIMA › AGREGADOS', '10014', 10, 50], ['MATÉRIA-PRIMA › CIMENTOS', '10006', 61, 122], ['OUTROS', '10049', 3, 6]]);
  assert.deepEqual(relPosicao(POSICAO, ctx, { tipoEstoque: '1', empresa: '3', saldo: 'negativo' }).map((l) => l.valor), [0]);
  assert.deepEqual(relPosicao(POSICAO, ctx, { tipoEstoque: '1', saldo: 'zero' }).map((l) => l.codigo), ['10022']);
});

test('relatório Kardex: agrupa pela chave de saldo; Acertos: com sinal, e os saldos sem acerto no período', () => {
  const kardex = relKardex(MOVS, ctx, { tipoEstoque: '1', tipo: 'todas' });
  assert.deepEqual([...new Set(kardex.map((l) => l.produto))], ['10006 - CIMENTO CP V (KG) · LEDUR · Próprio', '10006 - CIMENTO CP V (KG) · OUTRA · Próprio']);
  assert.ok(kardex.every((l) => (l.entrada === null) !== (l.saida === null)));
  const link = RELATORIOS_ESTOQUE.find((r) => r.id === 'kardex')!.colunas.find((c) => c.nome === 'origem')!.link!;
  assert.deepEqual(kardex.map(link), ['/erp/notas/900', '/erp/producoes/77', '', '']);
  const acertos = MOVS.filter((m) => movimentoDe(m) === 'acerto');
  const f = { tipoEstoque: '1', tipo: 'acertos', de: '2026-02-01', ate: '2026-02-28' };
  assert.deepEqual(relAcertos(acertos, [], ctx, f).map((l) => [l.quantidade, l.valor, l.origem, l.motivo]), [[-5, -10, 'Contagem', 'Contagem 12']]);
  assert.deepEqual(relAcertos(acertos, [], ctx, { ...f, ate: '2026-02-05' }), []);
  const sem = relAcertos(acertos, POSICAO, ctx, { ...f, tipo: 'sem_acerto' });
  assert.deepEqual(sem.map((l) => [l.codigo, l.empresa]), [['10014', 'LEDUR'], ['10006', 'OUTRA'], ['10049', 'LEDUR']]);
  const antes = relAcertos(acertos, POSICAO, ctx, { ...f, tipo: 'sem_acerto', de: '2026-03-01', ate: '2026-03-18' });
  assert.equal(antes.find((l) => l.codigo === '10006' && l.empresa === 'LEDUR')?.ultimo_acerto, '2026-02-10');
});

test('Giro sem os acertos, e Sem Giro pela data da última saída', () => {
  const giro = relGiro(MOVS, POSICAO, ctx, { tipoEstoque: '1', empresa: '1', analise: 'giro', ordem: 'saidas' });
  assert.deepEqual(giro.map((l) => [l.codigo, l.entradas, l.saidas, l.saldo, l.giro]), [['10006', 60, 30, 65, 0.46]]);
  assert.equal(relGiro(MOVS, POSICAO, ctx, { tipoEstoque: '1', empresa: '1', analise: 'compras_vendas' })[0].saidas, 0);
  const f = { tipoEstoque: '1', de: '2026-01-01', estoque: 'positivo' };
  assert.deepEqual(relSemGiro(POSICAO, ctx, { ...f, tipo: 'sem' }).map((l) => l.codigo), ['10014', '10049']);
  assert.deepEqual(relSemGiro(POSICAO, ctx, { ...f, tipo: 'com' }).map((l) => l.codigo), ['10006']);
});

const NATUREZAS = new Map([['1', { codigo: '1', descricao: 'VENDA', vendaMercadorias: '1' }], ['2', { codigo: '2', descricao: 'COMPRA', compraMercadorias: '1' }], ['3', { codigo: '3', descricao: 'REMESSA' }]]);
const NOTAS: NotaRel[] = [
  { codigo: '900', numero: '10', serie: '1', tipo: 'S', emissao: '2026-02-02', empresa: '1', pessoa: '50', natureza: '1', valorTotal: 1000, valorProdutos: 1000,
    itens: [{ produto: '10006', quantidade: 8, valorUnitario: 100, valorTotal: 800 }, { produto: '10014', quantidade: 2, valorUnitario: 100, valorTotal: 200, valorIpi: 10 }] },
  { codigo: '901', numero: '9', tipo: 'S', emissao: '2026-02-02', empresa: '1', pessoa: '51', natureza: '3', valorTotal: 50, itens: [{ produto: '10006', quantidade: 1, valorTotal: 50 }] },
  { codigo: '902', numero: '7', tipo: 'E', emissao: '2026-02-01', empresa: '1', nomePessoa: 'Fornecedor X', natureza: '2', transporte: { placa: 'ABC1D23' }, itens: [{ produto: '10022', quantidade: 1, valorTotal: 30 }] },
  { codigo: '903', numero: '11', tipo: 'S', situacao: 'cancelada', emissao: '2026-02-03', empresa: '1', pessoa: '50', natureza: '1', itens: [{ produto: '10014', quantidade: 9, valorTotal: 900 }] },
];

test('Curva ABC pelas notas normais com natureza de venda ou de compra', () => {
  assert.deepEqual(relCurvaAbc(NOTAS, NATUREZAS, ctx, { dados: 'vendas', analise: 'produto', tipoPessoa: 'ambos' }).map((l) => [l.classe, l.nome, l.valor, l.percentual, l.acumulado]),
    [['A', '10006 - CIMENTO CP V', 800, 80, 80], ['B', '10014 - AREIA MÉDIA', 200, 20, 100]]);
  assert.deepEqual(relCurvaAbc(NOTAS, NATUREZAS, ctx, { dados: 'compras', analise: 'cliente' }).map((l) => l.nome), ['Fornecedor X']);
  assert.deepEqual(relCurvaAbc(NOTAS, NATUREZAS, ctx, { dados: 'vendas', analise: 'grupo', resultados: '1' }).map((l) => l.nome), ['MATÉRIA-PRIMA › CIMENTOS']);
  assert.deepEqual(relCurvaAbc(NOTAS, NATUREZAS, ctx, { dados: 'vendas', tipoPessoa: 'F' }), []);
});

test('Relação de Notas: resumida pelo código no link, detalhada por item, e os filtros', () => {
  const f = { tipo: 'T', situacao: 'normal', compras: 'true', vendas: 'true', analise: 'resumida' };
  const ver = (x: Record<string, string>) => relNotas(NOTAS, NATUREZAS, new Map(), ctx, { ...f, ...x });
  assert.deepEqual(ver({}).map((l) => l.codigo), ['902', '901', '900']);
  assert.deepEqual(ver({ vendas: '' }).map((l) => l.codigo), ['902', '901']);
  assert.deepEqual(ver({ situacao: 'cancelada' }).map((l) => l.codigo), ['903']);
  assert.deepEqual(ver({ cliente: 'maria' }).map((l) => l.codigo), ['901']);
  assert.deepEqual(ver({ placa: 'abc' }).map((l) => l.pessoa), ['Fornecedor X']);
  const detalhe = ver({ analise: 'detalhada', cliente: '50' });
  assert.deepEqual(detalhe.map((l) => [l.nota, l.total]), [['10/1 - Cliente Exemplo (02/02/2026)', 800], ['10/1 - Cliente Exemplo (02/02/2026)', 210]]);
});

test('nome da empresa: descrição, nome ou código', () => {
  assert.deepEqual([...nomesDeEmpresas([{ codigo: '1', nome: 'LEDUR' }, { codigo: '2', descricao: 'ARTEBASE' }, { codigo: '3' }])], [['1', 'LEDUR'], ['2', 'ARTEBASE'], ['3', '3']]);
});
