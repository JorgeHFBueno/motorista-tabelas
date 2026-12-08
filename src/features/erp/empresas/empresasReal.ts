import { formatarDocumento, normalizarDocumento } from '../../portal-cliente/portalDominio';

// Empresas com dados reais (2026-12-08): o catálogo erp-catalogos/empresas (limpeza em tools/erp-elevor/limpezaEmpresas.ts; gravação
// pela Function erpCatalogoGravar). Aqui ficam só as regras puras das telas (filtro da consulta, conferência do Gravar e a troca entre
// os valores da ficha, pelo rótulo, e o item do catálogo, todo em texto), sem Firebase, para os testes. As credenciais e o certificado
// digital do Elevor não estão no item (ficam fora do ERP). The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e
// 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type ItemEmpresa = Record<string, string>;
type Valores = Record<string, string>;

export const CATALOGO_EMPRESAS = 'empresas';
export const AVISO_EMPRESAS_REAL = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real. Credenciais e certificado ficam fora do ERP.';

// ---------------- De-paras das escolhas (códigos do Elevor; os que a limpeza encontrou estão confirmados nos dados)

export const TIPOS_EMPRESA: Record<string, string> = { F: 'Física', J: 'Jurídica' };
export const AMBIENTES_NFE: Record<string, string> = { 0: 'Não Utiliza', 1: 'Produção', 2: 'Homologação' };
export const AMBIENTES_NFSE: Record<string, string> = { 0: 'Não Utiliza NFS-e', 1: 'Produção', 2: 'Homologação' };
/** Tipo de emissão da NF-e (tpEmis da SEFAZ). */
export const TIPOS_EMISSAO: Record<string, string> = { 1: 'Normal', 6: 'Contingência SVC-AN', 7: 'Contingência SVC-RS' };
/** CRT da NF-e. */
export const REGIMES_TRIBUTARIOS: Record<string, string> = {
  1: 'Simples Nacional', 2: 'Simples Nacional – excesso de sublimite de receita bruta', 3: 'Regime Normal', 4: 'MEI - Micro Empreendedor Individual',
};
/** Regime especial de tributação da NFS-e (ABRASF). */
export const REGIMES_ESPECIAIS: Record<string, string> = {
  1: 'Microempresa Municipal', 2: 'Estimativa', 3: 'Sociedade de Profissionais', 4: 'Cooperativa', 5: 'Microempresário Individual (MEI)',
  6: 'Microempresário e Empresa de Pequeno Porte (ME EPP)',
};
export const FUSOS_HORARIOS: Record<string, string> = { '-02:00': '-02:00 (Verão)', '-03:00': '-03:00 (Normal)', '-04:00': '-04:00', '-05:00': '-05:00' };
/** Marca mostrada como Sim/Não (rádio); Não é a marca vazia. */
export const SIM_NAO: Record<string, string> = { 1: 'Sim', '': 'Não' };

// ---------------- Os campos do item: rótulo na ficha e como o valor passa entre a ficha e o item

/**
 * `marca` '1'/'' ↔ caixa; `codigo` só números (código de outro cadastro ou do Elevor); `percentual` de 0 a 100 e `valor` com vírgula
 * na tela e ponto no item; `documento` (CPF/CNPJ) e `cep` só os números; `cidade` a opção "código - nome"; `lista` códigos separados
 * por vírgula; um mapa: as opções pelo código do Elevor.
 */
type Como = 'texto' | 'marca' | 'codigo' | 'percentual' | 'valor' | 'documento' | 'cep' | 'email' | 'data' | 'lista' | 'cidade' | Record<string, string>;

export const CAMPOS_EMPRESA = {
  codigo: ['Código', 'codigo'], tipo: ['Tipo', TIPOS_EMPRESA], ativo: ['Ativo', 'marca'],
  // Principal
  descricao: ['Descrição', 'texto'], abreviatura: ['Abrev. Empresa', 'texto'], razaoSocial: ['Razão Social', 'texto'], cnpj: ['CNPJ', 'documento'],
  inscricaoEstadual: ['Insc. Estadual', 'texto'], inscricaoMunicipal: ['Insc. Municipal', 'texto'], cidade: ['Cidade', 'cidade'], bairro: ['Bairro', 'texto'],
  cep: ['CEP', 'cep'], endereco: ['Endereço', 'texto'], numero: ['Nº', 'texto'], telefone: ['Telefone', 'texto'], email: ['Email', 'email'], site: ['Site', 'texto'],
  // Responsável
  responsavelLegal: ['Responsável Legal', SIM_NAO], responsavel: ['Nome', 'texto'], cpfResponsavel: ['CPF', 'documento'],
  contador: ['Nome do Contador', 'texto'], cpfContador: ['CPF do Contador', 'documento'], cnpjContador: ['CNPJ do Contador', 'documento'],
  crc: ['CRC', 'texto'], ufCrc: ['UF Expedidor CRC', 'texto'], sequencialCrc: ['Sequêncial CRC', 'texto'], validadeCrc: ['Data Validade CRC', 'data'],
  telefoneContador: ['Telefone do Contador', 'texto'], emailContador: ['Email do Contador', 'email'], cidadeContador: ['Cidade do Contador', 'cidade'],
  bairroContador: ['Bairro do Contador', 'texto'],
  // NFe | NFSe
  ambienteNFe: ['Ambiente NF-e', AMBIENTES_NFE], serieNota: ['Série Nota', 'codigo'], tipoEmissao: ['Tipo de Emissão', TIPOS_EMISSAO],
  bloquearNFeAcimaValor: ['Bloquear a Transmissão de NF-e acima do Valor', 'valor'], envioAssincronoNFe: ['Utiliza Envio Assíncrono NFe', 'marca'],
  ambienteNFSe: ['Ambiente NFS-e', AMBIENTES_NFSE], serieNFSe: ['Série NFS-e', 'texto'], bloquearNFeConjugada: ['Bloquear Emissão de NFe Conjugada', 'marca'],
  nfseAmbienteNacional: ['Utiliza NFSe Ambiente Nacional', 'marca'],
  // Fiscal
  regimeTributario: ['Regime Tributário', REGIMES_TRIBUTARIOS], cnae: ['CNAE', 'codigo'],
  ufST: ['UF ST', 'texto'], inscricaoST: ['Inscrição Estadual ST', 'texto'], ufST2: ['UF ST (2)', 'texto'], inscricaoST2: ['Inscrição Estadual ST (2)', 'texto'],
  aliquotaISSQN: ['Alíquota ISSQN', 'percentual'], aliquotaIRRF: ['Alíquota IRRF', 'percentual'], aliquotaINSS: ['Alíquota INSS', 'percentual'],
  aliquotaPIS: ['Alíquota PIS', 'percentual'], aliquotaCOFINS: ['Alíquota COFINS', 'percentual'], aliquotaCSLL: ['Alíquota Retenção CSLL', 'percentual'],
  aliquotaPISRetencao: ['Alíquota PIS Retenção', 'percentual'], aliquotaCOFINSRetencao: ['Alíquota COFINS Retenção', 'percentual'],
  aliquotaSimples: ['Alíquota Simples Nacional', 'percentual'],
  listaServico: ['Lista de Serv.LC 116/03', 'texto'], codigoTributacaoMunicipio: ['Código Tributação Município', 'texto'], nbs: ['NBS', 'texto'],
  codigoTributacaoNacional: ['Código Tributação Nacional', 'texto'],
  naturezaDentro: ['Natureza Operação Dentro Município', 'texto'], naturezaFora: ['Natureza Operação Fora Município', 'texto'],
  naturezaDentroDescricao: ['Descrição Natureza Operação Dentro Município', 'texto'], naturezaForaDescricao: ['Descrição Natureza Operação Fora Município', 'texto'],
  regimeEspecial: ['Regime Especial de Tributação', REGIMES_ESPECIAIS],
  valorIRDispensado: ['Valor IR Dispensado de Retenção', 'valor'], valorPisCofinsCsllDispensado: ['Valor PIS/COFINS/CSLL Dispensado de Retenção', 'valor'],
  contribuinteIPI: ['Contribuinte IPI', SIM_NAO], optanteROTST: ['Optante ROT ST', SIM_NAO], mirc: ['MIRC', 'texto'],
  diminuirICMSProprio: ['Diminuir ICMS Próprio NF Entrada do Custo dos Produtos', 'marca'],
  diminuirICMSProprioTransferencia: ['Diminuir ICMS Próprio NF Entrada do Custo dos Produtos - Transferência', 'marca'],
  creditoIPIFornecedor: ['Utilizar Controle Crédito IPI Entrada Fornecedor', 'marca'], naoSomarICMSST: ['Não Somar ICMS ST no Custo do Produto', 'marca'],
  naoSomarDiminuirICMSST: ['Não Somar e Diminuir ICMS ST no Custo do Produto', 'marca'], naoSomarIPI: ['Não Somar IPI no Custo do Produto', 'marca'],
  naoIncluirFreteBaseICMS: ['Não Incluir Valor Frete Base ICMS (Nfe)', 'marca'], enviarHashResponsavel: ['Enviar hash do responsável técnico', 'marca'],
  cstCBSIBS: ['CST CBS/IBS', 'codigo'], classificacaoCBSIBS: ['Classificação Tributária CBS/IBS', 'codigo'],
  regimeEspecifico: ['Regime Específicos', 'marca'], regimeFavorecido: ['Regime Favorecido (ZFM e ALC)', 'marca'],
  naoEnviarReformaTributaria: ['Não Enviar Dados da Reforma Tributária', 'marca'],
  // Parâmetros
  matriz: ['Empresa Matriz', 'codigo'], fusoHorario: ['Fuso Horário', FUSOS_HORARIOS], horasVariacao: ['Horas Variação', 'texto'],
  empresaTransferencia: ['Empresa Transferência', 'codigo'], bancoReferencia: ['Banco Referência', 'codigo'], nire: ['NIRE', 'texto'],
  planoContabilidade: ['Plano Contabilidade', 'codigo'],
  bancoChequesEmitidos: ['Banco Cheques Pré-datados (Emitidos)', 'codigo'], bancoChequesEmitidosCompensacao: ['Banco Cheques Pré-datados (Emitidos - Compensação)', 'codigo'],
  bancoChequesRecebidos: ['Banco Cheques Pré-datados (Recebidos)', 'codigo'], bancoChequesRecebidosCompensacao: ['Banco Cheques Pré-datados (Recebidos - Compensação)', 'codigo'],
  integracaoContabilAssociados: ['Integração Contábil por Associados', 'marca'],
  precoMinimo: ['Preço Mínimo', 'codigo'], tabelaPrecoPadrao: ['Tabela de Preço Padrão', 'codigo'], consumidorFinal: ['Código Cliente Consumidor Final', 'codigo'],
  tipoComissao: ['Tipo Comissão', 'codigo'], sequenciaRecibo: ['Número de Sequência Recibo', 'codigo'], especieTransportador: ['Espécie Padrão Transportador', 'texto'],
  mensagemNF: ['Mensagem NF', 'texto'],
  bloquearFormasPagamentoDiferente: ['Bloquear Notas com Formas de Pagamento Diferente', 'marca'], calcularReducaoImpostos: ['Calcular Redução Impostos NF', 'marca'],
  bloquearEstoqueNegativo: ['Bloquear Estoque Negativo', 'marca'], bloquearDisponivelPedido: ['Bloquear Estoque Disponível Pedido', 'marca'],
  bloquearDisponivel: ['Bloquear Estoque Disponível', 'marca'], bloquearNegativoPreVenda: ['Bloquear Estoque Negativo Pré-Venda', 'marca'],
  bloquearNegativoPedido: ['Bloquear Estoque Negativo Pedido', 'marca'], bloquearDisponivelPreVenda: ['Bloquear Estoque Disponível Pré-Venda', 'marca'],
  bloquearNegativoOS: ['Bloquear Estoque Negativo O.S.', 'marca'], bloquearDisponivelOS: ['Bloquear Estoque Disponível O.S.', 'marca'],
  descricaoCarta: ['Descrição da Empresa', 'texto'], telefoneCarta: ['Telefone da Carta', 'texto'], emailCarta: ['E-mail da Carta', 'email'],
  mensagemOrdemEntrega: ['Mensagem Ordem de Entrega', 'texto'],
  // Naturezas e Integrações
  naturezasBloqueadas: ['Naturezas bloqueadas', 'lista'],
  codigoBmaPonto: ['Código no BMA Ponto', 'texto'], codigoFolha: ['Código na folha (SCI/Planacon)', 'texto'],
} satisfies Record<string, [string, Como]>;

export type CampoEmpresa = keyof typeof CAMPOS_EMPRESA;
const CHAVES = Object.keys(CAMPOS_EMPRESA) as CampoEmpresa[];
/** O rótulo da ficha de cada campo do item. */
export const R = Object.fromEntries(CHAVES.map((k) => [k, CAMPOS_EMPRESA[k][0]])) as Record<CampoEmpresa, string>;
const como = (k: CampoEmpresa): Como => CAMPOS_EMPRESA[k][1];

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const comVirgula = (v: string) => v.replace(/(\d)\.(\d)/g, '$1,$2');
/** Da tela para o item: com vírgula, o ponto é de milhar ('1.234,5' → '1234.5'); sem vírgula, fica como está. */
const comPonto = (v: string) => (v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v);
const codigoDaOpcao = (mapa: Record<string, string>, rotulo: string) => Object.keys(mapa).find((k) => mapa[k] === rotulo) ?? '';
/** A opção da cidade no combo: "código - nome". */
export const opcaoCidade = (c: { codigo: string; nome: string } | undefined) => (c ? `${c.codigo} - ${c.nome}` : '');
/** O código de um valor "código - texto" (ou o próprio valor). */
const codigoDe = (valor: string) => valor.split(' - ')[0].trim();

type Cidades = Map<string, { codigo: string; nome: string; uf: string }>;

/** Os valores da ficha (pelo rótulo) de uma empresa, ou os padrões da empresa nova (Jurídica, ativa, sem NF-e/NFS-e, -03:00). */
export function valoresDaEmpresa(e: ItemEmpresa | null, cidades: Cidades): Valores {
  const item = e ?? { tipo: 'J', ativo: '1', ambienteNFe: '0', ambienteNFSe: '0', fusoHorario: '-03:00' };
  return Object.fromEntries(CHAVES.map((k) => {
    const v = item[k] ?? '';
    const c = como(k);
    if (typeof c === 'object') return [R[k], c[v] ?? ''];
    if (c === 'marca') return [R[k], v === '1' ? 'Sim' : ''];
    if (c === 'percentual' || c === 'valor') return [R[k], comVirgula(v)];
    if (c === 'documento') return [R[k], formatarDocumento(v)];
    if (c === 'cidade') return [R[k], opcaoCidade(cidades.get(v))];
    return [R[k], v];
  }));
}

/** O item a gravar a partir da ficha (o código vazio na empresa nova: a Function dá o seguinte). */
export function empresaDaFicha(v: Valores): ItemEmpresa {
  return Object.fromEntries(CHAVES.map((k) => {
    const valor = (v[R[k]] ?? '').trim();
    const c = como(k);
    if (typeof c === 'object') return [k, codigoDaOpcao(c, valor)];
    if (c === 'marca') return [k, valor === 'Sim' ? '1' : ''];
    if (c === 'percentual' || c === 'valor') return [k, comPonto(valor)];
    if (c === 'documento' || c === 'cep') return [k, valor.replace(/\D/g, '')];
    if (c === 'cidade') return [k, codigoDe(valor)];
    if (c === 'email') return [k, valor.toLowerCase()];
    if (c === 'lista') return [k, valor.split(/[\s,;/]+/).filter(Boolean).join(',')];
    return [k, valor];
  }));
}

const EMAIL = /^[^\s@;]+@[^\s@;]+\.[^\s@;]+(;[^\s@;]+@[^\s@;]+\.[^\s@;]+)*$/;
const PERCENTUAL = /^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/;
const VALOR = /^\d{1,12}(\.\d{1,2})?$/;

/**
 * Conferência do Gravar (as regras da Function e um pouco mais): Tipo e Descrição; CNPJ (ou CPF, na Física), CPFs e CNPJ do contador
 * válidos; CEP com 8 números; e-mails; códigos só com números; alíquotas de 0 a 100; a matriz e a empresa de transferência existem e
 * não são a própria empresa; o CNPJ não se repete.
 */
export function conferirEmpresaReal(e: ItemEmpresa, itens: ItemEmpresa[]): string {
  if (!TIPOS_EMPRESA[e.tipo]) return 'Escolha o Tipo (Física ou Jurídica).';
  if (!e.descricao) return 'Informe a Descrição.';
  if (e.descricao.length > 100) return 'A Descrição tem até 100 letras.';
  if (e.cnpj) {
    const nome = e.tipo === 'F' ? 'CPF' : 'CNPJ';
    if (e.cnpj.length !== (e.tipo === 'F' ? 11 : 14) || !normalizarDocumento(e.cnpj)) return `${nome} inválido.`;
    const outra = itens.find((i) => i.codigo !== e.codigo && i.cnpj === e.cnpj);
    if (outra) return `O ${nome} já é da empresa ${outra.codigo} - ${outra.descricao}.`;
  }
  for (const k of ['cpfResponsavel', 'cpfContador'] as const) if (e[k] && (e[k].length !== 11 || !normalizarDocumento(e[k]))) return `${R[k]}: CPF inválido.`;
  if (e.cnpjContador && (e.cnpjContador.length !== 14 || !normalizarDocumento(e.cnpjContador))) return `${R.cnpjContador}: CNPJ inválido.`;
  if (e.cep && e.cep.length !== 8) return 'CEP: 8 números.';
  for (const k of CHAVES) {
    const c = como(k);
    const v = e[k];
    if (!v || typeof c === 'object') continue;
    if (c === 'email' && !EMAIL.test(v)) return `${R[k]}: um e-mail (ou vários separados por ;).`;
    if (c === 'codigo' && !/^\d{1,10}$/.test(v)) return `${R[k]}: o código, só números.`;
    if (c === 'percentual' && !PERCENTUAL.test(v)) return `${R[k]}: uma porcentagem de 0 a 100.`;
    if (c === 'valor' && !VALOR.test(v)) return `${R[k]}: um valor com até 2 casas.`;
    if (c === 'lista' && !/^\d+(,\d+)*$/.test(v)) return `${R[k]}: os códigos separados por vírgula.`;
    if (c === 'data' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${R[k]}: uma data.`;
  }
  for (const k of ['ufCrc', 'ufST', 'ufST2'] as const) if (e[k] && !/^[A-Za-z]{2}$/.test(e[k])) return `${R[k]}: a sigla do estado.`;
  for (const k of ['matriz', 'empresaTransferencia'] as const) {
    if (!e[k]) continue;
    if (e[k] === e.codigo) return `${R[k]}: não pode ser a própria empresa.`;
    if (!itens.some((i) => i.codigo === e[k])) return `${R[k]}: não existe a empresa ${e[k]}.`;
  }
  return '';
}

export type FiltroEmpresas = { texto: string; tipo: '' | 'F' | 'J'; situacao: '' | 'sim' | 'nao' };
/** Consulta: a pesquisa na descrição, na razão social, na abreviatura ou no CNPJ (com ou sem pontuação), o Tipo e a Situação, pelo código. */
export function filtrarEmpresasReais(itens: ItemEmpresa[], f: FiltroEmpresas): ItemEmpresa[] {
  const t = semAcento(f.texto.trim());
  const numeros = f.texto.replace(/\D/g, '');
  return itens.filter((e) => (!t || [e.descricao, e.razaoSocial, e.abreviatura].some((v) => semAcento(v ?? '').includes(t)) || (numeros.length > 2 && (e.cnpj ?? '').includes(numeros)) || e.codigo === f.texto.trim())
    && (!f.tipo || e.tipo === f.tipo) && (!f.situacao || (e.ativo === '1') === (f.situacao === 'sim')))
    .sort((a, b) => Number(a.codigo) - Number(b.codigo));
}
