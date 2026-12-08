// Marcação por página (piloto de 2026-12-08): as Functions marcacaoPessoas (quem pode ser marcado) e marcacaoCriar
// (grava a marcação e os avisos); a abertura de quem foi marcado (abertoEm.{uid}, pelas Rules); a lista do adm2.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.
import { collection, doc, getDocs, query, serverTimestamp, Timestamp, updateDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase';
import { lerMarcacao, type Marcacao } from './marcacoesCore';

export type PessoaMarcavel = { uid: string; nome: string };
export type PedidoDeMarcacao = { para: string[]; rota: string; titulo: string; campo: string | null; mensagem: string };

const chamarPessoas = httpsCallable<void, PessoaMarcavel[]>(functions, 'marcacaoPessoas');
const chamarCriar = httpsCallable<PedidoDeMarcacao, { id: string; avisados: number; ignorados: number }>(functions, 'marcacaoCriar');

// A lista fica guardada enquanto a WEB está aberta: uma chamada por sessão, não uma por marcação.
let pessoas: Promise<PessoaMarcavel[]> | null = null;
export function pessoasMarcaveis(): Promise<PessoaMarcavel[]> {
  if (!pessoas) pessoas = chamarPessoas().then((r) => r.data, (e) => { pessoas = null; throw e; });
  return pessoas;
}

export const criarMarcacao = (pedido: PedidoDeMarcacao) => chamarCriar(pedido).then((r) => r.data);

/** Quem foi marcado chegou à página pelo aviso: grava a primeira abertura (as Rules recusam a segunda e quem não foi marcado). */
export const registrarAberturaDaMarcacao = (marcacaoId: string, uid: string) =>
  updateDoc(doc(db, 'marcacoes', marcacaoId), { [`abertoEm.${uid}`]: serverTimestamp() });

/** Marcações a partir do dia (AAAA-MM-DD, em Brasília); só o adm2 lê. */
export async function listarMarcacoes(desde: string): Promise<Marcacao[]> {
  const inicio = Timestamp.fromDate(new Date(`${desde}T00:00:00-03:00`));
  const snapshot = await getDocs(query(collection(db, 'marcacoes'), where('criadoEm', '>=', inicio)));
  return snapshot.docs.map((d) => lerMarcacao(d.id, d.data())).filter((m): m is Marcacao => m !== null);
}
