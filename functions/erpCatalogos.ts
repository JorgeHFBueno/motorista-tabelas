import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { editaArea, type Area } from './credenciais.js';
import { PLANOS_ENCARGOS } from './erpBaixas.js';
import { procurarUso, type LeitorDeUso } from './erpCatalogosUso.js';

// Gravação dos catálogos do ERP (erp-catalogos/{catálogo}, um cadastro pequeno inteiro por documento), pela ficha de
// /erp/cad/:cadastro. O cliente não grava a coleção (Rules): esta Function confere adm2 (no começo só adm2 usa o ERP) e o item,
// e grava na transação, sem repetir a chave. Excluir (2026-12-24) só o que nada usa (erpCatalogosUso.ts), com registro em
// erp-historico. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

/**
 * `gerada`: a chave é um número que a Function dá ao item novo (o seguinte ao maior). `parecida`: o nome repetido é conferido sem
 * acento, espaço e pontuação (marca "NOBRE-TINTAS" = "NOBRE TINTAS"), só entre os itens com o mesmo valor em `entre` (os grupos
 * irmãos), quando há. `naLista`: conferência com os outros itens (o pai do grupo). `naExclusao`: por que um item não sai, além do uso
 * (`excluir: chave` no pedido).
 */
type DefCatalogo = {
  chave: string; rotulo: string; gerada?: true; parecida?: { campo: string; entre?: string };
  /**
   * `invalido`: o que o campo aceita, na mensagem quando foge do `padrao`. `comoVeio`: sem passar para maiúsculas (nome de cidade).
   * `digitos`: guarda só os números (CEP). `decimal`: aceita a vírgula e guarda com ponto (alíquota).
   */
  campos: Record<string, { obrigatorio?: true; max: number; padrao?: RegExp; invalido?: string; comoVeio?: true; digitos?: true; decimal?: true }>;
  naLista?: (item: Item, itens: Item[]) => string;
  naExclusao?: (item: Item, itens: Item[]) => string;
};

/** O pai do grupo existe e o grupo não fica pai de si mesmo (nem por um neto). */
function conferirPai(item: Item, itens: Item[]): string {
  if (!item.pai) return '';
  const pais = new Map(itens.map((i) => [i.codigo, i.pai]));
  if (!pais.has(item.pai)) return `Não existe o grupo pai ${item.pai}.`;
  pais.set(item.codigo, item.pai);
  for (let p: string | undefined = item.pai, passos = 0; p; p = pais.get(p)) {
    if (p === item.codigo || ++passos > pais.size) return 'O grupo não pode ficar dentro dele mesmo.';
  }
  return '';
}

/** O histórico não guarda CPF em claro (o do responsável e o do contador da empresa). */
const semCpf = (item: Item) => Object.fromEntries(Object.entries(item).filter(([campo]) => !campo.startsWith('cpf')));

const CONTAS_DO_ERP: string[] = Object.values(PLANOS_ENCARGOS).flatMap((x) => Object.values(x));
/** A conta com contas abaixo não sai, nem as que as baixas usam nos juros, multas e descontos. */
function contaQueFica(item: Item, itens: Item[]): string {
  if (CONTAS_DO_ERP.includes(item.codigo)) return `A conta ${item.conta} é usada pelo ERP nos juros, multas e descontos das baixas.`;
  return itens.some((i) => i.conta.startsWith(`${item.conta}.`)) ? `A conta ${item.conta} tem contas abaixo: exclua-as antes.` : '';
}

/**
 * Plano de Contas: a conta (classificação) não se repete; a árvore sai dela: a conta acima mais próxima existe (fora do primeiro
 * grau) e é sintética; conta com contas abaixo não fica analítica nem muda de classificação; o destino é uma conta que existe.
 */
function conferirConta(item: Item, itens: Item[]): string {
  const outras = itens.filter((i) => i.codigo !== item.codigo);
  const igual = outras.find((i) => i.conta === item.conta);
  if (igual) return `A conta ${item.conta} já existe (${igual.codigo} - ${igual.descricao}).`;
  const partes = item.conta.split('.');
  let acima: Item | undefined;
  for (let n = partes.length - 1; n > 0 && !acima; n--) acima = outras.find((i) => i.conta === partes.slice(0, n).join('.'));
  if (partes.length > 1 && !acima) return `Não existe a conta ${partes[0]}, acima da ${item.conta}.`;
  if (acima?.analitica) return `A conta ${acima.conta} é analítica: não pode ter contas abaixo.`;
  const abaixo = (conta: string) => outras.some((i) => i.conta.startsWith(`${conta}.`));
  const antes = itens.find((i) => i.codigo === item.codigo);
  if (antes && antes.conta !== item.conta && abaixo(antes.conta)) return `A conta ${antes.conta} tem contas abaixo: a classificação não muda.`;
  if (item.analitica && abaixo(item.conta)) return `A conta ${item.conta} tem contas abaixo: fica sintética.`;
  if (item.destino && !outras.some((i) => i.codigo === item.destino)) return `Não existe a conta de destino ${item.destino}.`;
  return '';
}

/** Uma marca (caixa) do catálogo: '1' ou vazio. */
const MARCA: DefCatalogo['campos'][string] = { max: 1, padrao: /^1$/, invalido: "'1' ou vazio" };

/** Lista de códigos guardada em texto ("10,42,43"). */
const codigosDoTexto = (texto: string) => (texto ? texto.split(',') : []);
const LISTA_DE_CODIGOS: DefCatalogo['campos'][string] = { max: 2000, padrao: /^\d+(,\d+)*$/, invalido: 'códigos separados por vírgula' };

/** Centros de Custo: o subcentro não se repete no centro (nem fica ativo e desativado ao mesmo tempo). */
function conferirSubcentrosDoCentro(item: Item): string {
  const todos = [...codigosDoTexto(item.subcentros), ...codigosDoTexto(item.subcentrosDesativados)];
  const repetido = todos.find((c, i) => todos.indexOf(c) !== i);
  return repetido ? `O subcentro ${repetido} está repetido no centro.` : '';
}

/** Situações de Títulos: cada tipo especial (97, 98, 99) fica numa situação só. */
function conferirTipoDaSituacao(item: Item, itens: Item[]): string {
  if (item.tipo === '0') return '';
  const outra = itens.find((i) => i.codigo !== item.codigo && i.tipo === item.tipo);
  return outra ? `O tipo ${item.tipo} já é da situação ${outra.codigo}.` : '';
}

/** Tipos de Documentos: a abreviatura não se repete no mesmo Tipo (Pagar ou Receber), e o tipo para adiantamento existe e é outro. */
function conferirTipoDocumento(item: Item, itens: Item[]): string {
  const outro = itens.find((i) => i.codigo !== item.codigo && i.tipo === item.tipo && i.abreviatura === item.abreviatura);
  if (outro) return `A abreviatura ${item.abreviatura} já é do tipo de documento ${outro.codigo}.`;
  if (!item.tipoAdiantamento) return '';
  if (item.tipoAdiantamento === item.codigo) return 'O tipo de documento não pode ser o tipo para adiantamento dele mesmo.';
  return itens.some((i) => i.codigo === item.tipoAdiantamento) ? '' : `Não existe o tipo de documento ${item.tipoAdiantamento}.`;
}

/** Condições de Pagamento: o intervalo com um dia por parcela, em ordem crescente, quando é lista ('7/15/21'). */
function conferirCondicaoPagamento(item: Item): string {
  const dias = item.intervalo.split('/').map(Number);
  if (dias.length > 1 && (dias.length !== Number(item.parcelas) || dias.some((d, k) => k > 0 && d <= dias[k - 1]))) return 'Intervalo de Dias: um dia por parcela, em ordem crescente.';
  return '';
}

/** Bandeiras de Cartão: as taxas de crédito ('parcela:taxa[:dias]' separadas por ';') em ordem de parcela, sem repetir, até 100 %. */
function conferirTaxasCredito(item: Item): string {
  const taxas = item.taxasCredito ? item.taxasCredito.split(';').map((t) => t.split(':').map(Number)) : [];
  if (taxas.some(([p, t], k) => p < 1 || t > 100 || (k > 0 && p <= taxas[k - 1][0]))) return 'Taxas de crédito: em ordem de parcela, sem repetir, até 100 %.';
  return '';
}

const DIAS_ATE_365: DefCatalogo['campos'][string] = { max: 3, padrao: /^(36[0-5]|3[0-5]\d|[12]\d\d|\d{1,2})$/, invalido: 'de 0 a 365' };
const EMPRESAS: DefCatalogo['campos'][string] = { max: 60, padrao: /^\d+(\/\d+)*$/, invalido: 'códigos de empresa separados por /' };

/** Os 11 valores do título na Integração Contabilidade do tipo de documento: conta, histórico e D/C de cada um. */
const CAMPOS_CONTABEIS = Object.fromEntries(Array.from({ length: 11 }, (_, k) => k + 1).flatMap((n) => [
  [`conta${n}`, { max: 10, padrao: /^\d+$/, invalido: 'o código da conta' }],
  [`historico${n}`, { max: 10, padrao: /^\d+$/, invalido: 'o código do histórico' }],
  [`dc${n}`, { max: 1, padrao: /^[DC]$/, invalido: 'D ou C' }],
] as Array<[string, DefCatalogo['campos'][string]]>));

/** Empresas: o CNPJ não se repete; a matriz e a empresa de transferência existem e não são a própria empresa. */
function conferirEmpresa(item: Item, itens: Item[]): string {
  const outra = item.cnpj ? itens.find((i) => i.codigo !== item.codigo && i.cnpj === item.cnpj) : undefined;
  if (outra) return `O CNPJ ${item.cnpj} já é da empresa ${outra.codigo} - ${outra.descricao}.`;
  for (const [campo, rotulo] of [['matriz', 'Empresa Matriz'], ['empresaTransferencia', 'Empresa Transferência']]) {
    if (!item[campo]) continue;
    if (item[campo] === item.codigo) return `${rotulo}: não pode ser a própria empresa.`;
    if (!itens.some((i) => i.codigo === item[campo])) return `${rotulo}: não existe a empresa ${item[campo]}.`;
  }
  return '';
}

const CODIGO: DefCatalogo['campos'][string] = { max: 10, padrao: /^\d+$/, invalido: 'o código, só números' };
const PERCENTUAL: DefCatalogo['campos'][string] = { max: 8, padrao: /^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/, invalido: 'de 0 a 100', decimal: true };
const VALOR: DefCatalogo['campos'][string] = { max: 15, padrao: /^\d{1,12}(\.\d{1,2})?$/, invalido: 'um valor com até 2 casas', decimal: true };
const UF: DefCatalogo['campos'][string] = { max: 2, padrao: /^[A-Z]{2}$/, invalido: 'a sigla do estado' };
const CPF: DefCatalogo['campos'][string] = { max: 11, padrao: /^\d{11}$/, invalido: '11 números', digitos: true };
const EMAIL: DefCatalogo['campos'][string] = {
  max: 200, comoVeio: true, padrao: /^[^\s@;]+@[^\s@;]+\.[^\s@;]+(;[^\s@;]+@[^\s@;]+\.[^\s@;]+)*$/, invalido: 'um e-mail (ou vários separados por ;)',
};
const AMBIENTE: DefCatalogo['campos'][string] = { max: 1, padrao: /^[012]$/, invalido: '0, 1 ou 2' };
const TEXTO = (max: number): DefCatalogo['campos'][string] => ({ max });
const MARCAS_EMPRESA = [
  'ativo', 'responsavelLegal', 'envioAssincronoNFe', 'bloquearNFeConjugada', 'nfseAmbienteNacional', 'contribuinteIPI', 'optanteROTST',
  'diminuirICMSProprio', 'diminuirICMSProprioTransferencia', 'creditoIPIFornecedor', 'naoSomarICMSST', 'naoSomarDiminuirICMSST', 'naoSomarIPI',
  'naoIncluirFreteBaseICMS', 'enviarHashResponsavel', 'regimeEspecifico', 'regimeFavorecido', 'naoEnviarReformaTributaria',
  'integracaoContabilAssociados', 'bloquearFormasPagamentoDiferente', 'calcularReducaoImpostos', 'bloquearEstoqueNegativo',
  'bloquearDisponivelPedido', 'bloquearDisponivel', 'bloquearNegativoPreVenda', 'bloquearNegativoPedido', 'bloquearDisponivelPreVenda',
  'bloquearNegativoOS', 'bloquearDisponivelOS',
];
const ALIQUOTAS_EMPRESA = [
  'aliquotaISSQN', 'aliquotaIRRF', 'aliquotaINSS', 'aliquotaPIS', 'aliquotaCOFINS', 'aliquotaCSLL', 'aliquotaPISRetencao', 'aliquotaCOFINSRetencao', 'aliquotaSimples',
];
const CODIGOS_EMPRESA = [
  'cidade', 'cidadeContador', 'matriz', 'empresaTransferencia', 'bancoReferencia', 'planoContabilidade', 'bancoChequesEmitidos',
  'bancoChequesEmitidosCompensacao', 'bancoChequesRecebidos', 'bancoChequesRecebidosCompensacao', 'precoMinimo', 'tabelaPrecoPadrao', 'consumidorFinal',
];
const porCampo = (campos: string[], regra: DefCatalogo['campos'][string]) => Object.fromEntries(campos.map((c) => [c, regra]));

/** Bancos/Caixa: o período limite em ordem, a Empresa Padrão entre as Empresas e a conta de liquidação existe. */
function conferirContaBancaria(item: Item, itens: Item[]): string {
  if (item.lancamentosDe && item.lancamentosAte && item.lancamentosDe > item.lancamentosAte) return 'Período Limite Lançamentos: o início vem antes do fim.';
  if (item.empresa && item.empresas && !item.empresas.split('/').includes(item.empresa)) return 'A Empresa Padrão precisa estar entre as Empresas.';
  if (item.bancoLiquidacao && item.bancoLiquidacao !== item.codigo && !itens.some((i) => i.codigo === item.bancoLiquidacao)) return `Não existe a conta ${item.bancoLiquidacao} para a liquidação.`;
  return '';
}
const CODIGO_DE = (invalido: string): DefCatalogo['campos'][string] => ({ max: 10, padrao: /^\d+$/, invalido });
const DIGITO: DefCatalogo['campos'][string] = { max: 1, padrao: /^[0-9X]$/, invalido: 'um número ou X' };
const CODIGO_COBRANCA: DefCatalogo['campos'][string] = { max: 2, padrao: /^\d{1,2}$/, invalido: 'o código do banco (até 2 números)' };
const VALOR_BANCO: DefCatalogo['campos'][string] = { max: 14, padrao: /^\d{1,9}(\.\d{1,4})?$/, invalido: 'um valor (ex.: 0,03)', decimal: true };
const DATA: DefCatalogo['campos'][string] = { max: 10, padrao: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, invalido: 'uma data (AAAA-MM-DD)' };
const ESCOLHA_012: DefCatalogo['campos'][string] = { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: 'uma opção da lista' };

// ---------------- Naturezas de Operação e os cadastros base (2026-12-08)

/** Uma escolha da lista pelo código do Elevor (vazio aceito: "não informado"). */
const ESCOLHA = (padrao: RegExp, max = 3): DefCatalogo['campos'][string] => ({ max, padrao, invalido: 'um código da lista' });
const marcas = (campos: string[]) => Object.fromEntries(campos.map((c) => [c, MARCA]));
const comRegra = (campos: string[], regra: DefCatalogo['campos'][string]) => Object.fromEntries(campos.map((c) => [c, regra]));
/** As caixas da natureza (colunas booleanas da TAB_NaturezaOperacao). */
const MARCAS_NATUREZA = [
  'emiteNota', 'atualizaLivrosFiscais', 'incluirIPIBaseICMS', 'emiteNFSe', 'emiteCTe', 'emiteGNRE', 'atualizaBase', 'atualizaValorContabil', 'notaComplementar',
  'importarICMSSTDespesas', 'calcularReducaoImpostos', 'naoCalculaIPI', 'informarImpostosManualmente', 'calcularFundoReformaRS', 'transferenciaTributada',
  'pagaDinheiro', 'pagaAPrazo', 'pagaBoleto', 'pagaCheque', 'pagaCartao', 'pagaCredito', 'pagaDevolucao', 'baixaTituloManual', 'movimentacaoFisica',
  'movimentaEstoqueTerceirosCanal', 'baixarEstoqueComponentes', 'atualizaCusto', 'atualizaCustoMedio', 'atualizaCustoDolar', 'atualizaCustoReposicao',
  'gravarCustoReposicaoCustoMedio', 'naoGravarCustosNF', 'considerarSTRetidoCusto', 'vendaMercadorias', 'compraMercadorias', 'vendaEntregaFutura',
  'devolucaoNotaOrigem', 'remessaEntregaFutura', 'compraEntregaFutura', 'remessaCompraFutura', 'devolucaoRemessaEntregaFutura', 'devolucaoEntregaFutura',
  'prestacaoServicos', 'aquisicaoServicos', 'bonificacao', 'transferencia', 'consumoProprio', 'exportacao', 'compraImobilizado', 'complementoPreco',
  'emitePedido', 'emiteOrdemEntrega', 'emiteComprovante80mm', 'emiteAutorizacaoDescontoFolha', 'emiteDuplicata', 'emiteNotaPromissoria', 'emiteCarne',
  'emiteEtiquetas', 'naoImprimirReferenciaDanfe', 'transmitirQuantidadeZero', 'naoImprimirTributosIBPT', 'emiteDocumentosAuxiliares', 'obrigarVeiculo',
  'obrigarPedido', 'obrigarTransportador', 'naoValidarEstoque', 'naoValidarLimiteCredito', 'naoControlarPrecoMinimo', 'forcarValidacaoDevedor',
  'solicitaSenhaLiberacao', 'naoBloquearQuantidadeEmbalagem', 'controlarContraNota', 'controleEntregaNF', 'atualizaFlex', 'solicitarNotaOrigem',
  'referenciarNotaOrigemPedido', 'finalizaOrdemServico', 'permiteProdutoSemValor', 'utilizarProdutoTransferencia', 'listarEmPedidos', 'somarSaldoPedido',
  'solicitarAgendamentoTarefa', 'solicitarClienteDestinoFinanceiro', 'solicitarLojaDestino', 'naoAtualizaPreVenda', 'atualizaPrecos', 'transferenciaMesmoCliente',
  'inativo', 'enviarSMS', 'inativoRelatorios', 'naoEnviarEmail', 'exigeDocumentosCliente', 'naoIntegrarContabilidade', 'calculaPis', 'calculaCofins',
  'atualizaSpedPisCofins', 'nfseCalcularISSQN', 'nfseReterISSQN', 'nfseReterPisCofins', 'nfseReterCSLL', 'nfseReterIRRF', 'nfseReterINSS', 'nfseSemDeducaoINSS',
  'nfseSemDeducaoIRRF', 'nfseSemDeducaoCSLL', 'nfseSemDeducaoISSQN', 'nfseNaoEnviarDeducoes', 'solicitarDadosObra', 'solicitarDadosImovel',
];
/** Os códigos de outros cadastros na natureza (o 0 do Elevor, "nenhum", fica vazio). */
const CODIGOS_NATUREZA = [
  'tipoDocumentoReceber', 'tipoDocumentoPagar', 'situacaoTitulos', 'banco', 'planoContas', 'historico', 'naturezaTransferencia', 'empresaTransferencia',
  'clienteTransferencia', 'naturezaPrestacaoServico', 'naturezaPedidoVendaFutura', 'statusPedidoVendaFutura', 'centroCusto', 'tabelaPreco', 'tabelaPrecoMinimo',
];
const CFOP: DefCatalogo['campos'][string] = { max: 4, padrao: /^[1-7]\d{3}$/, invalido: 'o CFOP, 4 números (5102)', digitos: true };
const CST_ICMS = ESCOLHA(/^(00|10|20|30|40|41|50|51|60|70|90)$/);
const CSOSN = ESCOLHA(/^(101|102|103|201|202|203|300|400|500|900)$/);
const CST_PIS_COFINS = ESCOLHA(/^(0[1-9]|49|5[0-6]|6[0-7]|7[0-5]|98|99)$/);
const ESTOQUE = ESCOLHA(/^[+-]$/, 1);

/** Naturezas: as naturezas ligadas (transferência, prestação de serviço, venda futura) existem. */
function conferirNatureza(item: Item, itens: Item[]): string {
  const codigos = new Set([...itens.map((i) => i.codigo), item.codigo]);
  for (const campo of ['naturezaTransferencia', 'naturezaPrestacaoServico', 'naturezaPedidoVendaFutura']) {
    if (item[campo] && !codigos.has(item[campo])) return `Não existe a natureza de operação ${item[campo]}.`;
  }
  return '';
}

/** Alíquotas Interestaduais: a mesma origem e o mesmo destino não se repetem. */
function conferirAliquota(item: Item, itens: Item[]): string {
  const outra = itens.find((i) => i.codigo !== item.codigo && i.ufOrigem === item.ufOrigem && i.ufDestino === item.ufDestino);
  return outra ? `Já existe a alíquota de ${item.ufOrigem || 'origem vazia'} para ${item.ufDestino} (${outra.codigo}).` : '';
}

/** As bases de preço do próprio Elevor ([Custo Bruto], [Custo Médio], [Custo], [Valor Comercial], [Custo Reposição]): não são tabelas. */
const BASES_DE_PRECO = ['97', '98', '99', '99998', '99999'];
/** Tabelas de Preço: o preço mínimo e o máximo são uma tabela que existe ou uma base de preço. */
function conferirTabelaPreco(item: Item, itens: Item[]): string {
  const validos = new Set([...itens.map((i) => i.codigo), item.codigo, ...BASES_DE_PRECO]);
  for (const [campo, rotulo] of [['precoMinimo', 'Preço Mínimo'], ['precoMaximo', 'Preço Máximo']]) {
    if (item[campo] && !validos.has(item[campo])) return `${rotulo}: não existe a tabela ${item[campo]}.`;
  }
  return '';
}

/** O que uma regra da conciliação exige da linha do extrato (2026-12-14): os campos iguais nas duas listas de regras. */
const FILTRO_EXTRATO: DefCatalogo['campos'] = {
  codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, texto: { max: 80 }, documento: { max: 40 }, conta: CODIGO,
  valorDe: VALOR, valorAte: VALOR, dataDe: DATA, dataAte: DATA, ativo: MARCA,
};
/** Regras da conciliação: ao menos o texto ou o documento (senão a regra pegaria o extrato inteiro), e as faixas em ordem. */
function conferirRegraConciliacao(item: Item): string {
  if (!item.texto && !item.documento) return 'Informe o texto do histórico ou o documento.';
  if (item.valorDe && item.valorAte && Number(item.valorDe) > Number(item.valorAte)) return 'O valor começa depois de terminar.';
  if (item.dataDe && item.dataAte && item.dataDe > item.dataAte) return 'A data começa depois de terminar.';
  return '';
}

/** Projeções: valor previsto (sem título) a pagar ou a receber, positivo; a efetivada guarda o título ou o lançamento que gerou. */
function conferirProjecao(item: Item): string {
  if (!(Number(item.valor) > 0)) return 'Informe o valor (maior que zero).';
  if (item.titulo && item.movimento) return 'A projeção vira título ou lançamento no banco, não os dois.';
  return '';
}

/** Os catálogos que já estão no ERP de verdade, com os campos de cada item (texto em maiúsculas, como no Elevor). */
export const CATALOGOS: Record<string, DefCatalogo> = {
  // Bancos/Caixa (2026-12-08): o código do Elevor (o da conta nova vem da Function); Tipo pela letra do Elevor (C Caixa, B Banco
  // corrente, A Banco aplicação, H Cheques, O Outros); empresa, plano de contas, conta de liquidação e avalista pelos códigos;
  // `empresas` as da conta ('1/3'; vazio = todas); as escolhas pelo código (comunicação 1 CNAB, 2 API; conciliação, emissor e
  // extensão 0, 1 ou 2); a cobrança da família que o Elevor usa na conta. Sem saldo (vem dos movimentos) e sem credenciais de API
  // e Pix (fora do ERP, decisão do responsável em 2026-12-08).
  'contas-bancarias': {
    chave: 'codigo', rotulo: 'a conta', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirContaBancaria,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60 },
      tipo: { obrigatorio: true, max: 1, padrao: /^[CBAHO]$/, invalido: 'um tipo da lista' },
      empresa: CODIGO_DE('o código da empresa'), empresas: EMPRESAS,
      banco: { max: 3, padrao: /^\d{1,3}$/, invalido: 'o número do banco (até 3 números)' }, bancoDigito: DIGITO,
      agencia: { max: 10, padrao: /^\d+$/, invalido: 'só números (o dígito vai à parte)' }, agenciaDigito: DIGITO,
      conta: { max: 20, padrao: /^\d+$/, invalido: 'só números (o dígito vai à parte)' }, contaDigito: DIGITO,
      planoContas: CODIGO_DE('o código da conta'), lancamentosDe: DATA, lancamentosAte: DATA,
      texto: { max: 500, comoVeio: true }, mensagemRecibo: { max: 500, comoVeio: true },
      nossoNumero: { max: 20, padrao: /^\d+$/, invalido: 'só números' }, convenioFebraban: { max: 20 },
      integrarPdv: MARCA, planoContasIntegracao: CODIGO_DE('o código da conta'), emiteBoleto: MARCA, controlarFechamentoCaixa: MARCA,
      dadosConciliacao: ESCOLHA_012, utilizarPix: MARCA, ativo: MARCA,
      descricaoCedente: { max: 100 }, cnpjCedente: { max: 14, padrao: /^\d{14}$/, invalido: '14 números', digitos: true }, enderecoCedente: { max: 150 },
      bancoLiquidacao: CODIGO_DE('o código da conta de Bancos/Caixa'),
      comunicacao: { obrigatorio: true, max: 1, padrao: /^[12]$/, invalido: 'uma opção da lista' }, downloadXmlNfe: MARCA,
      aceite: { max: 1, padrao: /^[SN]$/, invalido: 'S ou N' }, codigoCedente: { max: 20 }, posto: CODIGO_DE('só números'),
      codigoDesconto: CODIGO_COBRANCA, desconto: PERCENTUAL, codigoJurosMora: CODIGO_COBRANCA, jurosMoraDia: VALOR_BANCO, multa: PERCENTUAL,
      codigoProtesto: CODIGO_COBRANCA, diasProtesto: DIAS_ATE_365, carteira: { max: 10 }, convenio: { max: 20 },
      sequenciaArquivo: CODIGO_DE('só números'), versaoLayout: { max: 3, padrao: /^\d{3}$/, invalido: 'três números (ex.: 040)' },
      versaoLayoutLote: { max: 3, padrao: /^\d{3}$/, invalido: 'três números (ex.: 020)' }, codigoLiquidacao: { max: 10 },
      taxaBoleto: VALOR_BANCO, emissorBoleto: ESCOLHA_012, extensaoArquivo: ESCOLHA_012, emissaoProtesto: MARCA,
      avalista: CODIGO_DE('o código do cliente'),
    },
  },
  // Empresas (2026-12-08): o código do Elevor (o da empresa nova vem da Function); tipo F/J; as escolhas pelo código do Elevor
  // (ambientes 0 Não utiliza, 1 Produção, 2 Homologação; tipo de emissão o tpEmis; regime o CRT; regime especial o da NFS-e);
  // cidade, empresas, bancos, plano, tabelas de preço e consumidor final pelo código; CNPJ, CPFs, CEP e CNPJ do contador só os
  // números; CPFs do responsável e do contador em claro (protegidos pelas Rules); naturezas bloqueadas em códigos separados por
  // vírgula. Credenciais e certificado digital ficam fora do ERP (não são campos do item).
  empresas: {
    chave: 'codigo', rotulo: 'a empresa', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirEmpresa,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, tipo: { obrigatorio: true, max: 1, padrao: /^[FJ]$/, invalido: 'F (Física) ou J (Jurídica)' },
      descricao: { obrigatorio: true, max: 100 }, abreviatura: TEXTO(50), razaoSocial: TEXTO(150),
      cnpj: { max: 14, padrao: /^(\d{11}|\d{14})$/, invalido: 'o CNPJ (14 números) ou o CPF (11)', digitos: true },
      inscricaoEstadual: TEXTO(20), inscricaoMunicipal: TEXTO(20), bairro: TEXTO(60), cep: { max: 8, padrao: /^\d{8}$/, invalido: '8 números', digitos: true },
      endereco: TEXTO(100), numero: TEXTO(10), telefone: TEXTO(30), email: EMAIL, site: { max: 200, comoVeio: true },
      responsavel: TEXTO(100), cpfResponsavel: CPF, contador: TEXTO(100), cpfContador: CPF,
      cnpjContador: { max: 14, padrao: /^\d{14}$/, invalido: '14 números', digitos: true },
      crc: TEXTO(20), ufCrc: UF, sequencialCrc: TEXTO(20), validadeCrc: { max: 10, padrao: /^\d{4}-\d{2}-\d{2}$/, invalido: 'a data (AAAA-MM-DD)' },
      telefoneContador: TEXTO(30), emailContador: EMAIL, bairroContador: TEXTO(60),
      ambienteNFe: AMBIENTE, serieNota: { max: 3, padrao: /^\d{1,3}$/, invalido: 'até 3 números' },
      tipoEmissao: { max: 1, padrao: /^[1-9]$/, invalido: 'um tipo da lista' }, bloquearNFeAcimaValor: VALOR,
      ambienteNFSe: AMBIENTE, serieNFSe: TEXTO(5),
      regimeTributario: { max: 1, padrao: /^[1-4]$/, invalido: 'um regime da lista' }, cnae: { max: 7, padrao: /^\d{7}$/, invalido: '7 números', digitos: true },
      ufST: UF, inscricaoST: TEXTO(20), ufST2: UF, inscricaoST2: TEXTO(20),
      listaServico: TEXTO(10), codigoTributacaoMunicipio: TEXTO(20), nbs: TEXTO(20), codigoTributacaoNacional: TEXTO(20),
      naturezaDentro: TEXTO(10), naturezaFora: TEXTO(10),
      naturezaDentroDescricao: { max: 200, comoVeio: true }, naturezaForaDescricao: { max: 200, comoVeio: true },
      regimeEspecial: { max: 1, padrao: /^[1-6]$/, invalido: 'um regime da lista' }, valorIRDispensado: VALOR, valorPisCofinsCsllDispensado: VALOR,
      mirc: TEXTO(20),
      cstCBSIBS: { max: 3, padrao: /^\d{1,3}$/, invalido: 'até 3 números' }, classificacaoCBSIBS: { max: 6, padrao: /^\d{1,6}$/, invalido: 'até 6 números' },
      fusoHorario: { max: 6, padrao: /^-0[2-5]:00$/, invalido: 'um fuso da lista' }, horasVariacao: { max: 3, padrao: /^-?\d{1,2}$/, invalido: 'as horas (ex.: 1 ou -1)' },
      nire: TEXTO(20), tipoComissao: { max: 2, padrao: /^\d{1,2}$/, invalido: 'o código do Elevor' },
      sequenciaRecibo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, especieTransportador: TEXTO(30), mensagemNF: { max: 1000, comoVeio: true },
      descricaoCarta: TEXTO(100), telefoneCarta: TEXTO(30), emailCarta: EMAIL, mensagemOrdemEntrega: { max: 1000, comoVeio: true },
      naturezasBloqueadas: LISTA_DE_CODIGOS, codigoBmaPonto: TEXTO(20), codigoFolha: TEXTO(20),
      ...porCampo(MARCAS_EMPRESA, MARCA), ...porCampo(ALIQUOTAS_EMPRESA, PERCENTUAL), ...porCampo(CODIGOS_EMPRESA, CODIGO),
    },
  },
  // Plano de Contas (2026-12-08): o código do Elevor (o da conta nova vem da Function); a árvore sai da classificação (conferirConta);
  // descrição como veio (o Elevor tem minúsculas, como "DCTFWeb"); Tipo Despesa é o código do Elevor; marcas '1' ou ''.
  'plano-contas': {
    chave: 'codigo', rotulo: 'a conta', gerada: true, naLista: conferirConta, naExclusao: contaQueFica,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' },
      conta: { obrigatorio: true, max: 11, padrao: /^\d(\.\d(\.\d(\.\d{2}(\.\d{2})?)?)?)?$/, invalido: 'a classificação na máscara 9.9.9.99.99' },
      descricao: { obrigatorio: true, max: 100, comoVeio: true },
      analitica: MARCA,
      tipoConta: { max: 2, padrao: /^0[1-6]$/, invalido: 'um código de 01 a 06' },
      natureza: { obrigatorio: true, max: 1, padrao: /^[DC]$/, invalido: 'D (Devedora) ou C (Credora)' },
      tipoDespesa: { obrigatorio: true, max: 1, padrao: /^\d$/, invalido: 'um código de 0 a 9' },
      especifico: { obrigatorio: true, max: 1, padrao: /^[NCB]$/, invalido: 'N, C ou B' },
      destino: { max: 10, padrao: /^\d+$/, invalido: 'o código da conta de destino' },
      bloquearFinanceiro: MARCA, bloquearContabilidade: MARCA, foraFluxoCaixa: MARCA, foraAnaliseDespesas: MARCA,
      foraPainelFinanceiro: MARCA, foraOrcamento: MARCA, foraLivroCaixa: MARCA, foraECD: MARCA,
    },
  },
  // Históricos (2026-12-08): o código do Elevor (o do histórico novo vem da Function), a descrição (até 200, como no ERP do Samuel) e o
  // Ativo do ERP ('1' ou ''; o Elevor não tem, todos vieram ativos).
  historicos: {
    chave: 'codigo', rotulo: 'o histórico', gerada: true, parecida: { campo: 'descricao' },
    campos: { codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 200 }, ativo: MARCA },
  },
  // Centros de Custo (2026-12-08): código do Elevor, descrição, Situação (0 Ativo, 1 desativado para novos lançamentos, 2 também
  // para relatórios) e os subcentros ligados (">> Adicionar" do Elevor), em duas listas de códigos: vínculo ativo e desativado.
  // A Function não confere se os códigos existem em subcentros-custo (a ficha só oferece os que existem).
  'centros-custo': {
    chave: 'codigo', rotulo: 'o centro de custo', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirSubcentrosDoCentro,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50 },
      situacao: { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: '0, 1 ou 2' },
      subcentros: LISTA_DE_CODIGOS, subcentrosDesativados: LISTA_DE_CODIGOS,
    },
  },
  // Sub Centros de Custo (2026-12-08): código do Elevor, descrição e Situação (a do centro); os centros ficam no centro. Sem a
  // recusa de nome parecido: os nomes são de obras, e o Elevor tem parecidos (166 "TQY2C44" e 173 "TQY-2C44") que precisam continuar
  // gravando.
  'subcentros-custo': {
    chave: 'codigo', rotulo: 'o subcentro de custo', gerada: true,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50 },
      situacao: { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: '0, 1 ou 2' },
    },
  },
  // Situações de Títulos (2026-12-08): código do Elevor, descrição, abreviatura, Tipo (0 normal; 97 liquidação duvidosa, 98 título
  // descontado e 99 crédito/adiantamento, cada um numa situação só) e ativo.
  'situacoes-titulo': {
    chave: 'codigo', rotulo: 'a situação', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirTipoDaSituacao,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50 }, abreviatura: { max: 6 },
      tipo: { obrigatorio: true, max: 2, padrao: /^(0|97|98|99)$/, invalido: '0, 97, 98 ou 99' }, ativo: MARCA,
    },
  },
  // Tipos de Documentos (2026-12-08): código do Elevor, Tipo (P Pagar, R Receber), abreviatura, descrição, ativo, a Integração
  // Contabilidade (conta e histórico pelo código, D/C) dos 11 valores do título e a conta 1CP, as duas marcas "Não Gerar
  // Contabilidade…" e o tipo de documento para adiantamento.
  'tipos-documento': {
    chave: 'codigo', rotulo: 'o tipo de documento', gerada: true, naLista: conferirTipoDocumento,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, tipo: { obrigatorio: true, max: 1, padrao: /^[PR]$/, invalido: 'P ou R' },
      abreviatura: { obrigatorio: true, max: 6 }, descricao: { obrigatorio: true, max: 50 }, ativo: MARCA,
      ...CAMPOS_CONTABEIS,
      conta1CP: { max: 10, padrao: /^\d+$/, invalido: 'o código da conta' }, historico1CP: { max: 10, padrao: /^\d+$/, invalido: 'o código do histórico' },
      naoGerarApropriacao: MARCA, naoGerarBaixa: MARCA,
      tipoAdiantamento: { max: 10, padrao: /^\d+$/, invalido: 'o código do tipo de documento' },
    },
  },
  // Condições de Pagamento (2026-12-08): código do Elevor; intervalo em dias ('30') ou um dia por parcela ('7/15/21'); empresas
  // pelos códigos separados por '/' (vazio = Geral, vale para todas).
  'condicoes-pagamento': {
    chave: 'codigo', rotulo: 'a condição', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirCondicaoPagamento,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      parcelas: { obrigatorio: true, max: 3, padrao: /^(360|3[0-5]\d|[12]\d\d|[1-9]\d?)$/, invalido: 'de 1 a 360' },
      intervalo: { obrigatorio: true, max: 300, padrao: /^\d{1,4}(\/\d{1,4})*$/, invalido: 'os dias (30) ou os dias de cada parcela separados por / (30/60/90)' },
      empresas: EMPRESAS, ativo: MARCA,
    },
  },
  // Meios de Pagamento (2026-12-08): forma pelo código fixo do Elevor (1 Dinheiro, 2 Cheque, 3 Cartão, 4 Boleto, 5 A Prazo; o 5 a
  // confirmar, usado por Depósito e Débito em conta).
  'meios-pagamento': {
    chave: 'codigo', rotulo: 'o meio de pagamento', gerada: true, parecida: { campo: 'descricao' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      abreviatura: { max: 6 }, forma: { obrigatorio: true, max: 1, padrao: /^[1-5]$/, invalido: 'uma forma da lista' }, ativo: MARCA,
    },
  },
  // Bandeiras de Cartão (2026-12-08): escolhas pelos códigos do Elevor; administradora, banco e plano de contas pelo código; taxas de
  // crédito por parcela em 'parcela:taxa[:dias]' separadas por ';' (o Elevor tem uma taxa por parcela; a demonstração tinha um % só).
  'bandeiras-cartao': {
    chave: 'codigo', rotulo: 'a bandeira', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirTaxasCredito,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      situacao: { obrigatorio: true, max: 1, padrao: /^[123]$/, invalido: 'uma situação da lista' }, empresas: EMPRESAS,
      administradora: { max: 10, padrao: /^\d+$/, invalido: 'o código do cliente' },
      gerarFinanceiroAdministradora: MARCA, obrigarIdTransacao: MARCA, formaPix: MARCA,
      contasReceber: { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: 'um tipo da lista' },
      transacao: { obrigatorio: true, max: 1, padrao: /^[123]$/, invalido: 'um tipo da lista' },
      naoConsiderarDiasUteis: MARCA,
      banco: { max: 10, padrao: /^\d+$/, invalido: 'o código do banco' }, planoContasTaxas: { max: 10, padrao: /^\d+$/, invalido: 'o código da conta' },
      diasDebito: DIAS_ATE_365, taxaDebito: { max: 8, padrao: /^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/, invalido: 'de 0 a 100', decimal: true },
      diasCredito: DIAS_ATE_365, naoConsiderarPrazoMedio: MARCA,
      casasTaxa: { obrigatorio: true, max: 1, padrao: /^[01]$/, invalido: 'um método da lista' },
      taxasCredito: { max: 1000, padrao: /^\d{1,2}:\d{1,3}(\.\d{1,4})?(:\d{1,3})?(;\d{1,2}:\d{1,3}(\.\d{1,4})?(:\d{1,3})?)*$/, invalido: 'parcela:taxa[:dias] separadas por ; (ex.: 1:1.49:30;2:1.8)' },
    },
  },
  // Naturezas de Operação (2026-12-08): um campo por coluna da TAB_NaturezaOperacao (as caixas em MARCAS_NATUREZA); CFOP só os 4
  // números; CST, CSOSN, CST IPI e CST PIS/COFINS pelo código da tabela fiscal (vazio: segue o produto); as escolhas pelo código do
  // Elevor (Finalidade e Frete são os da NF-e); Tipo E ou S; códigos de outros cadastros pelo código; mensagens como vieram.
  'naturezas-operacao': {
    chave: 'codigo', rotulo: 'a natureza de operação', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirNatureza,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, tipo: { obrigatorio: true, max: 1, padrao: /^[ES]$/, invalido: 'E (Entrada) ou S (Saída)' },
      descricao: { obrigatorio: true, max: 100 },
      ...comRegra(['cfopDentro', 'cfopFora', 'cfopDentroServicos', 'cfopForaServicos', 'cfopDentroST', 'cfopForaST'], CFOP),
      cstDentro: CST_ICMS, cstFora: CST_ICMS, csosnDentro: CSOSN, csosnFora: CSOSN, cstIPI: ESCOLHA(/^(0[0-5]|49|5[0-5]|99)$/),
      cstPis: CST_PIS_COFINS, cstCofins: CST_PIS_COFINS,
      codigoEnquadramentoIPI: { max: 3, padrao: /^\d{3}$/, invalido: '3 números' }, considerarIPI: ESCOLHA(/^[012]$/), finalidadeNFe: ESCOLHA(/^[1-6]$/),
      indicadorPresenca: ESCOLHA(/^[0-59]$/), serie: { max: 3 }, especie: { max: 10 }, cstCBSIBS: { max: 3, padrao: /^\d{3}$/, invalido: '3 números' },
      classificacaoCBSIBS: { max: 6, padrao: /^\d{6}$/, invalido: '6 números' }, tipoOperacaoEnteGovernamental: ESCOLHA(/^[012]$/),
      mensagem: { max: 250, comoVeio: true }, observacao: { max: 500, comoVeio: true }, mensagemNotaFiscal: { max: 2000, comoVeio: true },
      ...comRegra(CODIGOS_NATUREZA, CODIGO), ...comRegra(['descontoPontualidade', 'desconto', 'nfseBaseINSS', 'nfsePercentualDeducao'], PERCENTUAL),
      estoqueProprio: ESTOQUE, estoqueFabrica: ESTOQUE, estoqueRetirado: ESTOQUE,
      emiteListagemConferencia: ESCOLHA(/^[012]$/), comissaoRepresentante: ESCOLHA(/^[012]$/), intermediacao: ESCOLHA(/^[01]$/), tipoFrete: ESCOLHA(/^[0-49]$/),
      agrupamento: { max: 50 }, codigoAcumulador: { max: 10 }, finalidadeNFSe: ESCOLHA(/^[012]$/), tipoOperacaoNFSe: ESCOLHA(/^[0-5]$/),
      nfseNaturezaDentro: { max: 10 }, nfseNaturezaFora: { max: 10 },
      nfseNaturezaDentroDescricao: { max: 100, comoVeio: true }, nfseNaturezaForaDescricao: { max: 100, comoVeio: true },
      ...marcas(MARCAS_NATUREZA),
    },
  },
  // Alíquotas Interestaduais (2026-12-08): código do Elevor; Origem vazia = a UF da empresa (as 27 do Elevor); Região S (Sul/Sudeste) ou N
  // (Norte/Nordeste, com o Centro-Oeste e o ES).
  'aliquotas-interestaduais': {
    chave: 'codigo', rotulo: 'a alíquota', gerada: true, naLista: conferirAliquota,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, ufOrigem: { max: 2, padrao: /^[A-Z]{2}$/, invalido: 'a sigla do estado' },
      ufDestino: { ...UF, obrigatorio: true }, regiao: { obrigatorio: true, max: 1, padrao: /^[NS]$/, invalido: 'S (Sul/Sudeste) ou N (Norte/Nordeste)' },
      ...comRegra(['aliquotaInterna', 'aliquotaPF', 'aliquotaPJ', 'importadosNaoContribuinte', 'importadosContribuinte', 'aliquotaIBS'], PERCENTUAL),
      conveniadoST: MARCA,
    },
  },
  // Motivos (2026-12-08): Tipo pelo código do Elevor (1 Contrato ... 9 Cancelamento Pedido); a descrição como veio, sem repetir no tipo.
  motivos: {
    chave: 'codigo', rotulo: 'o motivo', gerada: true, parecida: { campo: 'descricao', entre: 'tipo' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50, comoVeio: true },
      tipo: { obrigatorio: true, max: 1, padrao: /^[1-9]$/, invalido: 'um tipo da lista' }, digitarManualmente: MARCA, obrigarObservacao: MARCA,
    },
  },
  // Mensagens (2026-12-08): Finalidade pelo código do Elevor (1 Configurações Fiscais, 2 Emissão de Nota Fiscal); o texto como veio.
  mensagens: {
    chave: 'codigo', rotulo: 'a mensagem', gerada: true,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 2000, comoVeio: true },
      finalidade: { obrigatorio: true, max: 1, padrao: /^[12]$/, invalido: 'uma finalidade da lista' }, giaVA: { max: 3 }, giaVB: { max: 3 },
    },
  },
  // Tabelas de Preço (2026-12-08): só as tabelas (as bases de preço do Elevor ficam fora); Origem 1 Custo, 2 Custo Médio; Percentual
  // pode ser negativo ou passar de 100; preço mínimo e máximo pelo código da tabela ou da base.
  'tabelas-preco': {
    chave: 'codigo', rotulo: 'a tabela de preço', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirTabelaPreco,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, ativo: MARCA, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      origem: ESCOLHA(/^[12]$/, 1), percentual: { max: 12, padrao: /^-?\d{1,6}(\.\d{1,4})?$/, invalido: 'um número (ex.: 12,5)', decimal: true },
      descontoMaximo: PERCENTUAL, prazoMaximo: { max: 4, padrao: /^\d{1,4}$/, invalido: 'os dias, só números' }, prazoMaximoData: DATA,
      precoMinimo: CODIGO, precoMaximo: CODIGO, mesReferencia: ESCOLHA(/^([1-9]|1[0-2])$/, 2), dataBase: DATA, exclusivaApp: MARCA, precoCorrigido: MARCA,
    },
  },
  // Fases da Obra (2026-12-08): Tipo pelo código do Elevor (1 Pavimento, 2 Fase, 3 SubFase); a descrição não se repete no tipo.
  'fases-obra': {
    chave: 'codigo', rotulo: 'a fase', gerada: true, parecida: { campo: 'descricao', entre: 'tipo' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60 },
      tipo: { obrigatorio: true, max: 1, padrao: /^[123]$/, invalido: 'Pavimento, Fase ou SubFase' },
    },
  },
  // Regras da Conciliação (2026-12-14): a linha do extrato que casa com tudo o que está preenchido (o texto contido no histórico, o
  // documento igual, a conta, a faixa do valor sem sinal e a do dia) ganha a proposta de lançamento com este plano, centro e histórico
  // (vazio = o do extrato); `valePara` A entradas e saídas, E só entradas, S só saídas. A segunda lista é a das linhas que as regras
  // não tocam. A Function não confere se o plano e a conta existem: a ficha só oferece os que existem, e erpConciliarLancando confere.
  'regras-conciliacao': {
    chave: 'codigo', rotulo: 'a regra', gerada: true, naLista: conferirRegraConciliacao,
    campos: {
      ...FILTRO_EXTRATO, valePara: { obrigatorio: true, max: 1, padrao: /^[AES]$/, invalido: 'uma opção da lista' },
      plano: { ...CODIGO, obrigatorio: true }, centro: CODIGO, historico: { max: 200 },
    },
  },
  // Projeções do Fluxo de Caixa (2026-12-15; FN_Projecoes do Elevor, que a Ledur usou uma vez, por isso começa vazia): o que se
  // espera pagar ou receber sem título lançado. Pendente sem `titulo` e sem `movimento`; "Gerar Títulos" e "Gerar Bancos/Caixa"
  // gravam o código do que geraram. Só a pendente se exclui.
  projecoes: {
    chave: 'codigo', rotulo: 'a projeção', gerada: true, naLista: conferirProjecao,
    naExclusao: (i) => (i.titulo || i.movimento ? 'A projeção já foi efetivada: exclua o título ou o lançamento que ela gerou.' : ''),
    campos: {
      codigo: CODIGO, tipo: { obrigatorio: true, max: 1, padrao: /^[PR]$/, invalido: 'P (pagar) ou R (receber)' }, empresa: { ...CODIGO, obrigatorio: true },
      pessoa: CODIGO, numero: TEXTO(20), sequencia: { max: 3, padrao: /^\d{1,3}$/, invalido: 'de 1 a 999' }, vencimento: { ...DATA, obrigatorio: true },
      valor: { ...VALOR, obrigatorio: true }, plano: { ...CODIGO, obrigatorio: true }, centro: CODIGO, historico: { obrigatorio: true, max: 120, comoVeio: true },
      titulo: CODIGO, movimento: CODIGO,
    },
  },
  'regras-conciliacao-ignorar': { chave: 'codigo', rotulo: 'a regra', gerada: true, naLista: conferirRegraConciliacao, campos: FILTRO_EXTRATO },
  // Vendedores (2026-12-08): os funcionários do Elevor, só com o necessário para pedido e comissão (sem CPF, endereço, telefone e banco).
  vendedores: {
    chave: 'codigo', rotulo: 'o vendedor', gerada: true, parecida: { campo: 'nome' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, ativo: MARCA, naoRealizaVendas: MARCA, nome: { obrigatorio: true, max: 100, comoVeio: true },
      nomeReduzido: { max: 20, comoVeio: true }, email: EMAIL, cargo: { max: 50, comoVeio: true }, empresa: CODIGO, comissao: PERCENTUAL,
    },
  },
  unidades: { chave: 'sigla', rotulo: 'sigla', campos: { sigla: { obrigatorio: true, max: 6, padrao: /^[A-Z0-9]+$/ }, descricao: { max: 60 } } },
  // Marcas (2026-12-07): só o nome, que é a chave; os produtos guardam o nome.
  marcas: { chave: 'descricao', rotulo: 'a marca', parecida: { campo: 'descricao' }, campos: { descricao: { obrigatorio: true, max: 80 } } },
  // Grupos de Produtos (2026-12-07): a árvore pelo código (o Cod do Elevor; os produtos apontam por ele), `pai` vazio no primeiro
  // nível; Família é o Tipo do Item do SPED, que o produto herda.
  // Cidades (2026-12-08): o código do Elevor (o da cidade nova vem da Function), nome (como veio, sem maiúsculas), UF, IBGE, CEP,
  // código TOM e alíquota do ISS; nome parecido só é recusado na mesma UF.
  cidades: {
    chave: 'codigo', rotulo: 'a cidade', gerada: true, parecida: { campo: 'nome', entre: 'uf' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, nome: { obrigatorio: true, max: 100, comoVeio: true },
      uf: { obrigatorio: true, max: 2, padrao: /^[A-Z]{2}$/, invalido: 'a sigla do estado' },
      ibge: { max: 7, padrao: /^\d{7}$/, invalido: '7 números', digitos: true }, cep: { max: 8, padrao: /^\d{8}$/, invalido: '8 números', digitos: true },
      tom: { max: 10, padrao: /^\d+$/, invalido: 'só números', digitos: true },
      aliquotaISS: { max: 6, padrao: /^(10|\d)(\.\d{1,2})?$/, invalido: 'de 0 a 10', decimal: true },
    },
  },
  'grupos-produtos': {
    chave: 'codigo', rotulo: 'o grupo', gerada: true, parecida: { campo: 'descricao', entre: 'pai' }, naLista: conferirPai,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 100 },
      pai: { max: 10, padrao: /^\d+$/, invalido: 'o código do grupo pai' },
      familia: { obrigatorio: true, max: 2, padrao: /^(0\d|10|99)$/, invalido: 'um código da lista de famílias' },
    },
  },
};

const semSinais = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Confere e normaliza o item (espaços fora, maiúsculas); devolve o item ou a mensagem do problema. */
export function conferirItem(def: DefCatalogo, entrada: unknown): Item | string {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Item inválido.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !(k in def.campos))) return 'Campo desconhecido no item.';
  const item: Item = {};
  for (const [campo, regra] of Object.entries(def.campos)) {
    const valor = bruto[campo] ?? '';
    if (typeof valor !== 'string') return `${campo}: texto.`;
    const espacos = valor.trim().replace(/\s+/g, ' ');
    const limpo = regra.digitos ? espacos.replace(/\D/g, '') : regra.decimal ? espacos.replace(',', '.') : regra.comoVeio ? espacos : espacos.toUpperCase();
    if (regra.obrigatorio && !limpo) return `Informe ${campo}.`;
    if (limpo.length > regra.max) return `${campo}: até ${regra.max} letras.`;
    if (limpo && regra.padrao && !regra.padrao.test(limpo)) return `${campo}: ${regra.invalido ?? 'só letras e números, sem espaço'}.`;
    item[campo] = limpo;
  }
  return item;
}

/** Quem grava cada catálogo (2026-12-23): o módulo dele no menu do ERP. Os do Financeiro, também quem edita os Cadastros. */
const DO_FINANCEIRO = [
  'contas-bancarias', 'plano-contas', 'historicos', 'centros-custo', 'subcentros-custo', 'situacoes-titulo', 'tipos-documento', 'condicoes-pagamento', 'meios-pagamento', 'bandeiras-cartao',
];
const AREAS_DO_CATALOGO: Record<string, Area[]> = {
  ...Object.fromEntries(DO_FINANCEIRO.map((c) => [c, ['erp-cadastros', 'erp-financeiro']])),
  'regras-conciliacao': ['erp-financeiro'], 'regras-conciliacao-ignorar': ['erp-financeiro'], projecoes: ['erp-financeiro'],
  'tabelas-preco': ['erp-comercial'],
};
export const areasDoCatalogo = (catalogo: string): Area[] => AREAS_DO_CATALOGO[catalogo] ?? ['erp-cadastros'];

export interface ErpCatalogosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  /** Lê os itens do catálogo e grava a lista nova na mesma transação, com o registro da Auditoria, quando há. */
  atualizar(catalogo: string, uid: string, mudar: (itens: Item[]) => Item[], historico?: () => AnyRecord): Promise<void>;
  /** Onde o item é usado (erpCatalogosUso.ts); vazio, pode sair. */
  procurarUso(catalogo: string, chave: string): Promise<string[]>;
}

export function createErpCatalogosService(store: ErpCatalogosStore) {
  return async (uid: string | undefined, data: unknown): Promise<{ item: Item }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const { catalogo, novo, item: entrada, excluir } = (data ?? {}) as AnyRecord;
    const def = typeof catalogo === 'string' && Object.prototype.hasOwnProperty.call(CATALOGOS, catalogo) ? CATALOGOS[catalogo] : null;
    const funcionario = await store.getEmployee(uid);
    if (!editaArea(funcionario, ...(def ? areasDoCatalogo(catalogo as string) : []))) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    if (!def) throw new HttpsError('invalid-argument', 'Catálogo desconhecido.');
    if (excluir !== undefined) {
      const chave = typeof excluir === 'string' ? excluir.trim() : '';
      if (!chave) throw new HttpsError('invalid-argument', `Informe ${def.chave}.`);
      const uso = await store.procurarUso(catalogo as string, chave);
      if (uso.length) throw new HttpsError('failed-precondition', `Não dá para excluir: está em uso em ${uso.join(', ')}.`);
      let apagado: Item = {};
      await store.atualizar(catalogo as string, uid, (itens) => {
        const achado = itens.find((i) => i[def.chave] === chave);
        if (!achado) throw new HttpsError('not-found', `Não existe ${def.rotulo} ${chave}.`);
        const problema = def.naExclusao?.(achado, itens);
        if (problema) throw new HttpsError('failed-precondition', problema);
        apagado = achado;
        return itens.filter((i) => i !== achado);
      }, () => ({ uid, colecao: 'erp-catalogos', codigo: `${catalogo}/${chave}`, acao: 'exclusao', antes: semCpf(apagado) }));
      return { item: apagado };
    }
    if (typeof novo !== 'boolean') throw new HttpsError('invalid-argument', 'Informe se o item é novo.');
    const item = conferirItem(def, entrada);
    if (typeof item === 'string') throw new HttpsError('invalid-argument', item);
    if (!item[def.chave] && !(novo && def.gerada)) throw new HttpsError('invalid-argument', `Informe ${def.chave}.`);
    await store.atualizar(catalogo as string, uid, (itens) => {
      if (novo && def.gerada) item[def.chave] = String(Math.max(0, ...itens.map((i) => Number(i[def.chave]) || 0)) + 1);
      const chave = item[def.chave];
      const existe = itens.some((i) => i[def.chave] === chave);
      if (novo && existe) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${chave}.`);
      if (!novo && !existe) throw new HttpsError('not-found', `Não existe ${def.rotulo} ${chave}.`);
      if (def.parecida) {
        const { campo, entre } = def.parecida;
        const parecida = itens.find((i) => i[def.chave] !== chave && (!entre || i[entre] === item[entre]) && semSinais(i[campo]) === semSinais(item[campo]));
        if (parecida) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${parecida[campo]}${entre ? ' no mesmo grupo pai' : ''}.`);
      }
      const problema = def.naLista?.(item, itens);
      if (problema) throw new HttpsError('invalid-argument', problema);
      const lista = novo ? [...itens, item] : itens.map((i) => (i[def.chave] === chave ? item : i));
      return lista.sort((a, b) => (def.gerada ? Number(a[def.chave]) - Number(b[def.chave]) : a[def.chave].localeCompare(b[def.chave], 'pt-BR')));
    });
    return { item };
  };
}

const PAGINA = 2000;
const leitorDeUso: LeitorDeUso = {
  temIgual: async (colecao, campo, codigo) => !(await db.collection(colecao).where(campo, '==', codigo).limit(1).select().get()).empty,
  async lerCadastro(catalogo) {
    const itens = (await db.collection('erp-catalogos').doc(catalogo).get()).get('itens');
    return Array.isArray(itens) ? (itens as AnyRecord[]) : [];
  },
  async percorrer(colecao, lista, achou) {
    const pagina = db.collection(colecao).orderBy(FieldPath.documentId()).select(lista).limit(PAGINA);
    for (let s = await pagina.get(); !s.empty; s = await pagina.startAfter(s.docs[s.docs.length - 1]).get()) {
      if (s.docs.some((d) => { const v = d.get(lista); return Array.isArray(v) && achou(v.filter((x) => x && typeof x === 'object')); })) return true;
      if (s.size < PAGINA) return false;
    }
    return false;
  },
  async naContabilidade(plano) {
    const s = await db.collection('erp-indices').orderBy(FieldPath.documentId()).startAt('contabil-').endAt('contabil-\uf8ff').get();
    return s.docs.some((d) => Object.keys({ ...(d.get('valores') ?? {}), ...(d.get('iniciais') ?? {}) }).some((k) => k.split('|').pop() === plano));
  },
};

const service = createErpCatalogosService({
  procurarUso: (catalogo, chave) => procurarUso(catalogo, chave, leitorDeUso),
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async atualizar(catalogo, uid, mudar, historico) {
    const ref = db.collection('erp-catalogos').doc(catalogo);
    await db.runTransaction(async (t) => {
      const atual = await t.get(ref);
      const itens = Array.isArray(atual.get('itens')) ? (atual.get('itens') as Item[]) : [];
      t.set(ref, { itens: mudar(itens), atualizadoPor: uid, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
      if (historico) t.set(db.collection('erp-historico').doc(), { ...historico(), quando: FieldValue.serverTimestamp() });
    });
  },
});

// O tempo e a memória são da exclusão, que pode percorrer os lançamentos.
export const erpCatalogoGravar = onCall({ region: 'southamerica-east1', timeoutSeconds: 180, memory: '512MiB' }, (request) => service(request.auth?.uid, request.data));
