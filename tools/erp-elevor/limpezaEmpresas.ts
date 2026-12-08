/* Limpeza de Empresas (2026-12-08; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp" e "Credenciais e
 * certificados"): 360-empresas + 360-empresas-natureza-operacao → erp-catalogos/empresas ({ itens }, um item por empresa, todo em texto).
 * Função pura: o limpar.ts lê as 360-* e grava. Entram só os campos que a ficha do ERP mostra; as credenciais e o certificado digital
 * (senha e arquivo, CSC, NFS-e da prefeitura, Sofit, SPC/SCPC, DARE, Keune, VExpenses, SIDAGO, SIGEN, SISDEV) ficam fora e nem são
 * lidas: cada campo do item sai de uma coluna nomeada abaixo, nunca da linha inteira. Só o CPF do responsável e o do contador são
 * decifrados (pelo `decifrar` que o limpar.ts passa, com a chave em memória) e ficam em claro, protegidos pelas Rules.
 * Booleanos viram '1' ou ''; números, texto com ponto decimal (zero vira vazio); códigos de outros cadastros (cidade, empresa, banco,
 * plano, pessoa, natureza) ficam como o código do Elevor, com 0 e -1 virando vazio. */
import type { Linha } from './bruto360';

type Item = Record<string, string>;

const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim().replace(/\s+/g, ' '));
/** Texto que o Elevor preenche com "." quando não tem o dado. */
const textoOuVazio = (v: unknown) => { const t = texto(v); return /^[.\-\s]*$/.test(t) ? '' : t; };
const verdade = (v: unknown) => v === true || v === 1 || ['1', 'true', 'S', 's'].includes(texto(v));
const marca = (v: unknown) => (verdade(v) ? '1' : '');
const digitos = (v: unknown) => texto(v).replace(/\D/g, '');
const codigo = (v: unknown) => { const s = texto(v); return ['', '0', '-1', 'null'].includes(s) ? '' : s; };
/** Número do Elevor (às vezes texto, às vezes número) em texto com ponto; zero ou vazio vira vazio. */
const numero = (v: unknown) => { const n = Number(texto(v).replace(',', '.')); return texto(v) === '' || !Number.isFinite(n) || n === 0 ? '' : String(n); };
const dia = (v: unknown) => texto(v).slice(0, 10);

/** O CPF decifrado: só os números; vazio quando o Elevor não tem (nem chama `decifrar` com vazio). */
function cpf(nome: string, cod: string, cifrado: unknown, decifrar: (cifrado: unknown) => string): string {
  if (cifrado === null || cifrado === undefined || texto(cifrado) === '') return '';
  const n = digitos(decifrar(cifrado));
  if (n && n.length !== 11) throw new Error(`Empresas: ${cod} com ${nome} fora de 11 números.`);
  return n;
}

/** Os campos do item, na ordem da ficha. As marcas (caixas) do Elevor, pelo campo do item. */
export const MARCAS_EMPRESA: Record<string, string> = {
  ativo: 'Ativo', responsavelLegal: 'ResponsavelLegal',
  envioAssincronoNFe: 'UtilizaEnvioAssincronoNFe', bloquearNFeConjugada: 'BloquearEmissaoNFeConjugada', nfseAmbienteNacional: 'UtilizaNFSeAmbienteNacional',
  contribuinteIPI: 'ContribuinteIPI', optanteROTST: 'OptanteROTST',
  diminuirICMSProprio: 'DiminuirICMSProprioNotaFiscalEntradaCustoProdutos', diminuirICMSProprioTransferencia: 'DiminuirICMSProprioNotaFiscalEntradaCustoProdutosTransferencia',
  creditoIPIFornecedor: 'UtilizarControleCreditoIPIEntradaFornecedor', naoSomarICMSST: 'NaoSomarICMSSTCustoProduto',
  naoSomarDiminuirICMSST: 'NaoSomarDiminuirICMSSTCustoProduto', naoSomarIPI: 'NaoSomarIPICustoProduto', naoIncluirFreteBaseICMS: 'NaoIncluirValorFreteBaseICMS',
  enviarHashResponsavel: 'EnviarHashResponsavelTecnico', regimeEspecifico: 'RegimeEspecifico', regimeFavorecido: 'RegimeFavorecido',
  naoEnviarReformaTributaria: 'NaoEnviarDadosReformaTributaria', integracaoContabilAssociados: 'IntegracaoContabilAssociados',
  bloquearFormasPagamentoDiferente: 'BloquearNotasFormasPagamentoDiferente', calcularReducaoImpostos: 'CalcularReducaoValorImpostosNF',
  bloquearEstoqueNegativo: 'BloquearEstoqueNegativo', bloquearDisponivelPedido: 'BloquearEstoqueDisponivelPedidos', bloquearDisponivel: 'BloquearEstoqueDisponivel',
  bloquearNegativoPreVenda: 'BloquearEstoqueNegativoPreVendas', bloquearNegativoPedido: 'BloquearEstoqueNegativoPedidos',
  bloquearDisponivelPreVenda: 'BloquearEstoqueDisponivelPreVendas', bloquearNegativoOS: 'BloquearEstoqueNegativoOrdensServicos',
  bloquearDisponivelOS: 'BloquearEstoqueDisponivelOrdensServicos',
};
/** Os percentuais e valores (número com ponto), pelo campo do item. */
export const NUMEROS_EMPRESA: Record<string, string> = {
  bloquearNFeAcimaValor: 'BloquearTransmissaoNFeAcimaValor',
  aliquotaISSQN: 'ISSQN', aliquotaIRRF: 'IRRF', aliquotaINSS: 'INSS', aliquotaPIS: 'AliquotaPIS', aliquotaCOFINS: 'AliquotaCOFINS',
  aliquotaCSLL: 'AliquotaCSLL', aliquotaPISRetencao: 'AliquotaPISRetencao', aliquotaCOFINSRetencao: 'AliquotaCOFINSRetencao',
  aliquotaSimples: 'AliquotaSimplesNacional', horasVariacao: 'FusoHorarioHorasVariacao', valorIRDispensado: 'ValorIRRFDispensadoRetencao', valorPisCofinsCsllDispensado: 'ValorPisCofinsCSLLDispensadoRetencao',
};
/** Os códigos de outros cadastros e as escolhas pelo código do Elevor (0 e -1 viram vazio), pelo campo do item. */
export const CODIGOS_EMPRESA: Record<string, string> = {
  cidade: 'CodCidades', cidadeContador: 'CodCidadesContador', matriz: 'CodMatriz', empresaTransferencia: 'CodEmpresasTransferencia',
  bancoReferencia: 'CodBancosReferencia', planoContabilidade: 'CodContabilidadePlanos',
  bancoChequesEmitidos: 'CodBancosChequesEmitidos', bancoChequesEmitidosCompensacao: 'CodBancosChequesEmitidosCompensacao',
  bancoChequesRecebidos: 'CodBancosChequesRecebidos', bancoChequesRecebidosCompensacao: 'CodBancosChequesRecebidosCompensacao',
  precoMinimo: 'CodProdutosPrecosTiposMinimo', tabelaPrecoPadrao: 'CodProdutosPrecosTipos', consumidorFinal: 'CodClientesConsumidorFinal',
  regimeTributario: 'CRT', regimeEspecial: 'RegimeEspecialTributacao', cstCBSIBS: 'CSTCBSIBS', classificacaoCBSIBS: 'ClassificacaoTributariaCBSIBS',
};
/** Os textos (espaços aparados, em maiúsculas, como a Function erpCatalogoGravar guarda), pelo campo do item. */
export const TEXTOS_EMPRESA: Record<string, string> = {
  descricao: 'Descricao', abreviatura: 'AbreviaturaEmpresa', razaoSocial: 'RazaoSocial', inscricaoEstadual: 'InscricaoEstadual',
  inscricaoMunicipal: 'InscricaoMunicipal', bairro: 'Bairro', endereco: 'Endereco', numero: 'EnderecoNr', telefone: 'Telefone',
  responsavel: 'Responsavel', contador: 'Contador', crc: 'CRC', ufCrc: 'UFExpedidorCRC', sequencialCrc: 'SequencialCRCContador',
  telefoneContador: 'TelefoneContador', bairroContador: 'BairroContador',
  ambienteNFe: 'TipoAmbienteNFE', serieNota: 'Serie', tipoEmissao: 'TipoEmissaoNFe', ambienteNFSe: 'TipoAmbienteNFSE', serieNFSe: 'SerieNFSe',
  cnae: 'CNAE', ufST: 'SubstituicaoUF', inscricaoST: 'SubstituicaoTributaria', ufST2: 'SubstituicaoUF2', inscricaoST2: 'SubstituicaoTributaria2',
  listaServico: 'ListServLC116', codigoTributacaoMunicipio: 'CodigoTributacaoMunicipio', nbs: 'NBS', codigoTributacaoNacional: 'CodigoTributacaoNacional',
  naturezaDentro: 'NFSeNaturezaOperacao', naturezaFora: 'NFSeNaturezaOperacaoForaEstado', mirc: 'MIRC', fusoHorario: 'FusoHorario', nire: 'Nire',
  tipoComissao: 'TipoComissao',
  sequenciaRecibo: 'SequenciaRecibo', especieTransportador: 'EspeciePadraoTransportador', descricaoCarta: 'DescricaoEmpresaCartaCobranca',
  telefoneCarta: 'TelefoneEmpresaCartaCobranca',
};
/** Textos que ficam como vieram (minúsculas e acentos do Elevor; o e-mail em minúsculas). */
export const COMO_VEIO_EMPRESA: Record<string, string> = {
  naturezaDentroDescricao: 'NFSeNaturezaOperacaoDescricao', naturezaForaDescricao: 'NFSeNaturezaOperacaoDescricaoForaEstado',
  mensagemNF: 'MensagemNF', mensagemOrdemEntrega: 'MensagemOrdemEntrega',
};
export const EMAILS_EMPRESA: Record<string, string> = { email: 'Email', emailContador: 'EmailContador', emailCarta: 'EmailEmpresaCartaCobranca' };

/**
 * 360-empresas + 360-empresas-natureza-operacao → os itens do catálogo, em ordem do código (Cod do Elevor). `tipo` J/F (TipoPessoa);
 * `cnpj`, `cep` e `cnpjContador` só com os números; `validadeCrc` em AAAA-MM-DD; `naturezasBloqueadas`: os códigos das naturezas de
 * operação ligadas à empresa (as que a aba Naturezas do Elevor bloqueia), separados por vírgula. Os campos sem coluna no Elevor
 * (Site e os códigos no BMA Ponto e na folha) começam vazios. `decifrar` recebe o valor cifrado da 360 e devolve o texto (só CPF e
 * CPFContador passam por ele).
 */
export function empresasDoElevor(empresas: Linha[], naturezas: Linha[], decifrar: (cifrado: unknown) => string): Item[] {
  const codigos = new Set<string>();
  for (const e of empresas) {
    const cod = texto(e.Cod);
    if (!/^\d+$/.test(cod)) throw new Error(`Empresas: Cod inválido (${cod}).`);
    if (codigos.has(cod)) throw new Error(`Empresas: Cod repetido (${cod}).`);
    codigos.add(cod);
  }
  const bloqueadas = new Map<string, Set<string>>();
  for (const n of naturezas) {
    const empresa = texto(n.CodEmpresas);
    const natureza = texto(n.CodNaturezaOperacao);
    if (!codigos.has(empresa)) throw new Error(`Empresas: natureza ligada à empresa ${empresa}, que não existe.`);
    if (!/^\d+$/.test(natureza)) throw new Error(`Empresas: natureza inválida (${natureza}) na empresa ${empresa}.`);
    bloqueadas.set(empresa, (bloqueadas.get(empresa) ?? new Set()).add(natureza));
  }
  const itens = empresas.map((e): Item => {
    const cod = texto(e.Cod);
    const de = (mapa: Record<string, string>, f: (v: unknown) => string) => Object.fromEntries(Object.entries(mapa).map(([campo, col]) => [campo, f(e[col])]));
    const item: Item = {
      codigo: cod, tipo: verdade(e.TipoPessoa) ? 'J' : 'F',
      ...de(TEXTOS_EMPRESA, (v) => textoOuVazio(v).toUpperCase()), ...de(COMO_VEIO_EMPRESA, textoOuVazio), ...de(EMAILS_EMPRESA, (v) => texto(v).toLowerCase()),
      ...de(MARCAS_EMPRESA, marca), ...de(NUMEROS_EMPRESA, numero), ...de(CODIGOS_EMPRESA, codigo),
      cnpj: digitos(e.CNPJ), cep: digitos(e.CEP), site: '',
      cpfResponsavel: cpf('CPF do responsável', cod, e.CPF, decifrar),
      cpfContador: cpf('CPF do contador', cod, e.CPFContador, decifrar), cnpjContador: digitos(e.CNPJContador), validadeCrc: dia(e.DataValidadeCRCContador),
      naturezasBloqueadas: [...(bloqueadas.get(cod) ?? [])].sort((a, b) => Number(a) - Number(b)).join(','),
      codigoBmaPonto: '', codigoFolha: '',
    };
    if (!item.descricao) throw new Error(`Empresas: ${cod} sem Descrição.`);
    if (item.cnpj && !/^(\d{11}|\d{14})$/.test(item.cnpj)) throw new Error(`Empresas: ${cod} com CNPJ fora de 14 números.`);
    if (item.matriz === cod) item.matriz = '';
    return item;
  });
  for (const i of itens) {
    for (const campo of ['matriz', 'empresaTransferencia']) if (i[campo] && !codigos.has(i[campo])) throw new Error(`Empresas: ${i.codigo} aponta para a empresa ${i[campo]} (${campo}), que não existe.`);
  }
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}
