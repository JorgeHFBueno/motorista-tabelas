import { MOVIMENTOS_BANCO } from './fluxoExemplo';

// Cadastro de Bancos/Caixa do ERP em demonstração (2026-11-30), como o cadastro "bancos" do ERP do Samuel (server/src/erp/cadastros/
// financeiro.ts; CL_/CD_Bancos do Elevor): as contas de Bancos/Caixa com descrição, empresa padrão, banco/agência/conta e dígitos,
// saldo (a soma dos movimentos da conta), plano de contas, período limite de lançamentos, textos, tipo, as marcas, dados para a
// conciliação e os campos de cobrança. As contas de exemplo são as do Bancos/Caixa (CONTAS_BANCO) e mais a Compensação (tipo
// Outros: fica fora do saldo do fluxo de caixa), onde caem os usos de adiantamento. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_CONTAS_BANCARIAS = 'Demonstração: as contas são as do Bancos/Caixa de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
export const AJUDA_CONTAS_BANCARIAS = 'Tipo "Outros" fica fora do saldo do fluxo de caixa (ex.: caixa de transitória, encontro de contas).';
export const TIPOS_CONTA_BANCARIA = ['Caixa', 'Banco(Conta Corrente)', 'Banco(Conta Aplicação)', 'Cheques', 'Outros'];
/** Filtro Tipo da consulta, como no ERP do Samuel: Banco junta corrente e aplicação; Outros junta cheques e outros. */
export const FILTRO_TIPOS_CONTA = [
  { valor: 'Caixa', rotulo: 'Caixa', tipos: ['Caixa'] }, { valor: 'Banco', rotulo: 'Banco', tipos: ['Banco(Conta Corrente)', 'Banco(Conta Aplicação)'] },
  { valor: 'Outros', rotulo: 'Outros', tipos: ['Cheques', 'Outros'] }, { valor: '', rotulo: 'Todos', tipos: [] as string[] },
];

export type ContaBancaria = {
  id: number; descricao: string; empresa: number | null; tipo: string; banco: string; bancoDigito: string; agencia: string; agenciaDigito: string;
  conta: string; contaDigito: string; lancamentosDe: string; lancamentosAte: string; texto: string; mensagemRecibo: string; marcas: string[];
  dadosConciliacao: string; ativo: boolean;
};
const conta = (id: number, descricao: string, empresa: number | null, tipo: string, extra: Partial<ContaBancaria> = {}): ContaBancaria => ({
  id, descricao, empresa, tipo, banco: '', bancoDigito: '', agencia: '', agenciaDigito: '', conta: '', contaDigito: '', lancamentosDe: '', lancamentosAte: '',
  texto: '', mensagemRecibo: '', marcas: [], dadosConciliacao: 'Ambos', ativo: true, ...extra,
});
export const CONTAS_BANCARIAS_EXEMPLO: ContaBancaria[] = [
  conta(1, 'CAIXA GERAL', 1, 'Caixa', { marcas: ['Controlar Fechamento de Caixa'] }),
  conta(2, 'CONTA MOVIMENTO 1', 1, 'Banco(Conta Corrente)', {
    banco: '001', bancoDigito: '9', agencia: '1234', agenciaDigito: '5', conta: '12345', contaDigito: '6', lancamentosDe: '2026-11-01',
    mensagemRecibo: 'Pagamento recebido por transferência bancária.', marcas: ['Emite Boleto', 'Utilizar Pix'], dadosConciliacao: 'Arquivo',
  }),
  conta(3, 'CONTA MOVIMENTO 2', 2, 'Banco(Conta Corrente)', { banco: '748', bancoDigito: 'X', agencia: '0101', agenciaDigito: '', conta: '54321', contaDigito: '0', marcas: ['Utilizar Pix'] }),
  conta(4, 'COMPENSAÇÃO', null, 'Outros', { texto: 'Encontro de contas: uso de adiantamentos e compensações, sem dinheiro.' }),
];
export const contaBancariaExemplo = (id: string | number | undefined) => CONTAS_BANCARIAS_EXEMPLO.find((c) => String(c.id) === String(id)) ?? null;
/** Saldo da conta como o do ERP: a soma de todos os movimentos dela no Bancos/Caixa. */
export const saldoContaBancaria = (descricao: string) =>
  Math.round(MOVIMENTOS_BANCO.filter((m) => m.conta === descricao).reduce((s, m) => s + m.valor, 0) * 100) / 100;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): a pesquisa na descrição ou na conta, a Empresa padrão exata e o Tipo, pelo código. */
export function filtrarContasBancarias(f: { texto: string; empresa: string; tipo: string }) {
  const t = semAcento(f.texto.trim());
  const tipos = FILTRO_TIPOS_CONTA.find((x) => x.valor === f.tipo)?.tipos ?? [];
  return CONTAS_BANCARIAS_EXEMPLO.filter((c) => (!t || semAcento(c.descricao).includes(t) || c.conta.includes(f.texto.trim()))
    && (!f.empresa || c.empresa === Number(f.empresa)) && (!f.tipo || tipos.includes(c.tipo))).sort((a, b) => a.id - b.id);
}

/** Conferência do Gravar, como no ERP do Samuel: Descrição e Tipo obrigatórios. */
export function conferirContaBancaria(c: { descricao: string; tipo: string }): string {
  if (!c.descricao.trim()) return 'Informe a Descrição.';
  if (!TIPOS_CONTA_BANCARIA.includes(c.tipo)) return 'Escolha o Tipo.';
  return '';
}
