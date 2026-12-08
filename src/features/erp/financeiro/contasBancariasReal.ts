import { FILTRO_TIPOS_CONTA, TIPOS_CONTA_BANCARIA } from './contasBancariasExemplo';

// Bancos/Caixa com dados reais (2026-12-08): o catálogo erp-catalogos/contas-bancarias (limpeza em
// tools/erp-elevor/limpezaContasBancarias.ts; gravação pela Function erpCatalogoGravar). Aqui ficam só as regras puras das telas
// (filtro da consulta, conferência do Gravar e a troca entre os valores da ficha, pelo rótulo, e o item do catálogo, todo em
// texto), sem Firebase, para os testes. As credenciais de API e Pix do Elevor ficam fora do ERP (decisão do responsável em
// 2026-12-08), e o saldo não é guardado no cadastro: vem dos movimentos (módulo Financeiro).
// The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md.

export type ItemConta = Record<string, string>;
type Valores = Record<string, string>;

export const AVISO_CONTAS_REAL = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real. Credenciais de API e Pix ficam fora do ERP.';
export const CATALOGO_CONTAS = 'contas-bancarias';
export const CATALOGO_PLANO_CONTAS = 'plano-contas';
export const SALDO_NO_CADASTRO = 'Vem dos movimentos (módulo Financeiro)';

/** Os de-paras das escolhas (códigos do Elevor). Tipo: a letra do TipoBanco; os outros, na ordem das opções da ficha. */
const TIPO_POR_LETRA: Record<string, string> = { C: TIPOS_CONTA_BANCARIA[0], B: TIPOS_CONTA_BANCARIA[1], A: TIPOS_CONTA_BANCARIA[2], H: TIPOS_CONTA_BANCARIA[3], O: TIPOS_CONTA_BANCARIA[4] };
export const COMUNICACOES: Record<string, string> = { 1: 'Arquivo CNAB', 2: 'API' };
export const DADOS_CONCILIACAO: Record<string, string> = { 0: 'Ambos', 1: 'Arquivo', 2: 'Buscar Extrato Via API' };
export const EMISSORES_BOLETO: Record<string, string> = { 0: 'Seleciona na Emissão', 1: 'Banco Emite', 2: 'Cedente Emite' };
export const EXTENSOES_ARQUIVO: Record<string, string> = { 0: 'CRM', 1: 'REM', 2: 'TXT' };
export const rotuloTipoConta = (letra: string | undefined) => TIPO_POR_LETRA[letra ?? ''] ?? '';
const codigoDaOpcao = (mapa: Record<string, string>, rotulo: string) => Object.keys(mapa).find((k) => mapa[k] === rotulo) ?? '';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const sim = (v: string | undefined) => (v === '1' ? 'Sim' : '');
const marca = (v: string | undefined) => (v === 'Sim' ? '1' : '');
/** Número com vírgula para a tela ('0.03' → '0,03'); de volta, a vírgula vira ponto. */
const comVirgula = (v: string | undefined) => (v ?? '').replace(/(\d)\.(\d)/g, '$1,$2');
const comPonto = (v: string | undefined) => (v ?? '').trim().replace(/(\d),(\d)/g, '$1.$2');
/** O código de uma opção "código - texto" (ou o próprio valor). */
export const codigoDe = (valor: string | undefined) => (valor ?? '').split(' - ')[0].trim();
/** Códigos de empresa digitados com espaço, vírgula ou barra → '1/3'. */
export const normalizarEmpresas = (v: string | undefined) => (v ?? '').split(/[\s,;/]+/).filter(Boolean).join('/');
/** A conta e o dígito como o Elevor mostra ('1234-5'). */
export const comDigito = (numero: string | undefined, digito: string | undefined) => (numero ? `${numero}${digito ? `-${digito}` : ''}` : '');

// ---------------- Consulta

export type FiltroContas = { texto: string; empresa: string; tipo: string };
/** As empresas que aparecem nas contas (Empresa Padrão e as da conta), pelo código, para o filtro. */
export const empresasDasContas = (itens: ItemConta[]) =>
  [...new Set(itens.flatMap((c) => [c.empresa, ...(c.empresas ? c.empresas.split('/') : [])]).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
/**
 * Consulta (como a do ERP do Samuel): a pesquisa na descrição ou na conta; a Empresa (a padrão ou uma das empresas da conta); o
 * Tipo do filtro (Banco junta corrente e aplicação; Outros junta cheques e outros), pelo código.
 */
export function filtrarContasReal(itens: ItemConta[], f: FiltroContas): ItemConta[] {
  const t = semAcento(f.texto.trim());
  const tipos = FILTRO_TIPOS_CONTA.find((x) => x.valor === f.tipo)?.tipos ?? [];
  return itens.filter((c) => (!t || semAcento(c.descricao ?? '').includes(t) || (c.conta ?? '').includes(f.texto.trim()))
    && (!f.empresa || c.empresa === f.empresa || (c.empresas ?? '').split('/').includes(f.empresa))
    && (!f.tipo || tipos.includes(rotuloTipoConta(c.tipo)))).sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

// ---------------- Ficha

export const ROTULOS_CONTA = {
  codigo: 'Código', descricao: 'Descrição', empresa: 'Empresa Padrão', empresas: 'Empresas', banco: 'Nro.Banco', bancoDigito: 'Dígito do banco',
  agencia: 'Agência', agenciaDigito: 'Dígito da agência', conta: 'Conta', contaDigito: 'Dígito da conta', saldo: 'Saldo', planoContas: 'Plano Contas',
  lancamentosDe: 'Período Limite Lançamentos', lancamentosAte: 'Lançamentos até', texto: 'Texto', mensagemRecibo: 'Mensagem Recibo', tipo: 'Tipo',
  nossoNumero: 'Seq. Nosso Nro.', convenioFebraban: 'Nro. Convênio Febraban', integrarPdv: 'Integrar PDV', planoContasIntegracao: 'Plano Contas Integração',
  emiteBoleto: 'Emite Boleto', controlarFechamentoCaixa: 'Controlar Fechamento de Caixa', dadosConciliacao: 'Dados para Conciliação Bancária',
  utilizarPix: 'Utilizar Pix', ativo: 'Ativo', descricaoCedente: 'Descrição Cedente', cnpjCedente: 'CNPJ Cedente', enderecoCedente: 'Endereço Cedente',
  bancoLiquidacao: 'Banco p/ Liquidação de Retornos', comunicacao: 'Tipo Comunicação', downloadXmlNfe: 'Habilitar download XML NFE ao gerar arquivo de remessa',
  aceite: 'Aceite', codigoCedente: 'Código Cedente', posto: 'Posto', codigoDesconto: 'Código Desconto', desconto: 'Desconto %',
  codigoJurosMora: 'Código Juros Mora', jurosMoraDia: 'Valor Juros Mora Dia', multa: 'Multa', codigoProtesto: 'Código Protesto',
  diasProtesto: 'Número Dias Protesto', carteira: 'Carteira', convenio: 'Convênio', sequenciaArquivo: 'Sequência Arquivo', versaoLayout: 'Versão Layout',
  versaoLayoutLote: 'Versão Layout Lote', codigoLiquidacao: 'Código Liquidação', taxaBoleto: 'Taxa Boleto', emissorBoleto: 'Emissor Boleto',
  extensaoArquivo: 'Extensão do Arquivo', emissaoProtesto: 'Emissão Protesto/Negativação', avalista: 'Avalista',
} as const;
const R = ROTULOS_CONTA;
type Chave = Exclude<keyof typeof R, 'saldo'>;
const MARCAS: Chave[] = ['integrarPdv', 'emiteBoleto', 'controlarFechamentoCaixa', 'utilizarPix', 'ativo', 'downloadXmlNfe', 'emissaoProtesto'];
const DECIMAIS: Chave[] = ['desconto', 'jurosMoraDia', 'multa', 'taxaBoleto'];
/** Os campos com opção "código - texto" (o item guarda só o código). */
const COM_OPCAO: Chave[] = ['planoContas', 'planoContasIntegracao', 'bancoLiquidacao'];
const ESCOLHAS: Array<[Chave, Record<string, string>]> = [
  ['tipo', TIPO_POR_LETRA], ['comunicacao', COMUNICACOES], ['dadosConciliacao', DADOS_CONCILIACAO], ['emissorBoleto', EMISSORES_BOLETO],
  ['extensaoArquivo', EXTENSOES_ARQUIVO],
];
const TEXTOS = (Object.keys(R) as Array<keyof typeof R>).filter((k): k is Chave => k !== 'saldo'
  && ![...MARCAS, ...DECIMAIS, ...COM_OPCAO, ...ESCOLHAS.map(([k2]) => k2)].includes(k as Chave));

/** Os padrões da conta nova (os do ERP: Banco(Conta Corrente), Arquivo CNAB, Ambos, ativa, layout 040/020). */
const NOVA: ItemConta = {
  tipo: 'B', comunicacao: '1', dadosConciliacao: '0', emissorBoleto: '0', extensaoArquivo: '0', ativo: '1', versaoLayout: '040', versaoLayoutLote: '020',
};

/** A opção "código - texto" de um código, pela lista de opções (ou o próprio código, se não está nela). */
export const opcaoDoCodigo = (opcoes: string[], codigo: string | undefined) => (codigo ? opcoes.find((o) => codigoDe(o) === codigo) ?? codigo : '');
/** As opções com o valor atual, para a escolha não sumir quando o código não está na lista (conta sintética, catálogo vazio). */
export const opcoesComAtual = (opcoes: string[], atual: string) => (atual && !opcoes.includes(atual) ? [atual, ...opcoes] : opcoes);
/** As contas analíticas do Plano de Contas como opções ("código - classificação descrição"), na ordem da classificação. */
export const opcoesPlanoContas = (plano: ItemConta[]) => plano.filter((p) => p.analitica === '1')
  .sort((a, b) => (a.conta ?? '').localeCompare(b.conta ?? '', 'pt-BR', { numeric: true })).map((p) => `${p.codigo} - ${p.conta} ${p.descricao}`);
/** As outras contas de Bancos/Caixa como opções ("código - descrição"). */
export const opcoesContas = (contas: ItemConta[], codigo: string | undefined) =>
  contas.filter((c) => c.codigo !== codigo).map((c) => `${c.codigo} - ${c.descricao}`);

/** Os valores da ficha (pelo rótulo) de uma conta, ou os padrões da conta nova; `opcoes` dá o texto das escolhas por código. */
export function valoresConta(c: ItemConta | null, opcoes: { plano: string[]; contas: string[] }): Valores {
  const v = c ?? NOVA;
  return {
    ...Object.fromEntries(TEXTOS.map((k) => [R[k], v[k] ?? ''])), ...Object.fromEntries(MARCAS.map((k) => [R[k], sim(v[k])])),
    ...Object.fromEntries(DECIMAIS.map((k) => [R[k], comVirgula(v[k])])), ...Object.fromEntries(ESCOLHAS.map(([k, mapa]) => [R[k], mapa[v[k] ?? ''] ?? ''])),
    [R.planoContas]: opcaoDoCodigo(opcoes.plano, v.planoContas), [R.planoContasIntegracao]: opcaoDoCodigo(opcoes.plano, v.planoContasIntegracao),
    [R.bancoLiquidacao]: opcaoDoCodigo(opcoes.contas, v.bancoLiquidacao), [R.saldo]: SALDO_NO_CADASTRO,
  };
}

/** O item a gravar a partir da ficha (o código vazio na conta nova: a Function dá o seguinte). O Saldo não vai: não é do cadastro. */
export const itemDaConta = (v: Valores): ItemConta => ({
  ...Object.fromEntries(TEXTOS.map((k) => [k, (v[R[k]] ?? '').trim().replace(/\s+/g, ' ')])),
  ...Object.fromEntries(MARCAS.map((k) => [k, marca(v[R[k]])])), ...Object.fromEntries(DECIMAIS.map((k) => [k, comPonto(v[R[k]])])),
  ...Object.fromEntries(ESCOLHAS.map(([k, mapa]) => [k, codigoDaOpcao(mapa, v[R[k]] ?? '')])),
  ...Object.fromEntries(COM_OPCAO.map((k) => [k, codigoDe(v[R[k]])])),
  empresas: normalizarEmpresas(v[R.empresas]), cnpjCedente: (v[R.cnpjCedente] ?? '').replace(/\D/g, ''),
  bancoDigito: (v[R.bancoDigito] ?? '').trim().toUpperCase(), agenciaDigito: (v[R.agenciaDigito] ?? '').trim().toUpperCase(),
  contaDigito: (v[R.contaDigito] ?? '').trim().toUpperCase(), aceite: (v[R.aceite] ?? '').trim().toUpperCase(),
});

/** As regras de cada campo, as mesmas da Function (CATALOGOS['contas-bancarias']): [padrão, o que aceita]. */
const CODIGO: [RegExp, string] = [/^\d{1,10}$/, 'o código, só números'];
const DIGITO: [RegExp, string] = [/^[0-9X]$/, 'um número ou X'];
const PERCENTUAL: [RegExp, string] = [/^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/, 'uma porcentagem de 0 a 100'];
const VALOR: [RegExp, string] = [/^\d{1,9}(\.\d{1,4})?$/, 'um valor (ex.: 0,03)'];
const DATA: [RegExp, string] = [/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'uma data'];
const CODIGO_BANCO: [RegExp, string] = [/^\d{1,2}$/, 'o código do banco (até 2 números)'];
const REGRAS: Partial<Record<Chave, [RegExp, string]>> = {
  empresa: CODIGO, empresas: [/^\d+(\/\d+)*$/, 'os códigos das empresas separados por / (ex.: 1/3)'], banco: [/^\d{1,3}$/, 'o número do banco (até 3 números)'],
  bancoDigito: DIGITO, agencia: [/^\d{1,10}$/, 'só números (o dígito vai à parte)'], agenciaDigito: DIGITO,
  conta: [/^\d{1,20}$/, 'só números (o dígito vai à parte)'], contaDigito: DIGITO, planoContas: CODIGO, lancamentosDe: DATA, lancamentosAte: DATA,
  nossoNumero: [/^\d{1,20}$/, 'só números'], planoContasIntegracao: CODIGO, cnpjCedente: [/^\d{14}$/, '14 números'], bancoLiquidacao: CODIGO,
  aceite: [/^[SN]$/, 'S ou N'], posto: CODIGO, codigoDesconto: CODIGO_BANCO, desconto: PERCENTUAL, codigoJurosMora: CODIGO_BANCO, jurosMoraDia: VALOR,
  multa: PERCENTUAL, codigoProtesto: CODIGO_BANCO, diasProtesto: [/^(36[0-5]|3[0-5]\d|[12]\d\d|\d{1,2})$/, 'de 0 a 365'], sequenciaArquivo: CODIGO,
  versaoLayout: [/^\d{3}$/, 'três números (ex.: 040)'], versaoLayoutLote: [/^\d{3}$/, 'três números (ex.: 020)'], taxaBoleto: VALOR, avalista: CODIGO,
};
const TAMANHOS: Partial<Record<Chave, number>> = {
  descricao: 60, texto: 500, mensagemRecibo: 500, convenioFebraban: 20, descricaoCedente: 100, enderecoCedente: 150, codigoCedente: 20, carteira: 10,
  convenio: 20, codigoLiquidacao: 10,
};

/** Conferência do Gravar (as mesmas regras da Function): Descrição e as escolhas; cada campo no seu formato; o período em ordem. */
export function conferirContaReal(c: ItemConta): string {
  if (!c.descricao) return 'Informe a Descrição.';
  for (const [k, max] of Object.entries(TAMANHOS) as Array<[Chave, number]>) if ((c[k] ?? '').length > max) return `${R[k]}: até ${max} letras.`;
  if (!c.tipo) return 'Escolha o Tipo.';
  if (!c.comunicacao) return 'Escolha o Tipo Comunicação.';
  if (!c.dadosConciliacao) return 'Escolha os Dados para Conciliação Bancária.';
  if (!c.emissorBoleto) return 'Escolha o Emissor Boleto.';
  if (!c.extensaoArquivo) return 'Escolha a Extensão do Arquivo.';
  for (const [k, [padrao, aceita]] of Object.entries(REGRAS) as Array<[Chave, [RegExp, string]]>) if (c[k] && !padrao.test(c[k])) return `${R[k]}: ${aceita}.`;
  if (c.lancamentosDe && c.lancamentosAte && c.lancamentosDe > c.lancamentosAte) return 'Período Limite Lançamentos: o início vem antes do fim.';
  if (c.empresa && c.empresas && !c.empresas.split('/').includes(c.empresa)) return 'A Empresa Padrão precisa estar entre as Empresas.';
  return '';
}
