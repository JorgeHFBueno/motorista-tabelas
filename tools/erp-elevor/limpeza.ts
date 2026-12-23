/* Limpeza das coleções 360-* para as erp-* (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"):
 * cada cadastro tem a sua conversão, decidida na ficha de limpeza aprovada pelo responsável. Funções puras: o limpar.ts lê as 360-*,
 * chama a conversão e grava. Roda de novo na puxada real (a mesma conversão sobre a extração nova), então nada aqui é manual. */
import type { Linha } from './bruto360';
import { produtosDoElevor } from './limpezaProdutos';
import { cidadesDoElevor, pessoasDoElevor } from './limpezaPessoas';
import { historicosDoElevor, planoContasDoElevor } from './limpezaFinanceiroContas';
import { centrosCustoDoElevor, situacoesTituloDoElevor, subcentrosDoElevor, tiposDocumentoDoElevor } from './limpezaFinanceiroCentros';
import { bandeirasCartaoDoElevor, condicoesDoElevor, meiosPagamentoDoElevor } from './limpezaFinanceiroPagamentos';
import { empresasDoElevor } from './limpezaEmpresas';
import { contasBancariasDoElevor } from './limpezaContasBancarias';
import { dreDoElevor } from './limpezaDre';
import { conferirContabilidade, contabilidadeDoElevor } from './limpezaContabilidade';
import { conferirFinanceiro, financeiroDoElevor, regrasConciliacaoDoElevor, type FontesFinanceiro } from './limpezaFinanceiro';
import {
  conferirComercial, conferirPosicao, estoqueDoElevor, notasDoElevor, pedidosDoElevor, posicaoDosProdutos, type FontesEstoque, type FontesNotas, type FontesPedidos,
} from './limpezaComercial';
import { conferirProducao, producaoDoElevor, type FontesProducao } from './limpezaProducao';
import {
  aliquotasDoElevor, fasesObraDoElevor, mensagensDoElevor, motivosDoElevor, naturezasDoElevor, tabelasPrecoDoElevor, vendedoresDoElevor,
} from './limpezaCadastrosBase';

export type ItemUnidade = { sigla: string; descricao: string };

/** Descrições corrigidas na ficha de Unidades (aprovada em 2026-12-07), pela sigla; as demais ficam como vieram do Elevor. */
export const DESCRICOES_UNIDADES: Record<string, string> = {
  PC: 'PEÇA', MT: 'METRO', KG: 'QUILOGRAMA', CM2: 'CENTÍMETRO QUADRADO',
};

/**
 * 360-produtos-unidades → erp-catalogos/unidades: a lista { sigla, descricao } ordenada pela sigla. Fica a Sigla (a chave: os
 * produtos guardam a sigla em UnidadeVenda e UnidadeCompra) e a Descricao (com as correções acima); o Cod do Elevor sai.
 */
export function unidadesDoElevor(linhas: Linha[]): ItemUnidade[] {
  const itens = linhas.map((l) => {
    const sigla = String(l.Sigla ?? '').trim().toUpperCase();
    return { sigla, descricao: DESCRICOES_UNIDADES[sigla] ?? String(l.Descricao ?? '').trim().toUpperCase() };
  });
  const semSigla = itens.filter((i) => !i.sigla).length;
  if (semSigla) throw new Error(`Unidades: ${semSigla} linha(s) sem Sigla.`);
  const repetidas = itens.map((i) => i.sigla).filter((s, n, todas) => todas.indexOf(s) !== n);
  if (repetidas.length) throw new Error(`Unidades: sigla repetida (${[...new Set(repetidas)].join(', ')}).`);
  return itens.sort((a, b) => a.sigla.localeCompare(b.sigla));
}

export type ItemMarca = { descricao: string };

/**
 * Marcas unificadas na ficha de Marcas (aprovada em 2026-12-07), pelo Cod do Elevor: a que some → a que fica. A que some não entra
 * no catálogo; os produtos dela passam para a que fica (na limpeza de Produtos, pelo mapaDeMarcas).
 */
export const MARCAS_UNIFICADAS: Record<string, string> = {
  17: '25', // TRAMONTINI → TRAMONTINA
  123: '237', // BEWANGER → BERWANGER
  178: '42', // NOBRE → NOBRE TINTAS
  18: '170', // TURBO → TURBO FILTROS
  297: '230', // MULTI → MULT
};

const nomeMarca = (l: Linha) => String(l.Descricao ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * Cod do Elevor → nome da marca, já com as unificações (o produto guarda o nome, decisão de 2026-12-07). O código 0 ou vazio do
 * produto é "sem marca" e não está no mapa.
 */
export function mapaDeMarcas(linhas: Linha[]): Map<string, string> {
  const porCod = new Map(linhas.map((l) => [String(l.Cod), nomeMarca(l)]));
  for (const [some, fica] of Object.entries(MARCAS_UNIFICADAS)) {
    if (!porCod.has(some) || !porCod.has(fica)) throw new Error(`Marcas: unificação ${some} → ${fica} sem uma das marcas.`);
  }
  return new Map([...porCod].map(([cod, nome]) => [cod, MARCAS_UNIFICADAS[cod] ? porCod.get(MARCAS_UNIFICADAS[cod])! : nome]));
}

/**
 * 360-produtos-marcas → erp-catalogos/marcas: só os nomes, em maiúsculas e em ordem, sem as unificadas. O nome é a chave (os
 * produtos guardam o nome); o Cod e o CodigoMagaZord (vazio em todas) do Elevor saem.
 */
export function marcasDoElevor(linhas: Linha[]): ItemMarca[] {
  mapaDeMarcas(linhas);
  const nomes = linhas.filter((l) => !MARCAS_UNIFICADAS[String(l.Cod)]).map(nomeMarca);
  if (nomes.some((n) => !n)) throw new Error('Marcas: marca sem nome.');
  const repetidas = nomes.filter((n, i) => nomes.indexOf(n) !== i);
  if (repetidas.length) throw new Error(`Marcas: nome repetido (${[...new Set(repetidas)].join(', ')}).`);
  return nomes.sort((a, b) => a.localeCompare(b, 'pt-BR')).map((descricao) => ({ descricao }));
}

export type ItemGrupo = { codigo: string; descricao: string; pai: string; familia: string };

/** Nomes corrigidos na ficha de Grupos de Produtos (aprovada em 2026-12-07), pelo Cod do Elevor; os demais só vão para maiúsculas. */
export const DESCRICOES_GRUPOS: Record<string, string> = {
  1: 'MATÉRIA-PRIMA', 2: 'SERVIÇOS', 6: 'PRÉ-FABRICADOS', 7: 'UTILITÁRIOS DE OBRA', 16: 'VEÍCULOS', 23: 'GUARDA-CORPO', 24: 'AR CABINE',
  38: 'TRELIÇAS', 40: 'CHAPAS METÁLICAS', 47: 'PROTENSÃO', 55: 'MATERIAL DE ESCRITÓRIO',
};

/** Os códigos de Família do grupo: o Tipo do Item do SPED (o produto herda o do grupo). */
export const FAMILIAS_GRUPO = ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '99'];

/** Nome comparável: sem acento, espaço e pontuação (o mesmo da Function erpCatalogoGravar). */
const semSinais = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * 360-produtos-grupos → erp-catalogos/grupos-produtos: a árvore { codigo, descricao, pai, familia } em ordem do código. O código é o Cod do
 * Elevor (os produtos apontam por ele, em CodProdutosGrupos, e há nomes repetidos em pais diferentes, como PEÇAS); `pai` vazio é o
 * primeiro nível. Saem o Nivel, o NivelPosicao e o PossuiFilhos (vêm do pai) e as colunas iguais em todos os grupos.
 */
export function gruposDoElevor(linhas: Linha[]): ItemGrupo[] {
  const itens = linhas.map((l) => {
    const codigo = String(l.Cod ?? '').trim();
    const pai = String(l.CodGrupoPai ?? '').trim();
    return {
      codigo,
      descricao: DESCRICOES_GRUPOS[codigo] ?? String(l.Descricao ?? '').trim().replace(/\s+/g, ' ').toUpperCase(),
      pai: pai === '0' ? '' : pai,
      familia: String(l.Familia ?? '').trim().padStart(2, '0'),
    };
  });
  const porCodigo = new Map(itens.map((i) => [i.codigo, i]));
  if (itens.some((i) => !/^\d+$/.test(i.codigo))) throw new Error('Grupos: grupo sem Cod.');
  if (porCodigo.size !== itens.length) throw new Error('Grupos: Cod repetido.');
  for (const i of itens) {
    if (!i.descricao) throw new Error(`Grupos: ${i.codigo} sem nome.`);
    if (!FAMILIAS_GRUPO.includes(i.familia)) throw new Error(`Grupos: ${i.codigo} com Família ${i.familia}.`);
    if (i.pai && !porCodigo.has(i.pai)) throw new Error(`Grupos: ${i.codigo} aponta para o pai ${i.pai}, que não existe.`);
    for (let p = i.pai, passos = 0; p; p = porCodigo.get(p)!.pai) if (p === i.codigo || ++passos > itens.length) throw new Error(`Grupos: ${i.codigo} é pai de si mesmo.`);
    const irmao = itens.find((o) => o !== i && o.pai === i.pai && semSinais(o.descricao) === semSinais(i.descricao));
    if (irmao) throw new Error(`Grupos: ${i.descricao} repetido no mesmo pai (${i.codigo} e ${irmao.codigo}).`);
  }
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

/**
 * Uma limpeza: as coleções 360-* que ela lê (pelo nome que a conversão usa) e a conversão, que devolve os documentos erp-* pelo
 * caminho. `chave`: a conversão decifra uma coluna da 360 (o CPF de Pessoas) e recebe `decifrar`; o limpar.ts busca a chave dos
 * dados (ERP_CHAVE_DADOS) no Secret Manager e a mantém só na memória.
 */
export type Limpeza<O extends string = string> = {
  origens: Record<O, string>;
  chave?: true;
  /** Tem dado pessoal sem cifra (o nome e o e-mail dos vendedores): o limpar.ts não mostra amostra, como na que decifra. */
  pessoal?: true;
  /** Documentos erp-* que a conversão consulta (o nome das pessoas, no índice compacto), pelo caminho. */
  documentos?: string[];
  converter: (fontes: Record<O, Linha[]>, ctx: ContextoLimpeza) => Record<string, Record<string, unknown>>;
  /** Confronta o resultado com a origem; o limpar.ts mostra as linhas e não grava se alguma começar com DIFERENÇA. */
  conferir?: (fontes: Record<O, Linha[]>, documentos: Record<string, Record<string, unknown>>) => string[];
};
export type ContextoLimpeza = {
  decifrar: (valor: unknown) => unknown; cifrar: (valor: unknown) => string;
  /** Os documentos pedidos em `documentos`, pelo caminho. */
  lidos: Record<string, Record<string, unknown>>;
  /** O que a conversão precisa contar a quem roda (casos tratados, sem valor sensível). */
  avisar: (aviso: string) => void;
};
const limpeza = <O extends string>(l: Limpeza<O>) => l;

/** Os cadastros com limpeza pronta. */
export const LIMPEZAS = {
  unidades: limpeza({ origens: { linhas: '360-produtos-unidades' }, converter: (f) => ({ 'erp-catalogos/unidades': { itens: unidadesDoElevor(f.linhas) } }) }),
  marcas: limpeza({ origens: { linhas: '360-produtos-marcas' }, converter: (f) => ({ 'erp-catalogos/marcas': { itens: marcasDoElevor(f.linhas) } }) }),
  'grupos-produtos': limpeza({
    origens: { linhas: '360-produtos-grupos' }, converter: (f) => ({ 'erp-catalogos/grupos-produtos': { itens: gruposDoElevor(f.linhas) } }),
  }),
  // Produtos (2026-12-07; estoques e formulações em 2026-12-08): o documento de cada produto, os índices e o contador (limpezaProdutos.ts).
  produtos: limpeza({
    origens: {
      produtos: '360-produtos', marcas: '360-produtos-marcas', grupos: '360-produtos-grupos', icms: '360-produtos-icms',
      fornecedores: '360-produtos-fornecedores', associar: '360-produtos-fornecedores-associar', precos: '360-produtos-precos',
      estoque: '360-produtos-estoque', formulacoes: '360-produtos-formulacoes', componentes: '360-produtos-formulacoes-componentes',
    },
    converter: produtosDoElevor,
  }),
  // Cidades e Pessoas (2026-12-08; limpezaPessoas.ts). Pessoas decifra só o CPF.
  cidades: limpeza({ origens: { linhas: '360-cidades' }, converter: (f) => ({ 'erp-catalogos/cidades': { itens: cidadesDoElevor(f.linhas) } }) }),
  pessoas: limpeza({
    origens: {
      clientes: '360-clientes', telefones: '360-telefones', tiposTelefone: '360-telefones-tipos', emails: '360-clientes-email',
      veiculos: '360-clientes-veiculos', cidades: '360-cidades', dadosBancarios: '360-clientes-dados-bancarios',
    },
    chave: true,
    converter: (f, ctx) => pessoasDoElevor(f, ctx),
  }),
  // Plano de Contas e Históricos (2026-12-08; limpezaFinanceiroContas.ts).
  'plano-contas': limpeza({
    origens: { linhas: '360-contabilidade-plano-contas' }, converter: (f) => ({ 'erp-catalogos/plano-contas': { itens: planoContasDoElevor(f.linhas) } }),
  }),
  historicos: limpeza({ origens: { linhas: '360-historicos' }, converter: (f) => ({ 'erp-catalogos/historicos': { itens: historicosDoElevor(f.linhas) } }) }),
  // Centros e Sub Centros de Custo, Situações de Títulos e Tipos de Documentos (2026-12-08; limpezaFinanceiroCentros.ts).
  'centros-custo': limpeza({
    origens: { centros: '360-centros-custo', vinculos: '360-centros-custo-sub-centros-custo', subcentros: '360-sub-centros-custo' },
    converter: (f) => ({ 'erp-catalogos/centros-custo': { itens: centrosCustoDoElevor(f.centros, f.vinculos, f.subcentros) } }),
  }),
  'subcentros-custo': limpeza({ origens: { linhas: '360-sub-centros-custo' }, converter: (f) => ({ 'erp-catalogos/subcentros-custo': { itens: subcentrosDoElevor(f.linhas) } }) }),
  'situacoes-titulo': limpeza({
    origens: { linhas: '360-financeiro-titulos-situacao' }, converter: (f) => ({ 'erp-catalogos/situacoes-titulo': { itens: situacoesTituloDoElevor(f.linhas) } }),
  }),
  'tipos-documento': limpeza({
    origens: { linhas: '360-financeiro-tipo-documentos' }, converter: (f) => ({ 'erp-catalogos/tipos-documento': { itens: tiposDocumentoDoElevor(f.linhas) } }),
  }),
  // Condições, Meios de Pagamento e Bandeiras de Cartão (2026-12-08; limpezaFinanceiroPagamentos.ts).
  'condicoes-pagamento': limpeza({
    origens: { condicoes: '360-condicoes', empresas: '360-condicoes-empresas' },
    converter: (f) => ({ 'erp-catalogos/condicoes-pagamento': { itens: condicoesDoElevor(f.condicoes, f.empresas) } }),
  }),
  'meios-pagamento': limpeza({
    origens: { meios: '360-meios-pagamentos', formas: '360-meios-pagamentos-formas' },
    converter: (f) => ({ 'erp-catalogos/meios-pagamento': { itens: meiosPagamentoDoElevor(f.meios, f.formas) } }),
  }),
  'bandeiras-cartao': limpeza({
    origens: {
      bandeiras: '360-bandeiras-cartao', empresas: '360-bandeiras-cartao-empresas', credito: '360-bandeiras-cartao-taxas-credito', debito: '360-bandeiras-cartao-taxas-debito',
    },
    converter: (f) => ({ 'erp-catalogos/bandeiras-cartao': { itens: bandeirasCartaoDoElevor(f.bandeiras, f.empresas, f.credito, f.debito) } }),
  }),
  // Empresas (2026-12-08; limpezaEmpresas.ts). Decifra só o CPF do responsável e o do contador; credenciais e certificado ficam fora.
  empresas: limpeza({
    origens: { empresas: '360-empresas', naturezas: '360-empresas-natureza-operacao' },
    chave: true,
    converter: (f, ctx) => ({ 'erp-catalogos/empresas': { itens: empresasDoElevor(f.empresas, f.naturezas, (c) => String(ctx.decifrar(c) ?? '')) } }),
  }),
  // Bancos/Caixa (2026-12-08; limpezaContasBancarias.ts). Sem as credenciais de API e Pix e sem o saldo.
  'contas-bancarias': limpeza({
    origens: { bancos: '360-bancos', empresas: '360-bancos-empresas' },
    converter: (f) => ({ 'erp-catalogos/contas-bancarias': { itens: contasBancariasDoElevor(f.bancos, f.empresas) } }),
  }),
  // Naturezas de Operação, Alíquotas Interestaduais, Motivos, Mensagens, Tabelas de Preço, Fases da Obra e Vendedores (2026-12-08;
  // limpezaCadastrosBase.ts). Vendedores lê só as colunas claras da 360-funcionarios.
  'naturezas-operacao': limpeza({ origens: { linhas: '360-natureza-operacao' }, converter: (f) => ({ 'erp-catalogos/naturezas-operacao': { itens: naturezasDoElevor(f.linhas) } }) }),
  'aliquotas-interestaduais': limpeza({ origens: { linhas: '360-icm-fora' }, converter: (f) => ({ 'erp-catalogos/aliquotas-interestaduais': { itens: aliquotasDoElevor(f.linhas) } }) }),
  motivos: limpeza({ origens: { linhas: '360-motivos' }, converter: (f) => ({ 'erp-catalogos/motivos': { itens: motivosDoElevor(f.linhas) } }) }),
  mensagens: limpeza({ origens: { linhas: '360-mensagens-documentos' }, converter: (f) => ({ 'erp-catalogos/mensagens': { itens: mensagensDoElevor(f.linhas) } }) }),
  'tabelas-preco': limpeza({ origens: { linhas: '360-produtos-precos-tipos' }, converter: (f) => ({ 'erp-catalogos/tabelas-preco': { itens: tabelasPrecoDoElevor(f.linhas) } }) }),
  'fases-obra': limpeza({ origens: { linhas: '360-configurador-fases-obra' }, converter: (f) => ({ 'erp-catalogos/fases-obra': { itens: fasesObraDoElevor(f.linhas) } }) }),
  vendedores: limpeza({ origens: { linhas: '360-funcionarios' }, pessoal: true, converter: (f) => ({ 'erp-catalogos/vendedores': { itens: vendedoresDoElevor(f.linhas) } }) }),
  // Regras de lançamento automático da Conciliação (2026-12-14; limpezaFinanceiro.ts). A lista das que se ignoram está vazia no Elevor.
  'regras-conciliacao': limpeza({
    origens: { linhas: '360-financeiro-bancos-caixa-extratos-config' }, converter: (f) => ({ 'erp-catalogos/regras-conciliacao': { itens: regrasConciliacaoDoElevor(f.linhas) } }),
  }),
  // A estrutura das DREs do Elevor (2026-12-15; limpezaDre.ts): a do DRE Financeiro e a da DRE Contábil, conferidas com o plano de contas.
  dre: limpeza({
    origens: {
      itensFin: '360-financeiro-dre-itens', contasFin: '360-financeiro-dre-contas', itensCont: '360-contabilidade-dre-itens', contasCont: '360-contabilidade-dre-contas',
    },
    documentos: ['erp-catalogos/plano-contas'],
    converter: (f, ctx) => {
      const planos = new Set(((ctx.lidos['erp-catalogos/plano-contas'].itens ?? []) as Array<{ codigo: string }>).map((c) => String(c.codigo)));
      return {
        'erp-catalogos/dre-financeiro': { itens: dreDoElevor(f.itensFin, f.contasFin, 'CodFinanceiroDreItens', planos, ctx.avisar) },
        'erp-catalogos/dre-contabil': { itens: dreDoElevor(f.itensCont, f.contasCont, 'CodContabilidadeDreItens', planos, ctx.avisar) },
      };
    },
  }),
  // Contabilidade (2026-12-15; limpezaContabilidade.ts): os lançamentos do Elevor, com as linhas, e o índice de cada ano. O complemento
  // do histórico tem nome de cliente e fornecedor: sem amostra no terminal.
  contabilidade: limpeza({
    origens: { linhas: '360-contabilidade', iniciais: '360-contabilidade-saldo-inicial' },
    pessoal: true,
    converter: (f, ctx) => contabilidadeDoElevor(f.linhas, f.iniciais, ctx.avisar),
    conferir: (f, documentos) => conferirContabilidade(f.linhas, documentos),
  }),
  // Financeiro (2026-12-14; limpezaFinanceiro.ts): títulos, recibos, movimentos, saldos, extratos, conciliações, cheques e a lista dos
  // abertos, tudo junto, porque um aponta para o outro. Decifra só o CPF/CNPJ do titular do cheque.
  financeiro: limpeza({
    origens: {
      titulos: '360-financeiro-titulos', rateioTitulos: '360-financeiro-titulos-centros-custo', baixas: '360-financeiro-titulos-pagamentos', recibos: '360-financeiro-recibos',
      movimentos: '360-financeiro-bancos-caixa', rateioMovimentos: '360-financeiro-bancos-caixa-centros-custo', extratos: '360-financeiro-bancos-caixa-extratos',
      pares: '360-financeiro-bancos-caixa-extratos-conciliacao', cheques: '360-cheques', movCheques: '360-cheques-movimentacoes', adiantamentos: '360-financeiro-adiantamentos',
      formasAdiantamento: '360-financeiro-adiantamentos-formas-pagamento', ocorrencias: '360-financeiro-ocorrencias',
    },
    documentos: ['erp-indices/pessoas-0', 'erp-indices/pessoas-1'],
    chave: true,
    converter: (f, ctx) => {
      const pessoas = new Map(Object.values(ctx.lidos).flatMap((d) => d.itens as Array<{ codigo: string; nome: string }>).map((p) => [String(p.codigo), p.nome]));
      const { documentos, avisos } = financeiroDoElevor(f as FontesFinanceiro, pessoas, ctx.decifrar);
      avisos.forEach(ctx.avisar);
      return documentos;
    },
    conferir: (f, documentos) => conferirFinanceiro(f as FontesFinanceiro, documentos),
  }),
  // Comercial e Estoques (2026-12-17; limpezaComercial.ts): três limpezas, uma por grupo de coleções. Notas e Pedidos decifram os
  // CPF/CNPJ (da nota, do transportador, do condutor do MDF-e e do motorista da expedição) e têm nomes de pessoas: sem amostra.
  notas: limpeza({
    origens: {
      notas: '360-notas', itens: '360-notas-itens', impostosEntrada: '360-notas-itens-impostos-entrada', formas: '360-notas-formas-pagamento',
      centros: '360-notas-centros-custo', referenciadas: '360-notas-referenciadas', cartas: '360-notas-carta-correcao', arquivos: '360-notas-arquivos',
      futura: '360-produtos-venda-compra-futura', futuraMov: '360-produtos-venda-compra-futura-movimentacao', destinadas: '360-notas-destinadas',
      manifestacoes: '360-notas-manifestacao-destinatario', inutilizadas: '360-notas-inutilizadas', ctes: '360-conhecimentos-transporte',
      ctesNfes: '360-conhecimentos-transporte-n-fes', ctesDestinados: '360-conhecimentos-transporte-destinados',
      ctesComponentes: '360-conhecimentos-transporte-componentes-valor-prestacao-servico', mdfes: '360-md-fe', mdfeCarregamentos: '360-md-fe-carregamentos',
      mdfeDescarregamentos: '360-md-fe-descarregamentos', mdfeDocumentos: '360-md-fe-documentos', mdfePercurso: '360-md-fe-percurso',
      mdfeSeguro: '360-md-fe-seguro-carga', mdfeVeiculos: '360-md-fe-veiculos', mdfeCondutores: '360-md-fe-veiculos-condutores', kardex: '360-kardex',
    },
    chave: true,
    converter: (f, ctx) => notasDoElevor(f as FontesNotas, ctx.decifrar, ctx.avisar),
    conferir: (f, documentos) => conferirComercial({ notas: f.notas, itens: f.itens, centros: f.centros }, documentos),
  }),
  pedidos: limpeza({
    origens: {
      pedidos: '360-pedidos', itens: '360-pedidos-itens', fases: '360-pedidos-itens-fases-obra', componentes: '360-pedidos-itens-componentes',
      formas: '360-pedidos-formas-pagamento', interacoes: '360-pedidos-interacoes', arquivos: '360-pedidos-arquivos', status: '360-pedidos-status',
      expedicoes: '360-expedicao', expItens: '360-expedicao-itens', notas: '360-notas', notasItens: '360-notas-itens',
    },
    documentos: ['erp-indices/pessoas-0', 'erp-indices/pessoas-1'],
    chave: true,
    converter: (f, ctx) => {
      const nomes = new Map(Object.values(ctx.lidos).flatMap((d) => d.itens as Array<{ codigo: string; nome: string }>).map((p) => [String(p.codigo), p.nome]));
      return pedidosDoElevor(f as FontesPedidos, nomes, ctx.decifrar, ctx.avisar);
    },
    conferir: (f, documentos) => conferirComercial({ pedidos: f.pedidos, pedidosItens: f.itens }, documentos),
  }),
  estoque: limpeza({
    origens: {
      kardex: '360-kardex', historicos: '360-kardex-historicos-custos', volumes: '360-volumes', volumesItens: '360-volumes-itens', configuracao: '360-configurador-geral',
    },
    converter: (f, ctx) => estoqueDoElevor(f as FontesEstoque, ctx.avisar),
    conferir: (f, documentos) => conferirComercial({ kardex: f.kardex }, documentos),
  }),
  // Produção (2026-12-23; limpezaProducao.ts): as OPs, o índice e os status. Lê os itens de pedido (a sequência) e o Kardex (a
  // conferência). O índice tem o nome do cliente: sem amostra no terminal.
  producao: limpeza({
    origens: {
      producoes: '360-producoes', componentes: '360-producoes-componentes', ligacoes: '360-producoes-pedidos-itens', status: '360-producoes-status',
      pedidosItens: '360-pedidos-itens', kardex: '360-kardex',
    },
    documentos: ['erp-indices/pessoas-0', 'erp-indices/pessoas-1'],
    pessoal: true,
    converter: (f, ctx) => {
      const nomes = new Map(Object.values(ctx.lidos).flatMap((d) => d.itens as Array<{ codigo: string; nome: string }>).map((p) => [String(p.codigo), p.nome]));
      return producaoDoElevor(f as FontesProducao, nomes, ctx.avisar);
    },
    conferir: (f, documentos) => conferirProducao(f as FontesProducao, documentos),
  }),
  // A posição de estoque em 4 documentos (2026-12-23), a partir dos produtos já limpos: 7 mil leituras.
  'posicao-estoque': limpeza({
    origens: { produtos: 'erp-produtos' }, converter: (f) => posicaoDosProdutos(f.produtos), conferir: (f, documentos) => conferirPosicao(f.produtos, documentos),
  }),
} satisfies Record<string, Limpeza>;
