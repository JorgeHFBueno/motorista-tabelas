// Lista Rápida da Mecânica (2026-12-17; The Manuscript, 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md#lista-rápida): os
// veículos e/ou máquinas ativos da frota, cada um com um check quando teve checklist (checklists-v2) ou manutenção
// (manutencoes-v2) no período pedido. Regras puras; teste em tests/lista-rapida-mecanica.test.ts.
import { periodoDaRevisao } from '../cronograma-mecanica/cronogramaMecanicaDominio';
import type { RevisaoLida } from '../revisao/domain/documento';
import { diaDe, exibirDia, type Dia } from '../revisao/domain/registro';

export type Frota = 'veiculos' | 'maquinas' | 'todos';
export type TipoRegistro = 'checklists' | 'manutencoes';
export type Unidade = 'dias' | 'meses';
/** Ordem das linhas em cada grupo: pelo identificador, feitos primeiro ou não feitos primeiro. */
export type Ordem = 'identificador' | 'feitos' | 'nao-feitos';
export type Filtros = { frota: Frota; registro: TipoRegistro; quantidade: number; unidade: Unidade; ordem: Ordem };

export const FILTROS_PADRAO: Filtros = { frota: 'todos', registro: 'checklists', quantidade: 30, unidade: 'dias', ordem: 'identificador' };
export const QUANTIDADE_MAXIMA = 999;

/** Os filtros da URL (`frota`, `registro`, `n`, `unidade`, `ordem`); o que faltar ou vier errado fica no padrão. */
export function lerFiltros(p: URLSearchParams): Filtros {
  const frota = p.get('frota');
  const registro = p.get('registro');
  const unidade = p.get('unidade');
  const n = Number(p.get('n'));
  const ordem = p.get('ordem');
  return {
    frota: frota === 'veiculos' || frota === 'maquinas' ? frota : FILTROS_PADRAO.frota,
    registro: registro === 'manutencoes' ? 'manutencoes' : FILTROS_PADRAO.registro,
    quantidade: Number.isInteger(n) && n >= 1 && n <= QUANTIDADE_MAXIMA ? n : FILTROS_PADRAO.quantidade,
    unidade: unidade === 'meses' ? 'meses' : FILTROS_PADRAO.unidade,
    ordem: ordem === 'feitos' || ordem === 'nao-feitos' ? ordem : FILTROS_PADRAO.ordem,
  };
}

const dataDoDia = (dia: Dia) => new Date(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));

/**
 * Primeiro dia do período: `quantidade` dias antes de hoje, ou o mesmo dia `quantidade` meses antes (no último dia do mês,
 * quando ele é mais curto: 31/03 menos 1 mês = 28/02). O período vai desse dia até hoje, os dois inclusive.
 */
export function inicioDoPeriodo(hoje: Dia, quantidade: number, unidade: Unidade): Dia {
  const d = dataDoDia(hoje);
  if (unidade === 'dias') return diaDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() - quantidade));
  const ultimoDia = new Date(d.getFullYear(), d.getMonth() - quantidade + 1, 0).getDate();
  return diaDe(new Date(d.getFullYear(), d.getMonth() - quantidade, Math.min(d.getDate(), ultimoDia)));
}

const NOME_FROTA: Record<Frota, string> = { veiculos: 'veículos', maquinas: 'máquinas', todos: 'veículos e máquinas' };
const FEITO: Record<TipoRegistro, string> = { checklists: 'checklist feito', manutencoes: 'manutenção feita' };

/** "Lista de veículos com checklist feito nos últimos 20 dias", "… com manutenção feita no último mês". */
export function tituloDaLista(f: Filtros): string {
  const periodo = f.quantidade === 1
    ? (f.unidade === 'dias' ? 'no último dia' : 'no último mês')
    : `nos últimos ${f.quantidade} ${f.unidade}`;
  return `Lista de ${NOME_FROTA[f.frota]} com ${FEITO[f.registro]} ${periodo}`;
}

/** "De 27/11/2026 a 17/12/2026". */
export const textoDoPeriodo = (inicio: Dia, hoje: Dia) => `De ${exibirDia(inicio)} a ${exibirDia(hoje)}`;

/** Item ativo da frota (`veiculos-v2`): PLACA é veículo, EXTRA é máquina. */
export type ItemDaFrota = { id: string; categoria: 'PLACA' | 'EXTRA'; identificador: string; nome: string };

/** Um registro de um item, do dia `inicio` ao dia `fim` (checklist: o dia em que foi concluído). */
export type Marca = { veiculoId: string | null; identificador: string; inicio: Dia; fim: Dia };

/** Checklists concluídos (os sem data de conclusão não entram). */
export function marcasDeChecklists(checklists: { veiculoId: string | null; placa: string; concluidoEm: Date | null }[]): Marca[] {
  return checklists.flatMap((c) => {
    if (!c.concluidoEm) return [];
    const dia = diaDe(c.concluidoEm);
    return [{ veiculoId: c.veiculoId, identificador: c.placa, inicio: dia, fim: dia }];
  });
}

/** Cada ida ao mecânico, da data em que foi até a que voltou (aberta, até hoje), como no Cronograma Mecânica. */
export function marcasDeManutencoes(revisoes: RevisaoLida[], hoje: Dia): Marca[] {
  return revisoes.map((l) => {
    const p = periodoDaRevisao(l, hoje);
    return { veiculoId: l.registro.veiculo.id || null, identificador: l.registro.veiculo.identificador, inicio: p.inicio, fim: p.fim };
  });
}

export type LinhaDaLista = ItemDaFrota & { feito: boolean };

const chave = (texto: string) => texto.trim().toUpperCase();

/**
 * Os itens da frota pedida, na ordem do identificador, cada um com `feito` quando algum registro dele toca o período
 * (`inicio` a `hoje`). O registro acha o item pelo id do cadastro; sem id (checklist antigo), pelo identificador.
 */
export function linhasDaLista(itens: ItemDaFrota[], frota: Frota, marcas: Marca[], inicio: Dia, hoje: Dia): LinhaDaLista[] {
  const ids = new Set<string>();
  const identificadores = new Set<string>();
  for (const m of marcas) {
    if (m.fim < inicio || m.inicio > hoje) continue;
    if (m.veiculoId) ids.add(m.veiculoId);
    else if (m.identificador.trim()) identificadores.add(chave(m.identificador));
  }
  return itens
    .filter((i) => frota === 'todos' || i.categoria === (frota === 'veiculos' ? 'PLACA' : 'EXTRA'))
    .map((i) => ({ ...i, feito: ids.has(i.id) || identificadores.has(chave(i.identificador)) }))
    .sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR', { numeric: true }));
}

/** Rótulo da primeira coluna: "Veículo", "Máquina" ou "Veículo ou máquina". */
export const COLUNA_ITEM: Record<Frota, string> = { veiculos: 'Veículo', maquinas: 'Máquina', todos: 'Veículo ou máquina' };

/** As linhas em grupos, como no Cronograma de Obras: Veículos e depois Máquinas; grupo vazio não aparece. */
export function gruposDaLista(linhas: LinhaDaLista[]): { titulo: string; linhas: LinhaDaLista[] }[] {
  return [
    { titulo: 'Veículos', linhas: linhas.filter((l) => l.categoria === 'PLACA') },
    { titulo: 'Máquinas', linhas: linhas.filter((l) => l.categoria === 'EXTRA') },
  ].filter((g) => g.linhas.length > 0);
}

/** O próximo clique no título da coluna do check: feitos primeiro, não feitos primeiro e de volta ao identificador. */
export const PROXIMA_ORDEM: Record<Ordem, Ordem> = { identificador: 'feitos', feitos: 'nao-feitos', 'nao-feitos': 'identificador' };

/** As linhas na ordem pedida; empatadas (todas com ou sem check), pelo identificador, como vieram. */
export function ordenarLinhas(linhas: LinhaDaLista[], ordem: Ordem): LinhaDaLista[] {
  if (ordem === 'identificador') return linhas;
  const primeiro = ordem === 'feitos';
  return [...linhas].sort((a, b) => Number(b.feito === primeiro) - Number(a.feito === primeiro));
}
