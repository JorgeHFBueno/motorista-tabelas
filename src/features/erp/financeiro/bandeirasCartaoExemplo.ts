// Bandeiras de Cartão do ERP em demonstração (2026-11-30), como o cadastro "bandeiras_cartao" do ERP do Samuel (server/src/erp/
// cadastros/financeiro.ts; CL_/CD_BandeirasCartao do Elevor): situação de três estados do Elevor, nome, integrador, empresa,
// administradora, as marcas, tipo de contas a receber, tipo de transação permitida, banco vinculado, plano de contas das taxas e,
// por débito e crédito, os dias para recebimento e a % de taxa. As tabelas de taxa por parcela do Elevor (Adicionar) ficaram de
// fora, como no ERP do Samuel. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_BANDEIRAS = 'Demonstração: as bandeiras são exemplos, e nada é gravado. Os dados reais virão do Elevor.';
export const SITUACOES_BANDEIRA = ['Ativo', 'Desativar apenas para novos lançamentos', 'Desativar para novos lançamentos e relatórios'];
export const TIPOS_CONTAS_RECEBER = ['Não Gerar', 'Gerar Financeiro', 'Gerar Financeiro Quitado'];
export const TIPOS_TRANSACAO = ['Todos', 'Débito', 'Crédito'];
export const CASAS_TAXA = ['Arredondar', 'Truncar no segundo dígito decimal'];
/** As marcas da ficha, na ordem do Elevor. */
export const MARCAS_BANDEIRA = ['Gerar Financeiro para Administradora', 'Obrigar ID de Transação do Cartão', 'Forma PIX',
  'Não considerar dias úteis ao gerar parcelas', 'Não Considerar no Cálculo do Prazo Médio'];

export type BandeiraCartao = {
  id: number; descricao: string; situacao: string; integrador: string; empresa: number | null; administradora: string; marcas: string[];
  contasReceber: string; transacao: string; banco: string; planoTaxas: string;
  diasDebito: number | null; taxaDebito: number | null; diasCredito: number | null; taxaCredito: number | null; casasTaxa: string;
};
const TARIFAS = '4.4.01 - TARIFAS BANCÁRIAS';
const bandeira = (id: number, descricao: string, extra: Partial<BandeiraCartao> = {}): BandeiraCartao => ({
  id, descricao, situacao: 'Ativo', integrador: '', empresa: null, administradora: '', marcas: [], contasReceber: 'Gerar Financeiro', transacao: 'Todos',
  banco: 'CONTA MOVIMENTO 1', planoTaxas: TARIFAS, diasDebito: 1, taxaDebito: 1.49, diasCredito: 30, taxaCredito: 2.99, casasTaxa: 'Truncar no segundo dígito decimal', ...extra,
});
export const BANDEIRAS_EXEMPLO: BandeiraCartao[] = [
  bandeira(1, 'VISA'), bandeira(2, 'MASTERCARD'), bandeira(3, 'ELO', { taxaCredito: 3.19 }),
  bandeira(4, 'PIX', { integrador: 'Pix', marcas: ['Forma PIX'], contasReceber: 'Gerar Financeiro Quitado', transacao: 'Débito', diasDebito: 0, taxaDebito: 0, diasCredito: null, taxaCredito: null }),
  bandeira(5, 'HIPERCARD', { situacao: 'Desativar apenas para novos lançamentos', transacao: 'Crédito', diasDebito: null, taxaDebito: null }),
];
export const bandeiraExemplo = (id: string | number | undefined) => BANDEIRAS_EXEMPLO.find((b) => String(b.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): a pesquisa no nome e a Situação exata (abre em Ativo), na ordem do nome. */
export function filtrarBandeiras(texto: string, situacao: string) {
  const t = semAcento(texto.trim());
  return BANDEIRAS_EXEMPLO.filter((b) => (!situacao || b.situacao === situacao) && (!t || semAcento(b.descricao).includes(t)))
    .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
}

/** Conferência do Gravar, como no ERP do Samuel: Nome obrigatório; dias de 0 a 365 e taxas de 0 a 100 %, quando informados. */
export function conferirBandeira(b: { descricao: string; diasDebito: string; taxaDebito: string; diasCredito: string; taxaCredito: string }): string {
  if (!b.descricao.trim()) return 'Informe o Nome do Cartão.';
  const dias = (v: string, rotulo: string) => (v.trim() && !(/^\d+$/.test(v.trim()) && Number(v) <= 365) ? `${rotulo}: um número de 0 a 365.` : '');
  const taxa = (v: string, rotulo: string) => {
    if (!v.trim()) return '';
    const n = Number(v.trim().replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) && n >= 0 && n <= 100 ? '' : `${rotulo}: uma porcentagem de 0 a 100.`;
  };
  return dias(b.diasDebito, 'Dias para Recebimento') || taxa(b.taxaDebito, '% Taxa Adm.')
    || dias(b.diasCredito, 'Dias para Recebimento (Intervalo Parcelas)') || taxa(b.taxaCredito, '% Taxa Adm. Crédito');
}
