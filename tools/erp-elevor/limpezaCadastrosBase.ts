/* Limpeza dos cadastros base que faltavam (2026-12-08; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"):
 * 360-natureza-operacao → erp-catalogos/naturezas-operacao, 360-icm-fora → aliquotas-interestaduais, 360-motivos → motivos,
 * 360-mensagens-documentos → mensagens, 360-produtos-precos-tipos → tabelas-preco, 360-configurador-fases-obra → fases-obra e
 * 360-funcionarios → vendedores. Funções puras: o limpar.ts lê as 360-* e grava. Cada item é um mapa de texto: marca '1' ou '', número
 * com ponto, código de outro cadastro como o do Elevor (o 0 do Elevor, "nenhum", fica vazio) e as escolhas pelo código do Elevor.
 * Os textos passam pela mesma limpeza da Function erpCatalogoGravar (espaços repetidos fora; maiúsculas, fora dos que ficam como vieram),
 * para gravar a ficha sem mudar nada não alterar o item. */
import type { Linha } from './bruto360';

type Item = Record<string, string>;

const texto = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const maiusculas = (v: unknown) => texto(v).toUpperCase();
const verdade = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true';
const marca = (v: unknown) => (verdade(v) ? '1' : '');
/** Número do Elevor (às vezes texto) em texto com ponto; vazio quando não vem. */
const numero = (v: unknown) => (v === null || v === undefined || texto(v) === '' ? '' : String(Number(texto(v).replace(',', '.'))));
/** Código de outro cadastro: o 0 do Elevor é "nenhum". */
const codigo = (v: unknown) => { const c = texto(v); return c === '0' ? '' : c; };
const data = (v: unknown) => { const d = texto(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };
const semSinais = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const porCodigo = (a: Item, b: Item) => Number(a.codigo) - Number(b.codigo);

/** Confere o código (número, sem repetir) e ordena pelo código. */
function conferirCodigos(nome: string, itens: Item[]): Item[] {
  const vistos = new Set<string>();
  for (const i of itens) {
    if (!/^\d+$/.test(i.codigo)) throw new Error(`${nome}: Cod inválido (${i.codigo}).`);
    if (vistos.has(i.codigo)) throw new Error(`${nome}: Cod repetido (${i.codigo}).`);
    vistos.add(i.codigo);
  }
  return itens.sort(porCodigo);
}

/** Confere que a descrição não se repete (sem acento, espaço e pontuação, como a Function), entre os itens do mesmo `entre`. */
function conferirDescricoes(nome: string, itens: Item[], entre?: string) {
  const vistas = new Map<string, string>();
  for (const i of itens) {
    if (!i.descricao) throw new Error(`${nome}: ${i.codigo} sem descrição.`);
    const chave = `${entre ? i[entre] : ''}|${semSinais(i.descricao)}`;
    if (vistas.has(chave)) throw new Error(`${nome}: descrição repetida (${vistas.get(chave)} e ${i.codigo}).`);
    vistas.set(chave, i.codigo);
  }
}

// ---------------- Naturezas de Operação

/**
 * Como cada coluna da TAB_NaturezaOperacao vira o campo do item. `marca` '1'/''; `texto` em maiúsculas; `livre` como veio; `codigo` de outro
 * cadastro; `cfop` só os 4 números ('5.102' → '5102'); `cst` o código da tabela fiscal ('0', "não informado, segue o produto", fica vazio);
 * `escolha` o código do Elevor como veio; `estoque` '+' soma, '-' diminui, vazio não atualiza; `numero`; `tipo` S (saída) ou E (entrada).
 */
type Como = 'marca' | 'texto' | 'livre' | 'codigo' | 'cfop' | 'cst' | 'escolha' | 'estoque' | 'numero' | 'tipo';
const MARCAS_NATUREZA: Record<string, string> = {
  emiteNota: 'EmiteNota', atualizaLivrosFiscais: 'AtualizaLivrosFiscais', incluirIPIBaseICMS: 'IncluirIPIBaseICMS', emiteNFSe: 'EmiteNFSe', emiteCTe: 'EmiteCTe',
  emiteGNRE: 'EmiteGNRE', atualizaBase: 'AtualizaBase', atualizaValorContabil: 'AtualizaValorContabil', notaComplementar: 'AtualizaSomenteICM',
  importarICMSSTDespesas: 'ImportarICMSSTDespesasAcessoriasNFOrigem', calcularReducaoImpostos: 'CalcularReducaoImpostos', naoCalculaIPI: 'NaoCalculaIPI',
  informarImpostosManualmente: 'InformarImpostosManualmente', calcularFundoReformaRS: 'CalcularFundoReformaRS', transferenciaTributada: 'TransferenciaMercadoriasTributada',
  pagaDinheiro: 'FormaPagamentoDinheiro', pagaAPrazo: 'FormaPagamentoAPrazo', pagaBoleto: 'FormaPagamentoBoleto', pagaCheque: 'FormaPagamentoCheque',
  pagaCartao: 'FormaPagamentoCartao', pagaCredito: 'FormaPagamentoCredito', pagaDevolucao: 'FormaPagamentoDevolucao', baixaTituloManual: 'BaixaTituloManual',
  movimentacaoFisica: 'MovimentacaoFisicaProduto', movimentaEstoqueTerceirosCanal: 'MovimentaEstoqueTerceirosClienteCanal', baixarEstoqueComponentes: 'BaixarEstoqueComponentes',
  atualizaCusto: 'Custo', atualizaCustoMedio: 'CustoMedio', atualizaCustoDolar: 'CustoDolar', atualizaCustoReposicao: 'AtualizarCustoReposicaoCadastroProduto',
  gravarCustoReposicaoCustoMedio: 'GravarCustoReposicaoCustoMedio', naoGravarCustosNF: 'NaoGravarCustosNF', considerarSTRetidoCusto: 'ConsiderarIcmsSTRetidoCusto',
  vendaMercadorias: 'VendaMercadorias', compraMercadorias: 'CompraMercadorias', vendaEntregaFutura: 'VendaEntregaFutura', devolucaoNotaOrigem: 'DevolucaoNotaOrigem',
  remessaEntregaFutura: 'RemessaEntregaFutura', compraEntregaFutura: 'CompraEntregaFutura', remessaCompraFutura: 'RemessaCompraFutura',
  devolucaoRemessaEntregaFutura: 'DevolucaoRemessaEntregaFutura', devolucaoEntregaFutura: 'DevolucaoCompraVendaEntregaFutura', prestacaoServicos: 'PrestacaoServicos',
  aquisicaoServicos: 'AquisicaoServicos', bonificacao: 'Bonificacao', transferencia: 'Transferencia', consumoProprio: 'ConsumoProprio', exportacao: 'Exportacao',
  compraImobilizado: 'CompraImobilizado', complementoPreco: 'ComplementoPreco',
  emitePedido: 'EmitePedido', emiteOrdemEntrega: 'EmiteOrdemEntrega', emiteComprovante80mm: 'EmiteComprovanteVendaPDF80mm',
  emiteAutorizacaoDescontoFolha: 'EmiteAutorizacaoDescontoFolha', emiteDuplicata: 'EmiteDuplicata', emiteNotaPromissoria: 'EmiteNotaPromissoria', emiteCarne: 'EmiteCarne',
  emiteEtiquetas: 'EmiteEtiquetas', naoImprimirReferenciaDanfe: 'NaoImprimirReferenciaDanfe', transmitirQuantidadeZero: 'TransmitirItensNFeQuantidadeZero',
  naoImprimirTributosIBPT: 'NaoImprimirValorAproximadoTributos', emiteDocumentosAuxiliares: 'EmiteDocumentosAuxiliares',
  obrigarVeiculo: 'ObrigarVeiculo', obrigarPedido: 'ObrigarPedido', obrigarTransportador: 'ObrigarTransportadorNotaFiscal', naoValidarEstoque: 'NaoValidarEstoqueDisponivel',
  naoValidarLimiteCredito: 'NaoValidarLimiteCredito', naoControlarPrecoMinimo: 'NaoControlarPrecoMinimo', forcarValidacaoDevedor: 'ForcarValidacaoClienteDevedor',
  solicitaSenhaLiberacao: 'SolicitaSenhaLiberacao', naoBloquearQuantidadeEmbalagem: 'NaoBloquearVendaQuantidadeDiferenteEmbalagem',
  controlarContraNota: 'ControlarContraNota', controleEntregaNF: 'UtilizarControleEntregaNF', atualizaFlex: 'AtualizaFlex',
  solicitarNotaOrigem: 'SolicitarNotaOrigem', referenciarNotaOrigemPedido: 'ReferenciarNotaOrigemPedido', finalizaOrdemServico: 'FinalizaOrdemServico',
  permiteProdutoSemValor: 'PermiteAdicionarProdutoSemValorNF', utilizarProdutoTransferencia: 'UtilizarProdutoTransferencia', listarEmPedidos: 'Pedidos',
  somarSaldoPedido: 'SomarQuantidadeSaldoPedidos', solicitarAgendamentoTarefa: 'SolicitarAgendamentoTarefa',
  solicitarClienteDestinoFinanceiro: 'SolicitarClienteDestinoFinanceiro', solicitarLojaDestino: 'SolicitarLojaDestino', naoAtualizaPreVenda: 'NaoAtualizaPrevenda',
  atualizaPrecos: 'AtualizaPrecos', transferenciaMesmoCliente: 'TransferenciaMesmoClienteNotaOriginal', inativo: 'Inativo', enviarSMS: 'EnviarSMS',
  inativoRelatorios: 'InativoRelatorios', naoEnviarEmail: 'NaoEnviarEmail', exigeDocumentosCliente: 'ExigeArquivosObrigatoriosCliente',
  naoIntegrarContabilidade: 'NaoIntegrarContabilidade', calculaPis: 'Pis', calculaCofins: 'Cofins', atualizaSpedPisCofins: 'AtualizaSpedPisCofins',
  nfseCalcularISSQN: 'NFSeCalcularISSQN', nfseReterISSQN: 'NFSeReterISSQN', nfseReterPisCofins: 'NFSeReterPisCofins', nfseReterCSLL: 'NFSeReterCSLL',
  nfseReterIRRF: 'NFSeReterIRRF', nfseReterINSS: 'NFSeReterINSS', nfseSemDeducaoINSS: 'NFSeNaoConsiderarDeducoesBaseCalculoINSS',
  nfseSemDeducaoIRRF: 'NFSeNaoConsiderarDeducoesBaseCalculoIRRF', nfseSemDeducaoCSLL: 'NFSeNaoConsiderarDeducoesBaseCalculoCSLL',
  nfseSemDeducaoISSQN: 'NFSeNaoConsiderarDeducoesBaseCalculoISSQN', nfseNaoEnviarDeducoes: 'NaoEnviarDeducoesXmlNfse', solicitarDadosObra: 'SolicitarDadosObra',
  solicitarDadosImovel: 'SolicitarDadosImovel',
};
/** As colunas que não são marca: campo do item → [coluna do Elevor, como]. */
const OUTROS_NATUREZA: Record<string, [string, Como]> = {
  codigo: ['Cod', 'texto'], tipo: ['Tipo', 'tipo'], descricao: ['Descricao', 'texto'],
  cfopDentro: ['CFOPDentro', 'cfop'], cfopFora: ['CFOPFora', 'cfop'], cfopDentroServicos: ['CFOPDentroServicos', 'cfop'], cfopForaServicos: ['CFOPForaServicos', 'cfop'],
  cfopDentroST: ['CFOPDentroST', 'cfop'], cfopForaST: ['CFOPForaST', 'cfop'],
  cstDentro: ['CSTDentro', 'cst'], cstFora: ['CSTFora', 'cst'], csosnDentro: ['CsosnDentro', 'cst'], csosnFora: ['CsosnFora', 'cst'], cstIPI: ['CSTIPI', 'cst'],
  codigoEnquadramentoIPI: ['CodigoEnquadramentoIPI', 'texto'], considerarIPI: ['ConsiderarIPI', 'escolha'], finalidadeNFe: ['FinalidadeNFe', 'escolha'],
  indicadorPresenca: ['IndicadorPresenca', 'escolha'], serie: ['Serie', 'texto'], especie: ['Especie', 'texto'], cstCBSIBS: ['CSTCBSIBS', 'cst'],
  classificacaoCBSIBS: ['ClassificacaoTributariaCBSIBS', 'cst'], tipoOperacaoEnteGovernamental: ['TipoOperacaoEnteGovernamental', 'escolha'],
  mensagem: ['Mensagem', 'livre'], observacao: ['Observacao', 'livre'], mensagemNotaFiscal: ['MensagemNotaFiscal', 'livre'],
  tipoDocumentoReceber: ['CodTipoDocumentoCR', 'codigo'], tipoDocumentoPagar: ['CodTipoDocumentoCP', 'codigo'], situacaoTitulos: ['CodFinanceiroTitulosSituacao', 'codigo'],
  banco: ['CodBancos', 'codigo'], planoContas: ['CodPlanoContas', 'codigo'], historico: ['CodHistoricos', 'codigo'],
  descontoPontualidade: ['descontoPontualidade', 'numero'], desconto: ['DescontoPadrao', 'numero'],
  estoqueProprio: ['TipoEstoque1', 'estoque'], estoqueFabrica: ['TipoEstoque2', 'estoque'], estoqueRetirado: ['TipoEstoque3', 'estoque'],
  emiteListagemConferencia: ['EmiteListagemConferencia', 'escolha'], comissaoRepresentante: ['ComissaoRepresentante', 'escolha'],
  naturezaTransferencia: ['CodNaturezaOperacaoTransferencia', 'codigo'], empresaTransferencia: ['CodEmpresasTransferencia', 'codigo'],
  clienteTransferencia: ['CodClientesTransferencia', 'codigo'], naturezaPrestacaoServico: ['CodNaturezaOperacaoPrestacaoServico', 'codigo'],
  naturezaPedidoVendaFutura: ['CodNaturezaOperacaoAtualizarPedidoVendaFutura', 'codigo'], statusPedidoVendaFutura: ['CodStatusPedidoAtualizarPedidoVendaFutura', 'codigo'],
  intermediacao: ['IndicadorIntermediador', 'escolha'], centroCusto: ['CodCentrosCusto', 'codigo'], agrupamento: ['Agrupamento', 'texto'],
  tabelaPreco: ['CodProdutosPrecos', 'codigo'], tabelaPrecoMinimo: ['CodProdutosPrecosTiposMinimo', 'codigo'], codigoAcumulador: ['CodigoAcumulador', 'texto'],
  tipoFrete: ['TipoFrete', 'escolha'], cstPis: ['CSTPis', 'cst'], cstCofins: ['CSTCofins', 'cst'],
  nfseBaseINSS: ['NFSEBaseCalculoINSS', 'numero'], nfsePercentualDeducao: ['PercentualDeducao', 'numero'], finalidadeNFSe: ['FinalidadeNFSe', 'escolha'],
  nfseNaturezaDentro: ['NFSeNaturezaOperacao', 'texto'], nfseNaturezaDentroDescricao: ['NFSeNaturezaOperacaoDescricao', 'livre'],
  nfseNaturezaFora: ['NFSeNaturezaOperacaoForaEstado', 'texto'], nfseNaturezaForaDescricao: ['NFSeNaturezaOperacaoDescricaoForaEstado', 'livre'],
  tipoOperacaoNFSe: ['TipoOperacaoNFSe', 'escolha'],
};
/** Todas as colunas da natureza que entram no item (as demais da TAB_NaturezaOperacao saem: vazias, iguais em todas ou do agro). */
export const CAMPOS_NATUREZA: Record<string, [string, Como]> = {
  ...OUTROS_NATUREZA, ...Object.fromEntries(Object.entries(MARCAS_NATUREZA).map(([campo, coluna]) => [campo, [coluna, 'marca'] as [string, Como]])),
};

function converter(v: unknown, como: Como): string {
  switch (como) {
    case 'marca': return marca(v);
    case 'texto': return maiusculas(v);
    case 'livre': return texto(v);
    case 'codigo': return codigo(v);
    case 'cfop': return texto(v).replace(/\D/g, '');
    case 'cst': { const c = texto(v); return c === '0' ? '' : c; }
    case 'escolha': return texto(v);
    case 'estoque': { const c = texto(v); return c === '+' || c === '-' ? c : ''; }
    case 'numero': return numero(v);
    case 'tipo': return verdade(v) ? 'S' : 'E';
  }
}

/**
 * 360-natureza-operacao → erp-catalogos/naturezas-operacao: um item por natureza, em ordem do código, com os campos de CAMPOS_NATUREZA.
 * As naturezas ligadas (transferência, prestação de serviço, venda futura) existem.
 */
export function naturezasDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Naturezas', linhas.map((l) => Object.fromEntries(Object.entries(CAMPOS_NATUREZA).map(([campo, [coluna, como]]) => [campo, converter(l[coluna], como)]))));
  conferirDescricoes('Naturezas', itens);
  const codigos = new Set(itens.map((i) => i.codigo));
  for (const i of itens) {
    for (const campo of ['naturezaTransferencia', 'naturezaPrestacaoServico', 'naturezaPedidoVendaFutura']) {
      if (i[campo] && !codigos.has(i[campo])) throw new Error(`Naturezas: ${i.codigo} aponta para a natureza ${i[campo]}, que não existe.`);
    }
  }
  return itens;
}

// ---------------- Alíquotas Interestaduais

/**
 * 360-icm-fora → erp-catalogos/aliquotas-interestaduais: { codigo, ufOrigem, ufDestino, alíquotas, regiao, conveniadoST } em ordem do código.
 * A Origem vem vazia nas 27 (é a UF da empresa) e fica vazia; a Região do Elevor (verdadeiro = Norte/Nordeste) vira N ou S.
 */
export function aliquotasDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Alíquotas', linhas.map((l) => ({
    codigo: texto(l.Cod), ufOrigem: maiusculas(l.EstadoOrigem), ufDestino: maiusculas(l.EstadoDestino), aliquotaInterna: numero(l.AlicotaInterna),
    regiao: verdade(l.Regiao) ? 'N' : 'S', aliquotaPF: numero(l.AlicotaPessoaFisica), conveniadoST: marca(l.ConveniadoSubstituicaoTributaria),
    aliquotaPJ: numero(l.AlicotaPessoaJuridica), importadosNaoContribuinte: numero(l.AlicotaDiferenciadaImportacaoF),
    importadosContribuinte: numero(l.AlicotaDiferenciadaImportacao), aliquotaIBS: numero(l.AliquotaIBS),
  })));
  const pares = new Set<string>();
  for (const i of itens) {
    if (!/^[A-Z]{2}$/.test(i.ufDestino)) throw new Error(`Alíquotas: ${i.codigo} sem Estado Destino.`);
    const par = `${i.ufOrigem}>${i.ufDestino}`;
    if (pares.has(par)) throw new Error(`Alíquotas: ${par} repetido.`);
    pares.add(par);
  }
  return itens;
}

// ---------------- Motivos, Mensagens, Fases da Obra

/** 360-motivos → erp-catalogos/motivos: { codigo, descricao (como veio), tipo (código do Elevor), digitarManualmente, obrigarObservacao }. */
export function motivosDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Motivos', linhas.map((l) => ({
    codigo: texto(l.Cod), descricao: texto(l.Descricao), tipo: codigo(l.Tipo), digitarManualmente: marca(l.PermiteDigitarMotivoManualmente),
    obrigarObservacao: marca(l.ObrigarObservacaoComplementar),
  })));
  conferirDescricoes('Motivos', itens, 'tipo');
  if (itens.some((i) => !/^[1-9]$/.test(i.tipo))) throw new Error('Motivos: Tipo fora da lista.');
  return itens;
}

/** 360-mensagens-documentos → erp-catalogos/mensagens: { codigo, descricao (como veio), finalidade (1 ou 2), giaVA, giaVB }. */
export function mensagensDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Mensagens', linhas.map((l) => ({
    codigo: texto(l.Cod), descricao: texto(l.Descricao), finalidade: codigo(l.Finalidade), giaVA: maiusculas(l.CodigoGiaVA), giaVB: maiusculas(l.CodigoGiaVB),
  })));
  if (itens.some((i) => !i.descricao || !/^[12]$/.test(i.finalidade))) throw new Error('Mensagens: sem descrição ou Finalidade fora da lista.');
  return itens;
}

/** 360-configurador-fases-obra → erp-catalogos/fases-obra: { codigo, descricao, tipo (1 Pavimento, 2 Fase, 3 SubFase) }. */
export function fasesObraDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Fases da Obra', linhas.map((l) => ({ codigo: texto(l.Cod), descricao: maiusculas(l.Descricao), tipo: codigo(l.Tipo) })));
  conferirDescricoes('Fases da Obra', itens, 'tipo');
  if (itens.some((i) => !/^[123]$/.test(i.tipo))) throw new Error('Fases da Obra: Tipo fora da lista.');
  return itens;
}

// ---------------- Tabelas de Preço

/** As bases de preço do próprio Elevor (não são tabelas de preço: ficam fora do catálogo; a ficha as oferece como opções fixas). */
export const BASES_DE_PRECO = ['97', '98', '99', '99998', '99999'];

/**
 * 360-produtos-precos-tipos → erp-catalogos/tabelas-preco: as tabelas de preço (sem as BASES_DE_PRECO), com ativo (o contrário do Inativo),
 * descricao (como veio), origem (1 Custo, 2 Custo Médio), percentuais, prazos, preço mínimo e máximo (o código da tabela ou da base),
 * mês de referência (1 a 12) e as marcas. A Empresa da tela não tem coluna no Elevor.
 */
export function tabelasPrecoDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Tabelas de Preço', linhas.filter((l) => !BASES_DE_PRECO.includes(texto(l.Cod))).map((l) => ({
    codigo: texto(l.Cod), ativo: verdade(l.Inativo) ? '' : '1', descricao: texto(l.Descricao), origem: codigo(l.CustoOrigem), percentual: numero(l.Percentual),
    descontoMaximo: numero(l.PercentualDescontoMaximo), prazoMaximo: codigo(l.PrazoMaximo), prazoMaximoData: data(l.PrazoMaximoData),
    precoMinimo: codigo(l.CodProdutosPrecosTipoValorMinimo), precoMaximo: codigo(l.CodProdutosPrecosTipoValorMaximo), mesReferencia: codigo(l.MesReferencia),
    dataBase: data(l.DataBasePreco), exclusivaApp: marca(l.TabelaExclusivaClientesVinculadosAPP), precoCorrigido: marca(l.UtilizarPrecoCorrigido),
  })));
  conferirDescricoes('Tabelas de Preço', itens);
  return itens;
}

// ---------------- Vendedores

const EMAIL = /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/;

/**
 * 360-funcionarios → erp-catalogos/vendedores: só as colunas claras de pedido e comissão (codigo, ativo, naoRealizaVendas, nome, nomeReduzido,
 * email, cargo, empresa, comissao). As colunas cifradas da 360 (CPF, CNH, telefone, endereço, admissão, banco, senha, observações) nem são
 * lidas. Nome e cargo ficam como vieram; o cargo "." (sem cargo) e o e-mail que não é e-mail ficam vazios.
 */
export function vendedoresDoElevor(linhas: Linha[]): Item[] {
  const itens = conferirCodigos('Vendedores', linhas.map((l) => {
    const email = texto(l.Email).toLowerCase();
    const cargo = texto(l.Cargo);
    return {
      codigo: texto(l.Cod), ativo: marca(l.Ativo), naoRealizaVendas: marca(l.NaoRealizaVendas), nome: texto(l.Descricao), nomeReduzido: texto(l.DescricaoReduzida),
      email: EMAIL.test(email) ? email : '', cargo: cargo === '.' ? '' : cargo, empresa: codigo(l.CodEmpresas), comissao: numero(l.Comissao),
    };
  }));
  if (itens.some((i) => !i.nome || i.nome.startsWith('cifra:'))) throw new Error('Vendedores: sem nome ou nome cifrado.');
  return itens;
}
