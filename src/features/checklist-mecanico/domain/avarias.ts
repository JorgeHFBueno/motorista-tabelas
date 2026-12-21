// Avarias do checklist → Pedido de compra e Tarefa (pedido do responsável, 2026-12-17; The Manuscript,
// 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md#avarias-do-checklist). Ao fim do checklist, e depois no histórico, cada
// avaria pode virar um pedido de compra (/compras/pedidos, quem vê a área Compras) e uma tarefa do Cronograma Mecânica
// (quem edita a área Mecânica), os dois já preenchidos e ligados ao checklist pelo campo `checklist`. Regras puras.
import type { Checklist } from '../../../services/checklist-normalizer';
import type { NovoPedido, Prioridade } from '../../compras/pedidos/pedidosCompra';
import type { PessoaRef, PrioridadeId, TarefaForm, VeiculoRef } from '../../cronograma-mecanica/tarefasDominio';
import { fotosParaEnvio } from './documento';
import { itensDoRascunho, respostaDe, type ChecklistPendente } from './rascunho';

export type Avaria = { itemId: string; titulo: string; observacao: string; fotos: string[] };

/** O que se precisa de um checklist para encaminhar as avarias (do aparelho, antes de enviar, ou do servidor). */
export type ChecklistDasAvarias = {
  id: string;
  tipo: 'saida' | 'chegada';
  concluidoEm: Date | null;
  veiculo: VeiculoRef | null;
  avarias: Avaria[];
};

/** Gravado no pedido: o checklist, o item e as fotos da avaria (o Compras vê as fotos sem abrir o checklist). */
export type LigacaoPedido = { id: string; itemId: string; item: string; fotos: string[] };
/** Gravado na tarefa: o checklist e o item. */
export type LigacaoTarefa = { id: string; itemId: string; item: string };

export const LIMITE_FOTOS_LIGACAO = 20;

export function avariasDoPendente(p: ChecklistPendente): ChecklistDasAvarias {
  const r = p.rascunho;
  const fotos = fotosParaEnvio(p);
  return {
    id: r.id,
    tipo: r.tipo,
    concluidoEm: p.concluidoEm,
    veiculo: { id: r.veiculo.id, categoria: r.veiculo.categoria, identificador: r.veiculo.identificador, nome: r.veiculo.nome },
    avarias: itensDoRascunho(r)
      .filter((item) => respostaDe(r, item.id).status === 'avaria')
      .map((item) => ({
        itemId: item.id,
        titulo: item.titulo,
        observacao: respostaDe(r, item.id).observacao.trim(),
        fotos: fotos.filter((f) => f.itemId === item.id).map((f) => f.caminhoFoto),
      })),
  };
}

export function avariasDoChecklist(c: Checklist): ChecklistDasAvarias {
  return {
    id: c.id,
    tipo: c.tipo,
    concluidoEm: c.concluidoEm,
    veiculo: c.veiculoId ? { id: c.veiculoId, categoria: c.veiculoCategoria, identificador: c.placa, nome: c.veiculoNome } : null,
    avarias: c.itens.filter((i) => i.status === 'avaria')
      .map((i) => ({ itemId: i.itemId, titulo: i.titulo, observacao: i.observacao ?? '', fotos: i.fotos.map((f) => f.path) })),
  };
}

const nomeDoVeiculo = (v: VeiculoRef | null) => (v ? [v.identificador, v.nome].filter((x, i, l) => x && l.indexOf(x) === i).join(' ') : '');
const dataBr = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
const somaDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const corta = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max - 1).trimEnd()}…` : texto);

/** De onde veio, em uma linha: "Checklist de Saída de 17/12/2026, item Pneus". */
export const origemDaAvaria = (c: ChecklistDasAvarias, a: Avaria) =>
  `Checklist de ${c.tipo === 'chegada' ? 'Chegada' : 'Saída'}${c.concluidoEm ? ` de ${dataBr(c.concluidoEm)}` : ''}, item ${a.titulo}`;

/** O pedido quase pronto: o mecânico confere o nome da peça e envia. */
export function pedidoDaAvaria(c: ChecklistDasAvarias, a: Avaria, hoje: string): NovoPedido {
  return {
    item: a.titulo,
    quantidade: 1,
    unidade: 'un',
    detalhes: corta([a.observacao, origemDaAvaria(c, a)].filter(Boolean).join('\n'), 2000),
    destino: corta(nomeDoVeiculo(c.veiculo) || 'Oficina', 200),
    prioridadeSugerida: 'alta' satisfies Prioridade,
    precisaAte: somaDias(hoje, 3),
  };
}

export const ligacaoPedido = (c: ChecklistDasAvarias, a: Avaria): LigacaoPedido =>
  ({ id: c.id, itemId: a.itemId, item: corta(a.titulo, 200), fotos: a.fotos.slice(0, LIMITE_FOTOS_LIGACAO) });

export const ligacaoTarefa = (c: ChecklistDasAvarias, a: Avaria): LigacaoTarefa => ({ id: c.id, itemId: a.itemId, item: corta(a.titulo, 200) });

/**
 * A manutenção agendada (uma tarefa do Cronograma Mecânica) quase pronta: o próprio mecânico faz, para hoje, Aguardando a
 * vez (ou Aguardando peças, quando a avaria já tem pedido). Fábrica ou Terceirizado fica para o mecânico escolher.
 * `pedidos`: os códigos (PC-…) dos pedidos da mesma avaria.
 */
export function tarefaDaAvaria(c: ChecklistDasAvarias, a: Avaria, eu: PessoaRef, pedidos: readonly string[], hoje: string, prioridade: PrioridadeId = 'alta'): TarefaForm {
  const pecas = pedidos.length > 0;
  return {
    nome: corta(`Arrumar ${a.titulo}${a.observacao ? `: ${a.observacao}` : ''}`, 300),
    veiculo: c.veiculo,
    categoria: null,
    prioridade,
    status: pecas ? 'pecas' : 'aguardando',
    local: null,
    mecanicos: [{ uid: eu.uid, nome: eu.nome }],
    data: hoje,
    observacao: corta([`${origemDaAvaria(c, a)}.`, pecas ? `Peça pedida: ${pedidos.join(', ')}.` : ''].filter(Boolean).join(' '), 2000),
  };
}

/** O que falta para agendar (null = pode): a data (hoje ou futura) e Fábrica ou Terceirizado (2026-12-17). */
export function erroDoAgendamento(f: Pick<TarefaForm, 'data' | 'local'>, hoje: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) return 'Escolha a data da manutenção.';
  if (f.data < hoje) return 'A data não pode ser no passado.';
  if (!f.local) return 'Escolha onde: Fábrica ou Terceirizado.';
  return null;
}

/** Pode abrir pedido (vê a área Compras) e tarefa (edita a área Mecânica); o motivo quando não pode. */
export function permissoesDasAvarias(p: { compras: boolean; editaMecanica: boolean; online: boolean }) {
  const semInternet = 'Precisa de internet. Dá para fazer depois, pelo Histórico.';
  return {
    pedido: !p.compras ? 'Sem a área Compras: peça a liberação ao administrador.' : !p.online ? semInternet : null,
    tarefa: !p.editaMecanica ? 'Só quem edita a área Mecânica agenda manutenções.' : !p.online ? semInternet : null,
  };
}
