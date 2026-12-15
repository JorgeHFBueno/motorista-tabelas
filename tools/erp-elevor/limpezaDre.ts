/* Limpeza da estrutura das DREs do Elevor (2026-12-15; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Contabilidade"):
 * 360-financeiro-dre-itens/-contas → erp-catalogos/dre-financeiro (a do relatório DRE Financeiro) e 360-contabilidade-dre-itens/-contas
 * → erp-catalogos/dre-contabil (a da DRE Contábil). Cada item é uma linha da DRE, na ordem da Sequencia, e soma contas do plano (com as
 * analíticas abaixo delas) ou outros itens, cada uma com + ou −. Ficam fora as colunas que o Elevor nunca preencheu (Regime é 1 em todas,
 * análise vertical, grupos de produtos, ECD/AGL) e as referências a item ou conta que não existem mais (o item 120 e a conta 353, que o
 * Elevor ignora na conta). Função pura. */
import type { Linha } from './bruto360';

export type LinhaDre = { operador: '+' | '-'; tipo: 'conta' | 'item'; codigo: string };
export type ItemDre = { codigo: string; sequencia: number; descricao: string; custo?: true; linhas: LinhaDre[] };

const codigo = (v: unknown) => String(v ?? '').trim();

/** Os itens da DRE, na ordem da Sequencia, com as linhas que apontam para conta do plano (P) ou outro item (I). */
export function dreDoElevor(itens: Linha[], contas: Linha[], campoItem: string, planos: Set<string>, avisar: (a: string) => void): ItemDre[] {
  const codigos = new Set(itens.map((i) => codigo(i.Cod)));
  const r = itens.map((i): ItemDre => {
    const linhas: LinhaDre[] = [];
    for (const c of contas.filter((x) => codigo(x[campoItem]) === codigo(i.Cod)).sort((a, b) => Number(a.Cod) - Number(b.Cod))) {
      const tipo = c.Tipo === 'I' ? 'item' : 'conta';
      const ref = codigo(c.CodPlanoContas);
      if (!(tipo === 'item' ? codigos.has(ref) : planos.has(ref))) {
        avisar(`Item ${codigo(i.Cod)} (${String(i.Descricao).trim()}): ${tipo} ${ref} não existe mais; fica fora.`);
        continue;
      }
      linhas.push({ operador: c.Operador === '-' ? '-' : '+', tipo, codigo: ref });
    }
    return {
      codigo: codigo(i.Cod), sequencia: Number(i.Sequencia) || 0, descricao: String(i.Descricao ?? '').trim().replace(/\s+/g, ' ').replace(/^\(([=+-])\)\s*/, '($1) '),
      ...(String(i.TipoCusto ?? '0') === '1' ? { custo: true as const } : {}), linhas,
    };
  });
  return r.sort((a, b) => a.sequencia - b.sequencia || Number(a.codigo) - Number(b.codigo));
}
