import {
  Timestamp, addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where, type FirestoreError, type QuerySnapshot,
} from 'firebase/firestore';
import { connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { db, functions } from '../../firebase';
import { limitesDoDia, motivoLimpo, movimentacaoDoDocumento, type Movimentacao, type PessoaFriday, type PessoaRef } from './movimentacaoDominio';

// almoxarifado-movimentacoes: um documento por visita ao almoxarifado (The Manuscript,
// 01_FIRESTORE/COLECOES/almoxarifado-movimentacoes.md). A tela ouve só as visitas abertas e as do dia escolhido.
const COLECAO = 'almoxarifado-movimentacoes';

if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  try { connectFunctionsEmulator(functions, '127.0.0.1', 5001); } catch { /* já conectado */ }
}

// A hora de quem acabou de gravar chega estimada, para a linha não piscar sem horário.
const lista = (snap: QuerySnapshot) => snap.docs.map((d) => movimentacaoDoDocumento(d.id, d.data({ serverTimestamps: 'estimate' })));

/** As visitas ainda abertas (sem saída), de qualquer dia. */
export function ouvirAbertas(onNext: (lista: Movimentacao[]) => void, onError: (erro: FirestoreError) => void) {
  return onSnapshot(query(collection(db, COLECAO), where('saiuEm', '==', null)), (snap) => onNext(lista(snap)), onError);
}

/** As visitas que começaram no dia AAAA-MM-DD. */
export function ouvirDoDia(dia: string, onNext: (lista: Movimentacao[]) => void, onError: (erro: FirestoreError) => void) {
  const { inicio, fim } = limitesDoDia(dia);
  return onSnapshot(query(collection(db, COLECAO),
    where('entrouEm', '>=', Timestamp.fromDate(inicio)), where('entrouEm', '<', Timestamp.fromDate(fim)), orderBy('entrouEm', 'desc')),
  (snap) => onNext(lista(snap)), onError);
}

export const registrarEntrada = (pessoa: PessoaFriday, autor: PessoaRef) => addDoc(collection(db, COLECAO), {
  schemaVersion: 1, pessoa: { id: pessoa.id, nome: pessoa.nome },
  entrouEm: serverTimestamp(), entradaPor: autor, saiuEm: null, saidaPor: null, motivo: '',
});

export const registrarSaida = (id: string, motivo: string, autor: PessoaRef) =>
  updateDoc(doc(db, COLECAO, id), { saiuEm: serverTimestamp(), saidaPor: autor, motivo: motivoLimpo(motivo) });

// As pessoas da lista: os itens do quadro do Friday, pela Function almoxarifadoPessoasFriday (o quadro não é lido pelas
// Rules). Uma chamada por carregamento da tela; se falhar, tenta de novo na próxima abertura.
let pessoas: Promise<PessoaFriday[]> | null = null;

export function pessoasDaMovimentacao(): Promise<PessoaFriday[]> {
  pessoas ??= httpsCallable<{ lista: 'movimentacao' }, { pessoas?: PessoaFriday[] }>(functions, 'almoxarifadoPessoasFriday')({ lista: 'movimentacao' })
    .then((r) => (r.data?.pessoas ?? []).map((p) => ({ id: String(p.id), nome: String(p.nome) })))
    .catch((err) => { pessoas = null; throw err; });
  return pessoas;
}
