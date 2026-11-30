import { PLANO_ORCAMENTO } from './orcamentoExemplo';

// Plano de Contas do ERP em demonstração (2026-11-30), como o cadastro "plano_contas" do ERP do Samuel (server/src/erp/
// cadastros/financeiro.ts; CL_/CD_ContabilidadePlanoContas do Elevor): as mesmas contas do Orçamento Financeiro
// (PLANO_ORCAMENTO, as contas dos títulos, do banco e das projeções de exemplo) com os campos da ficha. A árvore sai da
// classificação (4 > 4.4 > 4.4.01); só conta analítica recebe lançamento. "Não Considerar no Painel Orçamento" é o mesmo
// `foraOrcamento` que o Orçamento usa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_PLANO = 'Demonstração: o plano de contas é o dos títulos, do banco e do orçamento de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
export const TIPOS_DESPESA = ['Custos Variáveis', 'Custos Fixos', 'Outras Receitas', 'Custos Financeiros', 'Despesas', 'Receita', 'Receita Financeira',
  'Receita Investimentos', 'Nenhum', 'Investimentos'];
export const TIPOS_CONTA = ['Conta do Ativo', 'Conta do Passivo', 'Conta do Patrimônio Liquido', 'Conta de Resultado', 'Conta de Compensação', 'Outras'];
export const ESPECIFICOS = ['N/D', 'Clientes/Fornecedores', 'Bancos'];
/** As caixas de marcar da ficha, na ordem do Elevor. */
export const MARCAS_PLANO = ['Bloquear Lançamentos Financeiros', 'Bloquear Lançamentos Manuais na Contabilidade', 'Não Listar no Relatório Fluxo Caixa',
  'Não Listar no Relatório Analise Despesas/Receitas', 'Não Listar no Painel Financeiro', 'Não Considerar no Painel Orçamento', 'Não Listar no Livro Fiscal Caixa',
  'Não Listar na ECD', 'Incluir na EFD', 'Não Listar no Demonstrativo de Rendimentos'];

export type ContaPlano = {
  id: number; classificacao: string; descricao: string; analitica: boolean; grau: number; destino: string; referencial: string; referencialEcd: string;
  tipoDespesa: string; tipoConta: string; natureza: 'Devedora' | 'Credora'; especifico: string; agrupamento: string; contaIntegracao: string; marcas: string[];
};

/** Tipo de despesa, tipo de conta e natureza pelo grupo da classificação (o mais específico primeiro). */
const PERFIS: Array<[string, string, string, 'Devedora' | 'Credora']> = [
  ['1.3', 'Nenhum', 'Conta do Ativo', 'Devedora'], ['2.2', 'Nenhum', 'Conta do Passivo', 'Credora'],
  ['1.1', 'Receita', 'Conta de Resultado', 'Credora'], ['1.2', 'Receita Financeira', 'Conta de Resultado', 'Credora'],
  ['2.1', 'Custos Variáveis', 'Conta de Resultado', 'Devedora'], ['3.1', 'Custos Fixos', 'Conta de Resultado', 'Devedora'],
  ['3.2', 'Custos Variáveis', 'Conta de Resultado', 'Devedora'], ['4.1', 'Custos Fixos', 'Conta de Resultado', 'Devedora'],
  ['4.2', 'Custos Fixos', 'Conta de Resultado', 'Devedora'], ['4.3', 'Despesas', 'Conta de Resultado', 'Devedora'],
  ['4.4', 'Custos Financeiros', 'Conta de Resultado', 'Devedora'], ['1', 'Receita', 'Conta de Resultado', 'Credora'],
  ['', 'Nenhum', 'Conta de Resultado', 'Devedora'],
];
const perfil = (classificacao: string) => PERFIS.find(([g]) => !g || classificacao === g || classificacao.startsWith(`${g}.`))!;

export const PLANO_CONTAS_EXEMPLO: ContaPlano[] = PLANO_ORCAMENTO.map((c) => {
  const [, tipoDespesa, tipoConta, natureza] = perfil(c.classificacao);
  const grupo = PLANO_ORCAMENTO.find((x) => x.classificacao === c.classificacao.split('.')[0]);
  return {
    id: c.id, classificacao: c.classificacao, descricao: c.descricao, analitica: c.analitica, grau: c.classificacao.split('.').length,
    destino: '', referencial: '', referencialEcd: '', tipoDespesa, tipoConta, natureza, especifico: 'N/D',
    agrupamento: c.analitica ? grupo?.descricao ?? '' : '', contaIntegracao: '',
    marcas: c.foraOrcamento ? ['Não Considerar no Painel Orçamento', 'Não Listar no Relatório Analise Despesas/Receitas'] : [],
  };
});
export const contaPlanoExemplo = (id: string | number | undefined) => PLANO_CONTAS_EXEMPLO.find((c) => String(c.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Pesquisa da consulta (como a do ERP do Samuel: classificação, descrição e agrupamento), em ordem de classificação. */
export function filtrarPlano(texto: string) {
  const t = semAcento(texto.trim());
  return PLANO_CONTAS_EXEMPLO.filter((c) => !t || [c.classificacao, c.descricao, c.agrupamento].some((v) => semAcento(v).includes(t)))
    .sort((a, b) => a.classificacao.localeCompare(b.classificacao, 'pt-BR', { numeric: true }));
}

/** Conferência do Gravar, como no ERP do Samuel: Conta e Descrição obrigatórias e a classificação sem repetir (índice único). */
export function conferirConta(dados: { id: number | null; classificacao: string; descricao: string }): string {
  const cl = dados.classificacao.trim();
  if (!cl) return 'Informe a Conta.';
  if (!dados.descricao.trim()) return 'Informe a Descrição.';
  const outra = PLANO_CONTAS_EXEMPLO.find((c) => c.classificacao === cl && c.id !== dados.id);
  return outra ? `A conta ${cl} já existe (${outra.id} - ${outra.descricao}).` : '';
}
