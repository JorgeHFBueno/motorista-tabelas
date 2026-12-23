import { EMPRESAS, precoNaTabela, produtoExemplo } from '../estoques/estoquesExemplo';
import { FASES_EXEMPLO, OBRAS_EXEMPLO } from '../obras/obrasExemplo';
import { PESSOAS_EXEMPLO, VENDEDORES_EXEMPLO } from '../pessoas/pessoasExemplo';

// Pedidos do ERP em demonstração (2026-12-02): Novo Pedido (CD_Pedidos), Consulta de Pedidos (CL_Pedidos), Painel de Pedidos
// (CL_PedidosPainel), Configurador de Status (CL_PedidosStatus) e os relatórios de Pedidos e Carteira a Entregar, copiados do ERP
// do Samuel (web/src/erp/pedidos/*.tsx, server/src/erp/rotas_1a.ts e rotas_pedidos.ts, cadastros/comercial.ts e
// relatorios/comercial.ts). Os pedidos abaixo são exemplos feitos para bater com as outras telas: clientes, fornecedores e
// vendedores das Pessoas, produtos e preços da TABELA OBRAS, obras e fases das Obras, naturezas das notas, centros de custo, e o
// "a entregar" das peças (e o "a receber" do cimento e do aditivo) na ficha do produto é o saldo destes pedidos. O entregue é a soma
// das expedições finalizadas de exemplo (expedicoesDados.ts); não há OP nem nota de saída na demonstração, e as notas faturadas vêm
// prontas no exemplo.
// Desde 2026-12-23 os pedidos são reais (pedidosErp.ts) e gravam (FormPedido.tsx); estes exemplos servem às telas que ainda são de demonstração
// (Nova expedição, Emissão de Nota, Gerencial e a OP). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

// ---------------- pedidos ----------------

export type FasePedido = { pavimento: number | null; fase: number | null; subfase: number | null; quantidade: number; entregue: number };
export type ItemPedido = {
  item: number; produto: number; quantidade: number; entregue: number; valorUnitario: number; desconto: number; dataEntrega: string; observacao: string; fases: FasePedido[];
};
export type PagamentoPedido = { forma: string; banco: number | null; valor: number };
export type PedidoExemplo = {
  numero: number; empresa: number; tipo: 'V' | 'C'; status: number; data: string; dataEntrega: string; cliente: number; vendedor: string;
  natureza: number | null; centro: number | null; obra: number | null; numeroOrigem: string; desconto: number; acrescimo: number; frete: number;
  observacoes: string; observacoesAdicionais: string; situacao: 'normal' | 'cancelado'; motivoCancelamento: string;
  /** Notas (de saída ou de compra) ligadas ao pedido: o "Faturados" da consulta. */
  notas: number[];
  itens: ItemPedido[];
  descontoPontualidade: number; formaModo: 'S' | 'D'; forma: string; pagamentos: PagamentoPedido[];
  tipoEntrega: 'E' | 'R'; transportador: number | null; modalidadeFrete: string; placa: string; ufPlaca: string; expedicao: string;
  volumesQuantidade: string; sequenciaEntrega: string; volumesNumeracao: string; dataSaida: string; horaSaida: string; volumesEspecie: string;
};

/** "Frete por Conta" da Emissão de Nota. */
export const MODALIDADES_FRETE: Array<[string, string]> = [
  ['0', 'Contratação do Frete por conta do Remetente (CIF)'], ['1', 'Contratação do Frete por conta do Destinatário (FOB)'],
  ['2', 'Contratação do Frete por conta de Terceiros'], ['3', 'Transporte Próprio por conta do Remetente'],
  ['4', 'Transporte Próprio por conta do Destinatário'], ['9', 'Sem Ocorrência de Transporte'],
];

export const totalItem = (i: Pick<ItemPedido, 'quantidade' | 'valorUnitario' | 'desconto'>) => r2(i.quantidade * i.valorUnitario - i.desconto);
/** Valor Total do pedido: produtos − desconto + acréscimo + frete (o valor líquido do ERP do Samuel). */
export const valorPedido = (p: Pick<PedidoExemplo, 'itens' | 'desconto' | 'acrescimo' | 'frete'>) =>
  r2(p.itens.reduce((s, i) => s + totalItem(i), 0) - p.desconto + p.acrescimo + p.frete);
const preco = (codigo: number, tipo: 'V' | 'C') => { const p = produtoExemplo(codigo)!; return tipo === 'V' ? precoNaTabela(p, 1)! : p.custo; };
const item = (produto: number, quantidade: number, entregue: number, tipo: 'V' | 'C', extra: Partial<ItemPedido> = {}): Omit<ItemPedido, 'item'> => ({
  produto, quantidade, entregue, valorUnitario: preco(produto, tipo), desconto: 0, dataEntrega: '', observacao: '', fases: [], ...extra,
});
const fase = (pavimento: string, fase_: string, subfase: string, quantidade: number, entregue: number): FasePedido => {
  const id = (d: string) => FASES_EXEMPLO.find((f) => f.descricao === d)?.id ?? null;
  return { pavimento: id(pavimento), fase: id(fase_), subfase: id(subfase), quantidade, entregue };
};
const BASE: Omit<PedidoExemplo, 'numero' | 'tipo' | 'status' | 'data' | 'cliente' | 'itens'> = {
  empresa: 1, dataEntrega: '', vendedor: '', natureza: null, centro: null, obra: null, numeroOrigem: '', desconto: 0, acrescimo: 0, frete: 0,
  observacoes: '', observacoesAdicionais: '', situacao: 'normal', motivoCancelamento: '', notas: [], descontoPontualidade: 0, formaModo: 'D', forma: '',
  pagamentos: [], tipoEntrega: 'E', transportador: null, modalidadeFrete: '9', placa: '', ufPlaca: '', expedicao: '', volumesQuantidade: '',
  sequenciaEntrega: '', volumesNumeracao: '', dataSaida: '', horaSaida: '', volumesEspecie: '',
};
type Montar = Partial<PedidoExemplo> & Pick<PedidoExemplo, 'numero' | 'tipo' | 'status' | 'data' | 'cliente'> & {
  linhas: Array<Omit<ItemPedido, 'item'>>;
  /** Forma de pagamento detalhada com o valor total do pedido, em partes iguais (a última leva os centavos). */
  parcelas?: { forma: string; banco: number; vezes: number };
};
function montar(m: Montar): PedidoExemplo {
  const { linhas, parcelas, ...resto } = m;
  const p: PedidoExemplo = { ...BASE, ...resto, itens: linhas.map((l, i) => ({ ...l, item: i + 1 })) };
  if (parcelas) {
    const total = valorPedido(p);
    const parte = r2(total / parcelas.vezes);
    p.pagamentos = Array.from({ length: parcelas.vezes }, (_, i) => ({
      forma: parcelas.forma, banco: parcelas.banco, valor: i === parcelas.vezes - 1 ? r2(total - parte * (parcelas.vezes - 1)) : parte,
    }));
  }
  return p;
}

const [PILAR, VIGA, LAJE, CIMENTO, ADITIVO, BRITA] = [2001, 2002, 2003, 1001, 1004, 1003];
const [CONSTRUTORA, CONDOMINIO, MARIA, AREIAL, CONCRETO, TRANSPORTES] = [1021, 1350, 1157, 1088, 1312, 1102];
const [OBRA_CENTRO, RESIDENCIAL] = [1, 2];
const [FABRICA, COMERCIAL, OBRAS] = [1, 3, 4];
const [VENDA, COMPRA_IND] = [4, 1];
const CONTA_MOVIMENTO_1 = 2;

export const PEDIDOS_EXEMPLO: PedidoExemplo[] = [
  montar({
    numero: 1201, tipo: 'V', status: 5, data: '2026-09-15', dataEntrega: '2026-10-10', cliente: CONSTRUTORA, vendedor: 'Ana Exemplo', natureza: VENDA,
    centro: OBRAS, obra: OBRA_CENTRO, numeroOrigem: 'OC-2026-097', notas: [4525],
    linhas: [item(PILAR, 10, 10, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'PILARES', 10, 10)] }), item(VIGA, 4, 4, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'VIGAS', 4, 4)] })],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 2 }, transportador: TRANSPORTES, modalidadeFrete: '0', placa: 'ABC1D23', ufPlaca: 'RS',
    volumesQuantidade: '14', volumesEspecie: 'PEÇAS', observacoes: 'Entrega em duas cargas, com o caminhão munck da obra.',
  }),
  montar({
    numero: 1210, tipo: 'C', status: 5, data: '2026-10-25', dataEntrega: '2026-11-03', cliente: AREIAL, natureza: COMPRA_IND, centro: FABRICA, notas: [77810],
    linhas: [item(BRITA, 60, 60, 'C', { valorUnitario: 164 })], formaModo: 'S', forma: 'boleto', tipoEntrega: 'E', modalidadeFrete: '0',
  }),
  montar({
    numero: 1215, tipo: 'V', status: 3, data: '2026-10-20', dataEntrega: '2026-12-15', cliente: CONSTRUTORA, vendedor: 'Ana Exemplo', natureza: VENDA,
    centro: OBRAS, obra: OBRA_CENTRO, numeroOrigem: 'OC-2026-118', desconto: 1500,
    linhas: [
      item(PILAR, 12, 6, 'V', { fases: [fase('1º PAVIMENTO', 'ESTRUTURA', 'PILARES', 6, 6), fase('COBERTURA', 'ESTRUTURA', 'PILARES', 6, 0)] }),
      item(VIGA, 6, 4, 'V', { fases: [fase('1º PAVIMENTO', 'ESTRUTURA', 'VIGAS', 4, 4), fase('COBERTURA', 'ESTRUTURA', 'VIGAS', 2, 0)] }),
      item(LAJE, 20, 12, 'V', { dataEntrega: '2026-12-15', fases: [fase('1º PAVIMENTO', 'ESTRUTURA', 'LAJES', 12, 12), fase('COBERTURA', 'ESTRUTURA', 'LAJES', 8, 0)] }),
    ],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 3 }, transportador: TRANSPORTES, modalidadeFrete: '0',
    observacoes: 'Cobertura só depois da liberação do engenheiro da obra.',
  }),
  montar({
    numero: 1219, tipo: 'V', status: 1, data: '2026-10-28', cliente: MARIA, vendedor: 'Carlos Modelo', natureza: VENDA, centro: COMERCIAL,
    situacao: 'cancelado', motivoCancelamento: 'Cliente desistiu da compra', linhas: [item(LAJE, 2, 0, 'V')], formaModo: 'S', forma: 'a_prazo', tipoEntrega: 'R',
  }),
  montar({
    numero: 1222, tipo: 'V', status: 2, data: '2026-11-10', dataEntrega: '2027-01-20', cliente: CONDOMINIO, vendedor: 'Vendas Internas', natureza: VENDA,
    centro: OBRAS, obra: RESIDENCIAL, frete: 1800,
    linhas: [item(VIGA, 2, 0, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'VIGAS', 2, 0)] }), item(LAJE, 4, 0, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'LAJES', 4, 0)] })],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 1 }, modalidadeFrete: '0', observacoesAdicionais: 'Acesso pela rua lateral do condomínio.',
  }),
  montar({
    numero: 1226, tipo: 'V', status: 4, data: '2026-11-18', dataEntrega: '2026-12-05', cliente: CONSTRUTORA, vendedor: 'Ana Exemplo', natureza: VENDA,
    centro: OBRAS, obra: OBRA_CENTRO, numeroOrigem: 'OC-2026-131', linhas: [item(PILAR, 2, 0, 'V', { fases: [fase('COBERTURA', 'ESTRUTURA', 'PILARES', 2, 0)] })],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 1 }, transportador: TRANSPORTES, modalidadeFrete: '0',
  }),
  montar({
    numero: 1228, tipo: 'C', status: 2, data: '2026-11-24', dataEntrega: '2026-12-10', cliente: CONCRETO, natureza: COMPRA_IND, centro: FABRICA,
    linhas: [item(CIMENTO, 20000, 0, 'C')], parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 2 }, modalidadeFrete: '0',
  }),
  montar({
    numero: 1231, tipo: 'C', status: 1, data: '2026-11-30', cliente: CONCRETO, natureza: COMPRA_IND, centro: FABRICA, linhas: [item(ADITIVO, 1000, 0, 'C')],
    formaModo: 'S', forma: 'boleto', observacoes: 'Cotação: confirmar o prazo de entrega.',
  }),
];
export const pedidoExemplo = (numero: string | number | undefined) => PEDIDOS_EXEMPLO.find((p) => String(p.numero) === String(numero)) ?? null;
export const pessoaDoPedido = (p: Pick<PedidoExemplo, 'cliente'>) => PESSOAS_EXEMPLO.find((x) => x.codigo === p.cliente) ?? null;
export const obraDoPedido = (p: Pick<PedidoExemplo, 'obra'>) => OBRAS_EXEMPLO.find((o) => o.id === p.obra) ?? null;

/** Número digitado como no ERP: "1.234,5" ou "1234.5". */
export const lerValor = (s: string) => Number(String(s).trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
// ---------------- listas das telas ----------------

export const VENDEDORES = VENDEDORES_EXEMPLO.map(([nome, , , ativo]) => ({ nome, ativo: ativo === 'Sim' }));
export const CLIENTES_PEDIDO = PESSOAS_EXEMPLO.filter((p) => p.papeis.includes('cliente'));
export const TRANSPORTADORES = PESSOAS_EXEMPLO.filter((p) => p.papeis.includes('transportador'));
export { EMPRESAS as EMPRESAS_PEDIDO };
