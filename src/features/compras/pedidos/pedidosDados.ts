import {
  collection, deleteDoc, doc, onSnapshot, query, runTransaction, serverTimestamp, updateDoc, where, type FirestoreError,
} from 'firebase/firestore';
import { db } from '../../../firebase';
import { camposEditaveis, pedidoDoDocumento, type Pedido } from './pedidosCompra';

// compras-pedidos: um documento por pedido, com o número como id (The Manuscript, 01_FIRESTORE/COLECOES/compras-pedidos.md).
// O número vem de compras-contadores/pedidos, somado na mesma transação (as Rules conferem os dois juntos).
// Quem edita a área Compras lê a coleção inteira em tempo real; quem só vê lê os próprios pedidos (solicitante.id).
const COLECAO = 'compras-pedidos';
const CONTADOR = doc(db, 'compras-contadores', 'pedidos');

type Ouvinte = (lista: Pedido[]) => void;
type Erro = (erro: FirestoreError) => void;

export const ouvirTodosPedidos = (onNext: Ouvinte, onError: Erro) =>
  onSnapshot(collection(db, COLECAO), (snap) => onNext(snap.docs.map((d) => pedidoDoDocumento(d.id, d.data()))), onError);

export const ouvirMeusPedidos = (uid: string, onNext: Ouvinte, onError: Erro) =>
  onSnapshot(query(collection(db, COLECAO), where('solicitante.id', '==', uid)),
    (snap) => onNext(snap.docs.map((d) => pedidoDoDocumento(d.id, d.data()))), onError);

/** Grava o pedido novo com o próximo número; devolve o número. */
export function criarPedido(dados: Omit<Pedido, 'id' | 'numero'>): Promise<number> {
  return runTransaction(db, async (tx) => {
    const contador = await tx.get(CONTADOR);
    const numero = (contador.data()?.ultimo as number | undefined ?? 0) + 1;
    tx.update(CONTADOR, { ultimo: numero });
    tx.set(doc(db, COLECAO, String(numero)), { ...dados, numero, registradoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
    return numero;
  });
}

export const salvarPedido = (p: Pedido) => updateDoc(doc(db, COLECAO, p.id), { ...camposEditaveis(p), atualizadoEm: serverTimestamp() });

export const cancelarPedido = (id: string) => deleteDoc(doc(db, COLECAO, id));
