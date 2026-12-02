import { custoMedioAtual, EMPRESAS, produtoExemplo, saldoEm } from '../estoques/estoquesExemplo';
import { obraDoPedido, pedidoExemplo, pessoaDoPedido } from '../pedidos/pedidosExemplo';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';

// Produção (MRP) do ERP em demonstração (2026-12-02): Lançamento de Produção (CD_Producoes), Consulta de Produções (CL_Producoes), Painel de
// Produções, Configurador de Status (status_producao) e os relatórios de Produções, Produtos/Componentes e Consumo Previsto × Real, como o
// ERP do Samuel (web/src/erp/producao/*.tsx, server/src/erp/rotas_producao.ts e producao.ts, relatorios/estoque.ts). As OPs de exemplo
// fecham com as outras telas: as concluídas cobrem o que os pedidos já entregaram, e as abertas somam o "Em Produção" das peças na
// Conferência de Estoques (pilar 6, viga 2, laje 10). O Kardex de exemplo não tem os movimentos das OPs. Nada é gravado.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_PRODUCAO = 'Demonstração: as ordens de produção são exemplos ligados aos pedidos de exemplo, e nada é gravado. Os dados reais virão do Elevor.';
const r2 = (v: number) => Math.round(v * 100) / 100;
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------------- status (Configurador de Status de Produção) ----------------

export type StatusProducao = { id: number; descricao: string; sequencia: number; atualizaEstoque: boolean; finalizado: boolean; painel: boolean; ativo: boolean };
/** Ao entrar num status que "atualiza estoque", a OP dá saída nos componentes e entrada no produto (uma vez só); ao sair dele, estorna. */
export const STATUS_PRODUCAO: StatusProducao[] = [
  { id: 1, descricao: 'Programada', sequencia: 1, atualizaEstoque: false, finalizado: false, painel: true, ativo: true },
  { id: 2, descricao: 'Em Produção', sequencia: 2, atualizaEstoque: false, finalizado: false, painel: true, ativo: true },
  { id: 3, descricao: 'Concluída', sequencia: 3, atualizaEstoque: true, finalizado: true, painel: false, ativo: true },
];
export const statusProducao = (id: number | string) => STATUS_PRODUCAO.find((s) => s.id === Number(id));
/** Status inicial da OP nova: o primeiro (pela sequência) que não finaliza nem atualiza estoque. */
export const STATUS_INICIAL = [...STATUS_PRODUCAO].sort((a, b) => a.sequencia - b.sequencia).find((s) => !s.finalizado && !s.atualizaEstoque)!;

// ---------------- ordens de produção ----------------

export type ComponenteOp = { produto: number; previsto: number; quantidade: number; custoMedio: number; tipoEstoque: number };
export type OrdemProducao = {
  numero: number; empresa: number; produto: number; quantidade: number; status: number; situacao: 'normal' | 'cancelada'; motivoCancelamento: string;
  abertura: string; previsao: string; fechamento: string; cliente: number | null; observacao: string; estoqueAtualizado: boolean;
  tipoEstoqueProduto: number; tipoEstoqueComponentes: number;
  /** Itens de pedido atendidos: o pedido, o item e a quantidade. */
  pedidos: Array<{ pedido: number; item: number; quantidade: number }>;
  componentes: ComponenteOp[];
};

/** Componentes previstos pela fórmula (a do produto): quantidade da fórmula × quantidade da OP; custo médio e disponível do estoque da empresa. */
export function componentesPrevistos(produto: number, quantidade: number, empresa: number, tipoEstoque = 1): ComponenteOp[] {
  return (produtoExemplo(produto)?.componentes ?? []).map(([c, q]) => ({
    produto: c, previsto: r6(q * quantidade), quantidade: r6(q * quantidade), custoMedio: custoMedioAtual(empresa, tipoEstoque, c) ?? 0, tipoEstoque,
  }));
}

type Montar = Pick<OrdemProducao, 'numero' | 'produto' | 'quantidade' | 'status' | 'abertura' | 'previsao'> & Partial<OrdemProducao> & {
  /** Consumo real diferente do previsto (concluídas): componente → fator sobre o previsto. */
  consumo?: Record<number, number>;
};
function op(m: Montar): OrdemProducao {
  const { consumo, ...resto } = m;
  const pedido = m.pedidos?.[0] ? pedidoExemplo(m.pedidos[0].pedido) : null;
  const base: OrdemProducao = {
    empresa: 1, situacao: 'normal', motivoCancelamento: '', fechamento: '', cliente: pedido?.cliente ?? null, observacao: '', estoqueAtualizado: false,
    tipoEstoqueProduto: 1, tipoEstoqueComponentes: 1, pedidos: [], componentes: [], ...resto,
  };
  const comps = componentesPrevistos(base.produto, base.quantidade, base.empresa);
  base.componentes = comps.map((c) => ({ ...c, quantidade: r6(c.previsto * (consumo?.[c.produto] ?? 1)) }));
  base.estoqueAtualizado = !!statusProducao(base.status)?.atualizaEstoque;
  return base;
}

const [PILAR, VIGA, LAJE] = [2001, 2002, 2003];
const [CIMENTO, AREIA, BRITA, ACO, CORDOALHA] = [1001, 1002, 1003, 1010, 1012];
const [PROGRAMADA, EM_PRODUCAO, CONCLUIDA] = [1, 2, 3];

export const OPS_EXEMPLO: OrdemProducao[] = [
  op({ numero: 501, produto: PILAR, quantidade: 10, status: CONCLUIDA, abertura: '2026-09-16', previsao: '2026-09-28', fechamento: '2026-09-30',
    pedidos: [{ pedido: 1201, item: 1, quantidade: 10 }], consumo: { [CIMENTO]: 1.02, [ACO]: 0.99 } }),
  op({ numero: 502, produto: VIGA, quantidade: 4, status: CONCLUIDA, abertura: '2026-09-16', previsao: '2026-09-30', fechamento: '2026-10-01',
    pedidos: [{ pedido: 1201, item: 2, quantidade: 4 }] }),
  op({ numero: 510, produto: PILAR, quantidade: 6, status: CONCLUIDA, abertura: '2026-10-21', previsao: '2026-11-05', fechamento: '2026-11-06',
    pedidos: [{ pedido: 1215, item: 1, quantidade: 6 }], consumo: { [BRITA]: 1.05 } }),
  op({ numero: 511, produto: VIGA, quantidade: 4, status: CONCLUIDA, abertura: '2026-10-21', previsao: '2026-11-07', fechamento: '2026-11-10',
    pedidos: [{ pedido: 1215, item: 2, quantidade: 4 }], consumo: { [CORDOALHA]: 1.03 } }),
  op({ numero: 512, produto: LAJE, quantidade: 12, status: CONCLUIDA, abertura: '2026-10-22', previsao: '2026-11-14', fechamento: '2026-11-18',
    pedidos: [{ pedido: 1215, item: 3, quantidade: 12 }], consumo: { [CIMENTO]: 1.04, [AREIA]: 0.97 } }),
  op({ numero: 513, produto: LAJE, quantidade: 8, status: CONCLUIDA, abertura: '2026-11-19', previsao: '2026-11-28', fechamento: '2026-11-30',
    pedidos: [{ pedido: 1215, item: 3, quantidade: 8 }], observacao: 'Lajes da cobertura: metade já na carga 106.' }),
  op({ numero: 514, produto: LAJE, quantidade: 2, status: PROGRAMADA, abertura: '2026-10-28', previsao: '2026-11-20', situacao: 'cancelada',
    motivoCancelamento: 'Pedido 1219 cancelado: cliente desistiu da compra.', pedidos: [{ pedido: 1219, item: 1, quantidade: 2 }] }),
  op({ numero: 515, produto: PILAR, quantidade: 6, status: EM_PRODUCAO, abertura: '2026-11-25', previsao: '2026-12-08',
    pedidos: [{ pedido: 1215, item: 1, quantidade: 6 }], observacao: 'Pilares da cobertura.' }),
  op({ numero: 516, produto: VIGA, quantidade: 2, status: PROGRAMADA, abertura: '2026-11-26', previsao: '2026-12-10', pedidos: [{ pedido: 1215, item: 2, quantidade: 2 }] }),
  op({ numero: 518, produto: LAJE, quantidade: 4, status: PROGRAMADA, abertura: '2026-11-27', previsao: '2026-12-20', pedidos: [{ pedido: 1222, item: 2, quantidade: 4 }] }),
  op({ numero: 519, produto: LAJE, quantidade: 6, status: EM_PRODUCAO, abertura: '2026-11-28', previsao: '2026-11-30', observacao: 'Reposição de estoque.' }),
];
export const opExemplo = (numero: string | number | undefined) => OPS_EXEMPLO.find((o) => String(o.numero) === String(numero)) ?? null;
export const proximoNumeroOp = () => Math.max(0, ...OPS_EXEMPLO.map((o) => o.numero)) + 1;
export const aberta = (o: OrdemProducao) => o.situacao === 'normal' && !statusProducao(o.status)?.finalizado;
export const custoDaOp = (o: Pick<OrdemProducao, 'componentes'>) => r2(o.componentes.reduce((s, c) => s + c.quantidade * c.custoMedio, 0));
export const clienteDaOp = (o: OrdemProducao) => PESSOAS_EXEMPLO.find((p) => p.codigo === o.cliente) ?? null;
/** As OPs que atendem o pedido (e o item). */
export const opsDoPedido = (pedido: number, item?: number) => OPS_EXEMPLO.filter((o) => o.pedidos.some((p) => p.pedido === pedido && (item === undefined || p.item === item)));
/** Em produção (OPs não canceladas e não finalizadas) por produto: o "Em Produção" da Conferência de Estoques. */
export const emProducao = (produto: number) => OPS_EXEMPLO.filter((o) => aberta(o) && o.produto === produto).reduce((s, o) => s + o.quantidade, 0);

// ---------------- Consulta de Produções (CL_Producoes) ----------------

export const FILTRO_PRODUCOES = { empresa: '', numero: '', controle: '', pedido: '', cliente: '', produto: '', status: '', de: '', ate: '', periodo: 'abertura', situacao: 'normal' };
export type FiltroProducoes = typeof FILTRO_PRODUCOES;
/** A consulta do ERP do Samuel (GET /api/erp/producoes) sobre as OPs de exemplo, da maior para a menor. */
export function filtrarProducoes(f: FiltroProducoes) {
  const contem = (t: string, parte: string) => semAcento(t).includes(semAcento(parte.trim()));
  return OPS_EXEMPLO.filter((o) => {
    const pr = produtoExemplo(o.produto)!;
    const c = clienteDaOp(o);
    const data = f.periodo === 'fechamento' ? o.fechamento : f.periodo === 'previsao' ? o.previsao : o.abertura;
    return (!f.empresa || o.empresa === Number(f.empresa)) && (!f.numero.trim() || String(o.numero) === f.numero.trim())
      // Número/Controle O.S.: o ERP não guarda o controle da O.S. do Elevor; procura no número e na observação.
      && (!f.controle.trim() || contem(`${o.numero} ${o.observacao}`, f.controle))
      && (!f.pedido.trim() || o.pedidos.some((p) => String(p.pedido) === f.pedido.trim())) && (!f.cliente.trim() || (!!c && contem(c.nome, f.cliente)))
      && (!f.produto.trim() || String(pr.codigo) === f.produto.trim() || contem(pr.descricao, f.produto)) && (!f.status || o.status === Number(f.status))
      && (f.situacao === 'ambas' || !f.situacao || o.situacao === f.situacao) && (!f.de || (!!data && data >= f.de)) && (!f.ate || (!!data && data <= f.ate));
  }).sort((a, b) => b.numero - a.numero);
}

// ---------------- Painel de Produções ----------------

/** Uma coluna por status do painel (com a quantidade e o número de OPs), um cartão por OP em aberto (não cancelada nem finalizada). */
export function painelProducoes(empresa: string, dia: string) {
  const dias = (de: string) => Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);
  const cartoes = OPS_EXEMPLO.filter((o) => aberta(o) && (!empresa || o.empresa === Number(empresa))).sort((a, b) => a.numero - b.numero).map((o) => ({
    op: o, cliente: clienteDaOp(o)?.nome ?? '', pedidos: [...new Set(o.pedidos.map((p) => p.pedido))].join(', '), dias: dias(o.abertura),
  }));
  const colunas = STATUS_PRODUCAO.filter((s) => s.painel || cartoes.some((c) => c.op.status === s.id)).sort((a, b) => a.sequencia - b.sequencia)
    .map((s) => ({ status: s, ops: cartoes.filter((c) => c.op.status === s.id).length, quantidade: cartoes.filter((c) => c.op.status === s.id).reduce((t, c) => t + c.op.quantidade, 0) }));
  return { colunas, cartoes };
}

// ---------------- Lançamento de Produção (CD_Producoes) ----------------

export type FormOp = { empresa: string; produto: string; quantidade: string; componentes: Array<{ quantidade: string }>; gradeVelha: boolean };
const lerNumero = (s: string) => Number(s.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
/** Conferência do Gravar, com as mensagens do ERP do Samuel (POST /api/erp/producoes e lerComponentes). */
export function conferirOp(f: FormOp): string {
  if (f.gradeVelha) return 'Produto, formulação, quantidade, empresa ou estoque mudou depois de carregar: clique em Carregar Componentes de novo.';
  if (!f.empresa) return 'Escolha a empresa.';
  if (!f.produto) return 'Escolha o produto a produzir.';
  if (!f.quantidade.trim()) return 'Preencha Quantidade.';
  const q = lerNumero(f.quantidade);
  if (!Number.isFinite(q)) return 'Quantidade: número inválido.';
  if (q < 0.0001) return `Quantidade: no mínimo ${(0.0001).toLocaleString('pt-BR')}.`;
  for (const [k, c] of f.componentes.entries()) {
    const r = `Componente ${k + 1}: quantidade`;
    if (!c.quantidade.trim()) return `Preencha ${r}.`;
    const n = lerNumero(c.quantidade);
    if (!Number.isFinite(n)) return `${r}: número inválido.`;
    if (n < 0) return `${r}: no mínimo 0.`;
  }
  return '';
}
/** Disponível do componente no estoque da empresa (para conferir antes de lançar). */
export const disponivelDo = (produto: number, empresa: number, tipoEstoque = 1) => saldoEm(empresa, tipoEstoque, produto);

// ---------------- relatórios ----------------

/** O cliente, a obra e o pedido de cada OP, para as telas. */
export const pedidosDaOp = (o: OrdemProducao) => o.pedidos.map((p) => {
  const pd = pedidoExemplo(p.pedido)!;
  return { ...p, data: pd.data, status: pd.status, obra: obraDoPedido(pd)?.nome ?? '', cliente: pessoaDoPedido(pd)?.nome ?? '' };
});
export const EMPRESAS_PRODUCAO = EMPRESAS;
