// As expedições (cargas) de exemplo do ERP em demonstração (2026-12-02), só os dados: ficam aqui, sem importar os pedidos, para os
// pedidos (pedidosExemplo.ts) e as telas de Expedição (expedicoesExemplo.ts) poderem usá-las sem ciclo. Cada linha da carga aponta
// para o item do pedido e, quando o item é dividido por fases da obra, para a fase (a posição dela no item). As finalizadas explicam
// o entregue dos pedidos de exemplo (a soma delas é o entregue de cada item e fase); a aberta é o "Em carga" da Carteira a Entregar.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type LinhaCarga = { pedido: number; item: number; fase: number | null; quantidade: number };
export type ExpedicaoExemplo = {
  numero: number; empresa: number; data: string; status: 'aberta' | 'finalizada'; dataFechamento: string; dataSaida: string; dataChegada: string;
  /** Tipo de Frete do ERP do Samuel: 1 CIF, 2 FOB, 3 Terceiros, 4 Próprio (remetente), 5 Próprio (destinatário), 9 Sem transporte. */
  tipoFrete: string; transportador: number | null; placa: string; ufPlaca: string; observacao: string; itens: LinhaCarga[];
};

const TRANSPORTES = 1102;
const fin = (numero: number, dia: string, saida: string, chegada: string, itens: LinhaCarga[], extra: Partial<ExpedicaoExemplo> = {}): ExpedicaoExemplo => ({
  numero, empresa: 1, data: dia, status: 'finalizada', dataFechamento: saida, dataSaida: saida, dataChegada: chegada, tipoFrete: '1', transportador: TRANSPORTES,
  placa: 'ABC1D23', ufPlaca: 'RS', observacao: '', itens, ...extra,
});
const l = (pedido: number, item: number, fase: number | null, quantidade: number): LinhaCarga => ({ pedido, item, fase, quantidade });

export const EXPEDICOES_EXEMPLO: ExpedicaoExemplo[] = [
  fin(101, '2026-10-02', '2026-10-02', '2026-10-02', [l(1201, 1, 0, 6), l(1201, 2, 0, 4)], { observacao: 'Primeira carga da Obra Centro.' }),
  fin(102, '2026-10-08', '2026-10-08', '2026-10-08', [l(1201, 1, 0, 4)]),
  fin(103, '2026-11-12', '2026-11-12', '2026-11-12', [l(1215, 1, 0, 6), l(1215, 2, 0, 4)], { placa: 'DEF2G34' }),
  fin(104, '2026-11-20', '2026-11-20', '2026-11-20', [l(1215, 3, 0, 6)]),
  fin(105, '2026-11-25', '2026-11-26', '', [l(1215, 3, 0, 6)], { placa: 'DEF2G34', observacao: 'Saiu de madrugada; aguardando a confirmação da chegada.' }),
  {
    numero: 106, empresa: 1, data: '2026-12-01', status: 'aberta', dataFechamento: '', dataSaida: '', dataChegada: '', tipoFrete: '1', transportador: TRANSPORTES,
    placa: 'ABC1D23', ufPlaca: 'RS', observacao: 'Cobertura da Obra Centro.', itens: [l(1215, 3, 1, 4), l(1226, 1, 0, 2)],
  },
];
export const expedicaoExemplo = (numero: string | number | undefined) => EXPEDICOES_EXEMPLO.find((x) => String(x.numero) === String(numero)) ?? null;

/** O que está em carga (expedições abertas, menos a `excluir`) para o item do pedido (e a fase, quando o item tem fases). */
export const emCarga = (pedido: number, item: number, fase: number | null, excluir?: number) => EXPEDICOES_EXEMPLO
  .filter((x) => x.status === 'aberta' && x.numero !== excluir).flatMap((x) => x.itens)
  .filter((i) => i.pedido === pedido && i.item === item && i.fase === fase).reduce((s, i) => s + i.quantidade, 0);
/** As expedições que levam itens do pedido. */
export const expedicoesDoPedido = (pedido: number) => EXPEDICOES_EXEMPLO.filter((x) => x.itens.some((i) => i.pedido === pedido));
