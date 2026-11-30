// Meios de Pagamento do ERP em demonstração (2026-11-30), como o cadastro "meios_pagamento" do ERP do Samuel (server/src/erp/
// cadastros/financeiro.ts; CL_/CD_MeiosPagamento do Elevor): descrição, abreviatura, forma de pagamento e ativo. Os de exemplo
// são os do Lançamento de Títulos (MEIOS_PAGAMENTO, titulosExemplo.ts) e mais Cartão de Crédito e Cheque.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_MEIOS = 'Demonstração: os meios de pagamento são os do Lançamento de Títulos de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
/** As formas de pagamento do ERP do Samuel (as do Elevor e mais PIX, Transferência/TED, Depósito e Débito em conta). */
export const FORMAS_PAGAMENTO = ['Dinheiro', 'Cheque', 'Cartão', 'Boleto', 'A Prazo', 'PIX', 'Transferência/TED', 'Depósito', 'Débito em conta'];

export type MeioPagamento = { id: number; descricao: string; abreviatura: string; forma: string; ativo: boolean };
const meio = (id: number, descricao: string, abreviatura: string, forma: string): MeioPagamento => ({ id, descricao, abreviatura, forma, ativo: true });
export const MEIOS_EXEMPLO: MeioPagamento[] = [
  meio(1, 'BOLETO', 'BOL', 'Boleto'), meio(2, 'PIX', 'PIX', 'PIX'), meio(3, 'TRANSFERÊNCIA', 'TED', 'Transferência/TED'), meio(4, 'DINHEIRO', 'DIN', 'Dinheiro'),
  meio(5, 'CARTÃO DE CRÉDITO', 'CC', 'Cartão'), meio(6, 'CHEQUE', 'CHQ', 'Cheque'),
];
export const meioExemplo = (id: string | number | undefined) => MEIOS_EXEMPLO.find((m) => String(m.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): a pesquisa na descrição ou na abreviatura, na ordem da descrição. */
export const filtrarMeios = (texto: string) => {
  const t = semAcento(texto.trim());
  return MEIOS_EXEMPLO.filter((m) => !t || semAcento(m.descricao).includes(t) || semAcento(m.abreviatura).includes(t))
    .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
};

/** Conferência do Gravar, como no ERP do Samuel: Descrição e Forma de Pagamento obrigatórias; Abreviatura com até 6 letras. */
export function conferirMeio(m: { descricao: string; abreviatura: string; forma: string }): string {
  if (!m.descricao.trim()) return 'Informe a Descrição.';
  if (m.abreviatura.trim().length > 6) return 'A Abreviatura tem até 6 letras.';
  if (!FORMAS_PAGAMENTO.includes(m.forma)) return 'Escolha a Forma de Pagamento.';
  return '';
}
