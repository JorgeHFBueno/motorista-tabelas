// Tipos de Documentos do ERP em demonstração (2026-11-30), como o cadastro "tipos_documento" do ERP do Samuel (server/src/
// erp/cadastros/financeiro.ts; FN_LancamentosTipoDocumentos do Elevor): cada tipo é de Pagar ou de Receber, com abreviatura
// e descrição, a Integração Contabilidade (conta, histórico e débito/crédito de cada valor do título) e o tipo usado quando a
// baixa gera adiantamento. Os de exemplo são os que os títulos de exemplo usam (Boleto, Duplicata, Pix), de cada lado, mais
// os de adiantamento. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_TIPOS_DOCUMENTO = 'Demonstração: os tipos de documento são os dos títulos de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
/** Os valores do título que a Integração Contabilidade lança, na ordem do Elevor. */
export const ITENS_CONTABEIS = ['Título Emitente', 'Multa (+)', 'Juros (+)', 'Juros Empréstimos (+)', 'Descontos (-)', 'Correção (+)', 'Tarifas (-)',
  'Variação (-)', 'Variação (+)', 'Devolução (+)', 'Valor Pago'];

export type TipoDocumento = {
  id: number; tipo: 'P' | 'R'; abreviatura: string; descricao: string; ativo: boolean; tipoAdiantamento: number | null;
  /** Por item contábil: conta, histórico e Débito/Crédito (vazio = não lança). */
  contabil: Record<string, { conta: string; historico: string; dc: '' | 'Débito' | 'Crédito' }>;
  naoGerarApropriacao: boolean; naoGerarBaixa: boolean;
};

const tipo = (id: number, t: 'P' | 'R', descricao: string, abreviatura: string, tipoAdiantamento: number | null = null): TipoDocumento =>
  ({ id, tipo: t, abreviatura, descricao, ativo: true, tipoAdiantamento, contabil: {}, naoGerarApropriacao: false, naoGerarBaixa: false });
export const TIPOS_DOCUMENTO_EXEMPLO: TipoDocumento[] = [
  tipo(1, 'P', 'BOLETO', 'BOL', 7), tipo(2, 'P', 'DUPLICATA', 'DP', 7), tipo(3, 'P', 'PIX', 'PIX', 7),
  tipo(4, 'R', 'BOLETO', 'BOL', 8), tipo(5, 'R', 'DUPLICATA', 'DP', 8), tipo(6, 'R', 'PIX', 'PIX', 8),
  tipo(7, 'P', 'ADIANTAMENTO A FORNECEDORES', 'ADF'), tipo(8, 'R', 'ADIANTAMENTO DE CLIENTES', 'ADC'),
];
/** Como o tipo aparece nas listas (o rótulo do ERP do Samuel: descrição - abreviatura), igual ao dos títulos de exemplo. */
export const rotuloTipoDocumento = (t: TipoDocumento) => `${t.descricao} - ${t.abreviatura}`;
export const tipoDocumentoExemplo = (id: string | number | undefined) => TIPOS_DOCUMENTO_EXEMPLO.find((t) => String(t.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): o Tipo escolhido e a pesquisa na descrição ou na abreviatura, pelo código. */
export function filtrarTiposDocumento(tipoDoc: 'P' | 'R', texto: string) {
  const t = semAcento(texto.trim());
  return TIPOS_DOCUMENTO_EXEMPLO.filter((d) => d.tipo === tipoDoc && (!t || semAcento(d.descricao).includes(t) || semAcento(d.abreviatura).includes(t)))
    .sort((a, b) => a.id - b.id);
}

/** Conferência do Gravar, como no ERP do Samuel: Tipo, Abreviatura (até 6) e Descrição obrigatórios. */
export function conferirTipoDocumento(d: { tipo: string; abreviatura: string; descricao: string }): string {
  if (d.tipo !== 'P' && d.tipo !== 'R') return 'Informe o Tipo (Pagar ou Receber).';
  if (!d.abreviatura.trim()) return 'Informe a Abreviatura.';
  if (d.abreviatura.trim().length > 6) return 'A Abreviatura tem até 6 letras.';
  if (!d.descricao.trim()) return 'Informe a Descrição.';
  return '';
}
