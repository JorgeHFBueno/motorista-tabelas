import type { Item } from '../camposFicha';

// Plano de Contas com dados reais (2026-12-08): erp-catalogos/plano-contas, da limpeza de 360-contabilidade-plano-contas
// (tools/erp-elevor/limpezaFinanceiroContas.ts). Cada conta é um item de texto (marca: '1' ou ''); o código da conta nova vem da
// Function erpCatalogoGravar. A árvore sai da classificação: a conta acima é a de classificação mais próxima que existe. Funções
// puras (sem Firebase), usadas pela consulta e pela ficha. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_DADOS_REAIS = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.';

export type Conta = Record<string, string>;

/** As marcas da ficha (rótulo do Elevor → campo do item). Ficaram fora as que nunca foram ligadas no Elevor (Incluir na EFD e Não Listar no Demonstrativo de Rendimentos). */
export const MARCAS_CONTA: Array<[string, string]> = [
  ['Bloquear Lançamentos Financeiros', 'bloquearFinanceiro'], ['Bloquear Lançamentos Manuais na Contabilidade', 'bloquearContabilidade'],
  ['Não Listar no Relatório Fluxo Caixa', 'foraFluxoCaixa'], ['Não Listar no Relatório Analise Despesas/Receitas', 'foraAnaliseDespesas'],
  ['Não Listar no Painel Financeiro', 'foraPainelFinanceiro'], ['Não Considerar no Painel Orçamento', 'foraOrcamento'],
  ['Não Listar no Livro Fiscal Caixa', 'foraLivroCaixa'], ['Não Listar na ECD', 'foraECD'],
];
/** Tipo Conta: o código do Elevor (01 a 06) com o nome, na ordem da ficha do Elevor. */
export const OPCOES_TIPO_CONTA = ['01 - Conta do Ativo', '02 - Conta do Passivo', '03 - Conta do Patrimônio Liquido', '04 - Conta de Resultado',
  '05 - Conta de Compensação', '06 - Outras'];
/** Tipo Despesa: o código do Elevor (0 a 9); o nome de cada código ainda será conferido no Elevor. */
export const OPCOES_TIPO_DESPESA = Array.from({ length: 10 }, (_, n) => String(n));
const NATUREZAS: Array<[string, string]> = [['D', 'Devedora'], ['C', 'Credora']];
/** Específico: o nome na ficha e o código do Elevor (subgrupo N, C ou B), na mesma ordem. */
const ESPECIFICOS = ['N/D', 'Clientes/Fornecedores', 'Bancos'];
const CODIGOS_ESPECIFICO = ['N', 'C', 'B'];

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const porClassificacao = (a: Conta, b: Conta) => a.conta.localeCompare(b.conta, 'pt-BR', { numeric: true });
export const grauDaConta = (conta: string) => (conta.trim() ? conta.trim().split('.').length : 0);

/** A conta acima pela classificação: a mais próxima que existe (o plano do Elevor tem lacunas, como 6 > 6.1.1.01.01). */
export function contaAcima(conta: string, contas: Conta[]): Conta | undefined {
  const partes = conta.split('.');
  for (let n = partes.length - 1; n > 0; n--) {
    const acima = contas.find((c) => c.conta === partes.slice(0, n).join('.'));
    if (acima) return acima;
  }
  return undefined;
}

/** Pesquisa da consulta (classificação ou descrição, sem acento), em ordem da classificação. */
export function filtrarContas(contas: Conta[], texto: string): Conta[] {
  const t = semAcento(texto.trim());
  return contas.filter((c) => !t || [c.conta, c.descricao].some((v) => semAcento(v ?? '').includes(t))).sort(porClassificacao);
}

/** As opções do Destino (Resultado): as contas analíticas, "código - classificação descrição". */
export const opcoesDestino = (contas: Conta[]) => contas.filter((c) => c.analitica === '1').sort(porClassificacao).map((c) => `${c.codigo} - ${c.conta} ${c.descricao}`);

/** Os campos da ficha, na ordem do Elevor (Graus e Conta Acima saem da classificação e só aparecem). */
export function camposDaConta(contas: Conta[]): Item[] {
  return [
    { rotulo: 'Código', largura: 'curto', desabilitado: true },
    { rotulo: 'Conta', largura: 'medio', ajuda: 'a classificação, na máscara 9.9.9.99.99 (ex.: 3.3.2.01.05)' },
    { rotulo: 'Descrição', largura: 'medio' },
    { rotulo: 'Graus', largura: 60, desabilitado: true },
    { rotulo: 'Conta Acima', largura: 'medio', desabilitado: true },
    { rotulo: 'Destino (Resultado)', tipo: 'opcoes', opcoes: opcoesDestino(contas), largura: 'cheio' },
    { rotulo: 'Tipo Despesa', tipo: 'opcoes', opcoes: OPCOES_TIPO_DESPESA, largura: 60, ajuda: 'o código do Elevor; o nome de cada código ainda será conferido no Elevor' },
    { rotulo: 'Tipo Conta', tipo: 'opcoes', opcoes: OPCOES_TIPO_CONTA, largura: 'medio' },
    { rotulo: 'Plano Conta', tipo: 'radio', opcoes: NATUREZAS.map(([, nome]) => nome) },
    { rotulo: 'Análise', tipo: 'radio', opcoes: ['Sintética', 'Analítica'] },
    { rotulo: 'Específico', tipo: 'radio', opcoes: ESPECIFICOS },
    ...MARCAS_CONTA.map(([rotulo]): Item => ({ rotulo, tipo: 'caixa' })),
  ];
}

/** Os valores da ficha (rótulo → texto) de uma conta; `copia` limpa o código. Sem conta: os padrões do ERP. */
export function valoresDaConta(c: Conta | null, contas: Conta[], copia = false): Record<string, string> {
  if (!c) return { 'Tipo Despesa': '0', 'Tipo Conta': OPCOES_TIPO_CONTA[3], 'Plano Conta': 'Devedora', Análise: 'Analítica', Específico: ESPECIFICOS[0] };
  const acima = contaAcima(c.conta, contas.filter((x) => x.codigo !== c.codigo));
  const destino = contas.find((x) => x.codigo === c.destino);
  return {
    Código: copia ? '' : c.codigo, Conta: c.conta, Descrição: c.descricao, Graus: String(grauDaConta(c.conta)),
    'Conta Acima': acima ? `${acima.conta} ${acima.descricao}` : '',
    'Destino (Resultado)': destino ? `${destino.codigo} - ${destino.conta} ${destino.descricao}` : '', 'Tipo Despesa': c.tipoDespesa,
    'Tipo Conta': OPCOES_TIPO_CONTA.find((o) => o.startsWith(`${c.tipoConta} -`)) ?? '',
    'Plano Conta': NATUREZAS.find(([cod]) => cod === c.natureza)?.[1] ?? '', Análise: c.analitica === '1' ? 'Analítica' : 'Sintética',
    Específico: ESPECIFICOS[CODIGOS_ESPECIFICO.indexOf(c.especifico)] ?? '',
    ...Object.fromEntries(MARCAS_CONTA.map(([rotulo, campo]) => [rotulo, c[campo] === '1' ? 'Sim' : ''])),
  };
}

const codigoDe = (valor: string) => valor.split(' - ')[0].trim();

/** O item a gravar, a partir dos valores lidos da ficha (o código vazio na conta nova: a Function dá). */
export function contaDaFicha(v: Record<string, string>): Conta {
  const valor = (rotulo: string) => (v[rotulo] ?? '').trim();
  return {
    codigo: valor('Código'), conta: valor('Conta'), descricao: valor('Descrição'), analitica: valor('Análise') === 'Analítica' ? '1' : '',
    tipoConta: codigoDe(valor('Tipo Conta')), natureza: NATUREZAS.find(([, nome]) => nome === valor('Plano Conta'))?.[0] ?? '',
    tipoDespesa: valor('Tipo Despesa'), especifico: CODIGOS_ESPECIFICO[ESPECIFICOS.indexOf(valor('Específico'))] ?? '',
    destino: codigoDe(valor('Destino (Resultado)')),
    ...Object.fromEntries(MARCAS_CONTA.map(([rotulo, campo]) => [campo, v[rotulo] === 'Sim' ? '1' : ''])),
  };
}

/**
 * Conferência da conta com o plano (a mesma da Function erpCatalogoGravar, para avisar antes de gravar): classificação na máscara e
 * sem repetir; a conta acima existe (fora do primeiro grau) e é sintética; conta com contas abaixo não fica analítica nem muda de
 * classificação; o destino existe.
 */
export function conferirContaNoPlano(item: Conta, contas: Conta[]): string {
  if (!item.conta) return 'Informe a Conta.';
  if (!/^\d(\.\d(\.\d(\.\d{2}(\.\d{2})?)?)?)?$/.test(item.conta)) return 'Conta: a classificação na máscara 9.9.9.99.99.';
  if (!item.descricao) return 'Informe a Descrição.';
  if (!/^\d$/.test(item.tipoDespesa)) return 'Informe o Tipo Despesa.';
  if (!item.natureza) return 'Informe o Plano Conta (Devedora ou Credora).';
  if (!item.especifico) return 'Informe o Específico.';
  const outras = contas.filter((c) => c.codigo !== item.codigo);
  const igual = outras.find((c) => c.conta === item.conta);
  if (igual) return `A conta ${item.conta} já existe (${igual.codigo} - ${igual.descricao}).`;
  const acima = contaAcima(item.conta, outras);
  if (item.conta.includes('.') && !acima) return `Não existe a conta ${item.conta.split('.')[0]}, acima da ${item.conta}.`;
  if (acima?.analitica === '1') return `A conta ${acima.conta} é analítica: não pode ter contas abaixo.`;
  const antes = contas.find((c) => item.codigo && c.codigo === item.codigo);
  const abaixo = (conta: string) => outras.some((c) => c.conta.startsWith(`${conta}.`));
  if (antes && antes.conta !== item.conta && abaixo(antes.conta)) return `A conta ${antes.conta} tem contas abaixo: a classificação não muda.`;
  if (item.analitica === '1' && abaixo(item.conta)) return `A conta ${item.conta} tem contas abaixo: fica sintética.`;
  if (item.destino && !outras.some((c) => c.codigo === item.destino)) return `Não existe a conta de destino ${item.destino}.`;
  return '';
}
