/* Limpeza de Bancos/Caixa (2026-12-08; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp" e
 * "Credenciais e certificados (decisão 2026-12-08)"): 360-bancos (+ 360-bancos-empresas) → erp-catalogos/contas-bancarias. Função
 * pura: o limpar.ts lê as 360-* e grava. Cada item é um mapa de texto: booleanos '1' ou ''; números com ponto decimal; as
 * empresas da conta em '1/3'. Os códigos de outros cadastros (empresa, plano de contas, cliente, a própria conta) ficam como o
 * código do Elevor.
 *
 * Credenciais FORA (decisão do responsável): a limpeza lê só as colunas desta lista, pelo nome, e nunca percorre a linha inteira;
 * as 23 colunas cifradas (Exicon, intermediador de pagamento, Pix, API do banco, chave de transação, Jti) não são lidas, nem
 * decifradas, nem passadas adiante. O saldo também não entra: vem dos movimentos (módulo Financeiro). */
import type { Linha } from './bruto360';

type Item = Record<string, string>;

const texto = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const verdade = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true';
const marca = (v: unknown) => (verdade(v) ? '1' : '');
/** Código de outro cadastro: '' quando não vem (null, '', '0' ou '-1'). */
const codigoOuVazio = (v: unknown) => (['', '0', '-1', 'null'].includes(texto(v)) ? '' : texto(v));
/** Número do Elevor (às vezes texto) em texto com ponto; vazio quando não vem ou é zero (sem multa, sem desconto, sem taxa). */
const decimalOuVazio = (v: unknown) => {
  const t = texto(v).replace(',', '.');
  return t === '' || Number(t) === 0 ? '' : String(Number(t));
};
/** Data do Elevor ('2025-12-11T17:23:02.000') no dia ('2025-12-11'). */
const dia = (v: unknown) => texto(v).slice(0, 10);
const semSinais = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** TipoBanco do Elevor → o rótulo da ficha (o mesmo do ERP do Samuel). Tipo fora daqui para a limpeza. */
export const TIPOS_CONTA_ELEVOR: Record<string, string> = {
  C: 'Caixa', B: 'Banco(Conta Corrente)', A: 'Banco(Conta Aplicação)', H: 'Cheques', O: 'Outros',
};

/**
 * Família dos campos de cobrança. O Elevor tem os campos na forma genérica (Cobranca*) e repetidos por banco (Sicredi*, BB*,
 * Banrisul*…); a marca CobrancaUsaCamposGenericos diz qual vale. Sem a marca, a família é a do banco, pelo número: só a do Sicredi
 * está confirmada nos dados (as duas contas Sicredi com boleto); outro banco sem a marca para a limpeza.
 */
export const FAMILIAS_COBRANCA: Record<string, string> = { 748: 'Sicredi' };
export function familiaCobranca(b: Linha): string {
  if (verdade(b.CobrancaUsaCamposGenericos)) return 'Cobranca';
  const familia = FAMILIAS_COBRANCA[codigoOuVazio(b.NumeroBanco)];
  if (!familia) throw new Error(`Bancos/Caixa: ${texto(b.Cod)} sem campos genéricos de cobrança e sem família para o banco ${texto(b.NumeroBanco) || 'vazio'}.`);
  return familia;
}

/** Os campos de cobrança, pelo sufixo da coluna na família escolhida (a família que não tem a coluna fica vazia). */
function cobranca(b: Linha) {
  const f = familiaCobranca(b);
  const col = (sufixo: string) => b[`${f}${sufixo}`];
  const aceite = texto(col('Aceite')).toUpperCase();
  return {
    aceite: aceite === 'S' || aceite === 'N' ? aceite : '', codigoCedente: texto(col('CodigoCedente')), posto: codigoOuVazio(col('Posto')),
    codigoDesconto: codigoOuVazio(col('CodigoDesconto')), desconto: decimalOuVazio(col('Desconto')),
    codigoJurosMora: codigoOuVazio(col('CodigoJurosMora')), jurosMoraDia: decimalOuVazio(col('ValorJurosMoraDia')), multa: decimalOuVazio(col('Multa')),
    codigoProtesto: codigoOuVazio(col('CodigoProtesto')), diasProtesto: codigoOuVazio(col('NumeroDiasProtesto')), carteira: texto(col('Carteira')),
    convenio: texto(col('Convenio')), sequenciaArquivo: codigoOuVazio(col('SequenciaArquivo')), versaoLayout: texto(col('VersaoLayout')),
    versaoLayoutLote: texto(col('VersaoLayoutLote')), codigoLiquidacao: texto(col('CodigoLiquidacao')),
  };
}

/** Escolha do Elevor que vem como código ('0' quando não vem), conferida contra os códigos que a ficha conhece. */
function escolha(codigo: string, campo: string, v: unknown, conhecidos: string[]): string {
  const c = texto(v) || '0';
  if (!conhecidos.includes(c)) throw new Error(`Bancos/Caixa: ${codigo} com ${campo} ${c}, sem de-para.`);
  return c;
}

/**
 * 360-bancos + 360-bancos-empresas → { codigo, descricao, tipo, empresa, empresas, banco, bancoDigito, agencia, agenciaDigito,
 * conta, contaDigito, planoContas, lancamentosDe, lancamentosAte, texto, mensagemRecibo, nossoNumero, convenioFebraban,
 * integrarPdv, planoContasIntegracao, emiteBoleto, controlarFechamentoCaixa, dadosConciliacao, utilizarPix, ativo,
 * descricaoCedente, cnpjCedente, enderecoCedente, bancoLiquidacao, comunicacao, downloadXmlNfe, aceite, codigoCedente, posto,
 * codigoDesconto, desconto, codigoJurosMora, jurosMoraDia, multa, codigoProtesto, diasProtesto, carteira, convenio,
 * sequenciaArquivo, versaoLayout, versaoLayoutLote, codigoLiquidacao, taxaBoleto, emissorBoleto, extensaoArquivo,
 * emissaoProtesto, avalista }.
 * - `tipo`: a letra do Elevor (TIPOS_CONTA_ELEVOR). `empresa`: a Empresa Padrão (CodEmpresas; 0 = nenhuma); `empresas`: as da
 *   360-bancos-empresas, separadas por '/' (vazio = todas).
 * - `comunicacao` (TipoComunicacao 1 Arquivo CNAB, 2 API), `emissorBoleto` (EmissorBoletos), `extensaoArquivo` (ExtensaoArquivo)
 *   e `dadosConciliacao` (TipoDadosConciliacaoBancaria): o código do Elevor, '0' quando não vem.
 * - Cobrança: a família preenchida (familiaCobranca).
 * - `ativo`: '1' em todas (o Elevor não desativa contas).
 * Saem: as credenciais (não lidas); a configuração da API do banco e do Pix (URLs, versões, ambiente, validade da chave,
 * QR Code, agrupar lançamentos Pix), que volta quando o ERP falar com o banco; o saldo (Saldo, SaldoReal, SaldoInicialFluxoCaixa)
 * e o nosso número máximo; as famílias de cobrança não escolhidas e os layouts (240 em todas); as colunas antigas repetidas
 * (Aceite, Carteira, Convenio, Posto…); o layout de impressão de cheque (0 em todas, sem de-para); e o resto vazio em todas.
 */
export function contasBancariasDoElevor(bancos: Linha[], empresas: Linha[]): Item[] {
  const codigos = new Set(bancos.map((b) => texto(b.Cod)));
  const porConta = new Map<string, Set<string>>();
  for (const e of empresas) {
    const conta = texto(e.CodBancos);
    const empresa = codigoOuVazio(e.CodEmpresas);
    if (!codigos.has(conta)) throw new Error(`Bancos/Caixa: CodBancos ${conta} não existe.`);
    if (!/^\d+$/.test(empresa)) throw new Error(`Bancos/Caixa: vínculo da conta ${conta} sem empresa.`);
    porConta.set(conta, (porConta.get(conta) ?? new Set()).add(empresa));
  }
  const itens = bancos.map((b): Item => {
    const codigo = texto(b.Cod);
    const tipo = texto(b.TipoBanco).toUpperCase();
    if (!TIPOS_CONTA_ELEVOR[tipo]) throw new Error(`Bancos/Caixa: ${codigo} com TipoBanco ${tipo || 'vazio'}, sem de-para.`);
    return {
      codigo, descricao: texto(b.Descricao), tipo, empresa: codigoOuVazio(b.CodEmpresas),
      empresas: [...(porConta.get(codigo) ?? [])].sort((x, y) => Number(x) - Number(y)).join('/'),
      banco: codigoOuVazio(b.NumeroBanco), bancoDigito: texto(b.DigitoBanco).toUpperCase(), agencia: texto(b.Agencia),
      agenciaDigito: texto(b.DigitoAgencia).toUpperCase(), conta: texto(b.Conta), contaDigito: texto(b.DigitoConta).toUpperCase(),
      planoContas: codigoOuVazio(b.CodPlanoContas), lancamentosDe: dia(b.DataLimiteLancamentosInicio), lancamentosAte: dia(b.DataLimiteLancamentosFim),
      texto: texto(b.Texto), mensagemRecibo: texto(b.MensagemRecibo), nossoNumero: codigoOuVazio(b.SequenciaNossoNumero),
      convenioFebraban: texto(b.NumeroConvenioFebraban), integrarPdv: marca(b.IntegrarPDV), planoContasIntegracao: codigoOuVazio(b.CodPlanoContasIntegracao),
      emiteBoleto: marca(b.EmiteBoleto), controlarFechamentoCaixa: marca(b.ControlarFechamentoCaixa),
      dadosConciliacao: escolha(codigo, 'TipoDadosConciliacaoBancaria', b.TipoDadosConciliacaoBancaria, ['0', '1', '2']),
      utilizarPix: marca(b.UtilizarPIX), ativo: '1',
      descricaoCedente: texto(b.DescricaoCedente), cnpjCedente: texto(b.CNPJCedente).replace(/\D/g, ''), enderecoCedente: texto(b.EnderecoCedente),
      bancoLiquidacao: codigoOuVazio(b.CodBancosLiquidacaoRetornos),
      comunicacao: escolha(codigo, 'TipoComunicacao', b.TipoComunicacao, ['1', '2']), downloadXmlNfe: marca(b.HabilitarDownloadXmlNFe),
      ...cobranca(b),
      taxaBoleto: decimalOuVazio(b.TaxaBanco), emissorBoleto: escolha(codigo, 'EmissorBoletos', b.EmissorBoletos, ['0', '1', '2']),
      extensaoArquivo: escolha(codigo, 'ExtensaoArquivo', b.ExtensaoArquivo, ['0', '1', '2']), emissaoProtesto: marca(b.EmissaoProtesto),
      avalista: codigoOuVazio(b.CodClientesAvalista),
    };
  });
  return conferirContas(itens);
}

/** Confere código numérico sem repetir, descrição sem repetir (sem acento, espaço e pontuação, como a Function) e as contas citadas. */
function conferirContas(itens: Item[]): Item[] {
  const codigos = new Set<string>();
  const nomes = new Map<string, string>();
  for (const i of itens) {
    if (!/^\d+$/.test(i.codigo)) throw new Error(`Bancos/Caixa: Cod inválido (${i.codigo}).`);
    if (codigos.has(i.codigo)) throw new Error(`Bancos/Caixa: Cod repetido (${i.codigo}).`);
    codigos.add(i.codigo);
    if (!i.descricao) throw new Error(`Bancos/Caixa: ${i.codigo} sem descrição.`);
    const outro = nomes.get(semSinais(i.descricao));
    if (outro) throw new Error(`Bancos/Caixa: descrição repetida (${outro} e ${i.codigo}).`);
    nomes.set(semSinais(i.descricao), i.codigo);
  }
  for (const i of itens) {
    if (i.bancoLiquidacao && !codigos.has(i.bancoLiquidacao)) throw new Error(`Bancos/Caixa: ${i.codigo} com conta de liquidação ${i.bancoLiquidacao}, que não existe.`);
  }
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}
