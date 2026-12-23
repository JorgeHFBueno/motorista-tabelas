import { produtoExemplo } from '../estoques/estoquesExemplo';
import { FASES_EXEMPLO } from '../obras/obrasExemplo';
import { emCarga, EXPEDICOES_EXEMPLO, type ExpedicaoExemplo } from './expedicoesDados';
import { lerValor, obraDoPedido, PEDIDOS_EXEMPLO, pessoaDoPedido } from './pedidosExemplo';

// Expedição do ERP em demonstração (2026-12-02): Consulta de Expedições (CL_Expedicao), Lançamento de Expedição (CD_Expedicao) e o
// Relatório de Expedições, como o ERP do Samuel (web/src/erp/expedicao/*.tsx, server/src/erp/rotas_expedicao.ts e a consulta em
// rotas_1a.ts): a carga se monta com o que falta entregar dos pedidos de venda (por fase da obra quando o item tem fases), Finalizar
// marca o entregue e dá saída no estoque, Reabrir desfaz. Aqui as cargas são as de expedicoesDados.ts e nada é gravado.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

/** Tipo de Frete da expedição no ERP do Samuel (TIPO_FRETE). */
export const TIPOS_FRETE: Array<[string, string]> = [['1', 'CIF (remetente)'], ['2', 'FOB (destinatário)'], ['3', 'Terceiros'], ['4', 'Próprio (remetente)'],
  ['5', 'Próprio (destinatário)'], ['9', 'Sem transporte']];
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mil = (v: number) => v.toLocaleString('pt-BR');

/** Uma linha da carteira ou da carga: o item do pedido (ou a fase dele) com cliente, obra, fase e produto. */
export type LinhaCarteira = {
  chave: string; pedido: number; item: number; fase: number | null; empresa: number; cliente: string; obra: string; faseNome: string; produto: number;
  descricao: string; unidade: string; peso: number; valorUnitario: number; quantidade: number; entregue: number; emCarga: number; pendente: number;
};
export const chaveLinha = (pedido: number, item: number, fase: number | null) => `${pedido}/${item}/${fase ?? ''}`;

/** A carteira a carregar: por fase quando o item tem fases, senão pelo item; "Em carga" são as expedições abertas (menos a `excluir`). */
export function carteiraParaCarga(excluir?: number): LinhaCarteira[] {
  const linhas: LinhaCarteira[] = [];
  for (const p of PEDIDOS_EXEMPLO) {
    if (p.tipo !== 'V' || p.situacao !== 'normal') continue;
    for (const i of p.itens) {
      const pr = produtoExemplo(i.produto)!;
      const partes = i.fases.length ? i.fases.map((f, k) => ({ fase: k, quantidade: f.quantidade, entregue: f.entregue, nome: FASES_EXEMPLO.find((x) => x.id === f.fase)?.descricao ?? '' }))
        : [{ fase: null, quantidade: i.quantidade, entregue: i.entregue, nome: '' }];
      for (const x of partes) {
        const carga = emCarga(p.numero, i.item, x.fase, excluir);
        linhas.push({
          chave: chaveLinha(p.numero, i.item, x.fase), pedido: p.numero, item: i.item, fase: x.fase, empresa: p.empresa, cliente: pessoaDoPedido(p)?.nome ?? '',
          obra: obraDoPedido(p)?.nome ?? '', faseNome: x.nome, produto: pr.codigo, descricao: pr.descricao, unidade: pr.unidade, peso: pr.pesoBruto ?? 0,
          valorUnitario: i.valorUnitario, quantidade: x.quantidade, entregue: x.entregue, emCarga: carga, pendente: x.quantidade - x.entregue - carga,
        });
      }
    }
  }
  return linhas;
}

/** Pesquisar da carteira (Nº do pedido exato, cliente e obra por parte), só o que ainda falta entregar. */
export function pendentesParaCarga(f: { pedido: string; cliente: string; obra: string; empresa?: number }, excluir?: number) {
  const contem = (t: string, parte: string) => semAcento(t).includes(semAcento(parte.trim()));
  return carteiraParaCarga(excluir).filter((l) => l.pendente > 0 && (!f.empresa || l.empresa === f.empresa) && (!f.pedido.trim() || String(l.pedido) === f.pedido.trim())
    && (!f.cliente.trim() || contem(l.cliente, f.cliente)) && (!f.obra.trim() || contem(l.obra, f.obra)));
}

/** As linhas de uma carga gravada, com os dados do pedido. */
export function linhasDaExpedicao(x: ExpedicaoExemplo): Array<LinhaCarteira & { carga: number }> {
  const carteira = carteiraParaCarga();
  return x.itens.map((i) => ({ ...carteira.find((l) => l.chave === chaveLinha(i.pedido, i.item, i.fase))!, carga: i.quantidade }));
}
// ---------------- Lançamento de Expedição (CD_Expedicao) ----------------

export const proximoNumeroExpedicao = () => Math.max(0, ...EXPEDICOES_EXEMPLO.map((x) => x.numero)) + 1;

/** Conferência do Gravar, com as mensagens do ERP do Samuel (gravarItens): empresa, pelo menos um item, quantidade e o que falta entregar. */
export function conferirExpedicao(empresa: string, itens: Array<{ pedido: number; item: number; fase: number | null; quantidade: string }>, numero?: number): string {
  if (!empresa) return 'Escolha a empresa.';
  for (const [k, i] of itens.entries()) {
    const r = `Linha ${k + 1}: quantidade`;
    if (!i.quantidade.trim()) return `Preencha ${r}.`;
    const q = lerValor(i.quantidade);
    if (!Number.isFinite(q)) return `${r}: número inválido.`;
    if (q < 0.0001) return `${r}: no mínimo ${mil(0.0001)}.`;
  }
  if (!itens.length) return 'A expedição precisa de pelo menos um item.';
  const carteira = carteiraParaCarga(numero);
  for (const i of itens) {
    const p = carteira.find((l) => l.chave === chaveLinha(i.pedido, i.item, i.fase) && l.pendente > 0);
    if (!p) return 'Um dos itens não tem saldo a entregar (ou o pedido está cancelado).';
    if (p.empresa !== Number(empresa)) return `O pedido ${p.pedido} é de outra empresa.`;
    const q = lerValor(i.quantidade);
    if (q > p.pendente + 1e-9) return `Pedido ${p.pedido}, item ${p.item}: a carga (${mil(q)}) passa do que falta entregar (${mil(p.pendente)}).`;
  }
  return '';
}

/** Data Chegada: só depois da saída. */
export const conferirChegada = (saida: string, chegada: string) => (chegada && saida && chegada < saida ? 'A data de chegada não pode ser antes da saída.' : '');
