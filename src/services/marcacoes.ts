// Marcação por página (piloto de 2026-12-08): as Functions marcacaoPessoas (quem pode ser marcado) e marcacaoCriar
// (grava a marcação e os avisos); a abertura de quem foi marcado (abertoEm.{uid}, pelas Rules); a lista do adm2.
// Versão 2 (UpDog): a conversa da tarefa (escuta só com ela aberta na tela), marcacaoResponder e marcacaoConcluir.
// Quem vê (2026-12-09): a lista "Tarefas da página" (marcacaoTarefasDaPagina) e a escolha de aviso (notificar.{uid}).
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.
import { collection, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, Timestamp, updateDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase';
import type { Area } from './areasWeb';
import { lerMarcacao, lerMensagem, type Marcacao, type MensagemDaTarefa, type Notificacao, type TarefaDaPagina, type Visibilidade } from './marcacoesCore';

export type PessoaMarcavel = { uid: string; nome: string };
export type PedidoDeMarcacao = {
  para: string[]; rota: string; titulo: string; campo: string | null; mensagem: string;
  visibilidade: Visibilidade; areas: Area[]; areasPagina: Area[];
};

const chamarPessoas = httpsCallable<void, PessoaMarcavel[]>(functions, 'marcacaoPessoas');
const chamarCriar = httpsCallable<PedidoDeMarcacao, { id: string; avisados: number; ignorados: number }>(functions, 'marcacaoCriar');
const chamarResponder = httpsCallable<{ id: string; texto: string; marcar: string[]; via: 'web' }, { mensagem: string; marcados: number; ignorados: number }>(functions, 'marcacaoResponder');
const chamarConcluir = httpsCallable<{ id: string; via: 'web' }, { ok: boolean }>(functions, 'marcacaoConcluir');
const chamarDaPagina = httpsCallable<{ caminho: string }, { tarefas: TarefaDaPagina[] }>(functions, 'marcacaoTarefasDaPagina');

// A lista fica guardada enquanto a WEB está aberta: uma chamada por sessão, não uma por marcação.
let pessoas: Promise<PessoaMarcavel[]> | null = null;
export function pessoasMarcaveis(): Promise<PessoaMarcavel[]> {
  if (!pessoas) pessoas = chamarPessoas().then((r) => r.data, (e) => { pessoas = null; throw e; });
  return pessoas;
}

export const criarMarcacao = (pedido: PedidoDeMarcacao) => chamarCriar(pedido).then((r) => r.data);

export const responderNaTarefa = (id: string, texto: string, marcar: string[]) =>
  chamarResponder({ id, texto, marcar, via: 'web' }).then((r) => r.data);

export const concluirTarefa = (id: string) => chamarConcluir({ id, via: 'web' }).then((r) => r.data);

/** As tarefas da página (mesmo caminho) que a pessoa vê: as suas e as abertas a todos ou à área dela. */
export const tarefasDaPagina = (caminho: string) => chamarDaPagina({ caminho }).then((r) => r.data.tarefas);

/** Aviso de toda resposta ou só quando marcado (só a própria escolha, pelas Rules). */
export const mudarNotificacao = (id: string, uid: string, valor: Notificacao) =>
  updateDoc(doc(db, 'marcacoes', id), { [`notificar.${uid}`]: valor });

/**
 * Quem foi marcado chegou à página pelo aviso (ou pelo link do UpDog, com ?via=updog): grava a primeira abertura e o
 * canal (as Rules recusam a segunda e quem não foi marcado).
 */
export const registrarAberturaDaMarcacao = (marcacaoId: string, uid: string, via: 'aviso' | 'updog' = 'aviso') =>
  updateDoc(doc(db, 'marcacoes', marcacaoId), { [`abertoEm.${uid}`]: serverTimestamp(), [`abertoVia.${uid}`]: via });

/** A tarefa em tempo real (só enquanto a conversa está aberta na tela). */
export function observarTarefa(id: string, aoMudar: (m: Marcacao | null) => void, aoFalhar: (e: Error) => void) {
  return onSnapshot(doc(db, 'marcacoes', id), (s) => aoMudar(s.exists() ? lerMarcacao(s.id, s.data()) : null), aoFalhar);
}

/** A conversa da tarefa, da mais antiga para a mais nova. */
export function observarMensagens(id: string, aoMudar: (l: MensagemDaTarefa[]) => void, aoFalhar: (e: Error) => void) {
  return onSnapshot(query(collection(db, 'marcacoes', id, 'mensagens'), orderBy('criadoEm', 'asc')), (s) =>
    aoMudar(s.docs.map((d) => lerMensagem(d.id, d.data({ serverTimestamps: 'estimate' }))).filter((m): m is MensagemDaTarefa => m !== null)), aoFalhar);
}

/** Marcações a partir do dia (AAAA-MM-DD, em Brasília); só o adm2 lê. */
export async function listarMarcacoes(desde: string): Promise<Marcacao[]> {
  const inicio = Timestamp.fromDate(new Date(`${desde}T00:00:00-03:00`));
  const snapshot = await getDocs(query(collection(db, 'marcacoes'), where('criadoEm', '>=', inicio)));
  return snapshot.docs.map((d) => lerMarcacao(d.id, d.data())).filter((m): m is Marcacao => m !== null);
}
