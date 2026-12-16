import {
  addDoc, collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, where, type FirestoreError,
} from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { db, storage } from '../../../firebase';
import {
  SESSAO, conversaDoDocumento, mensagemDoDocumento, saidaDoDocumento, sessaoDoDocumento, type Conversa, type Mensagem, type Saida, type Sessao,
} from './whatsapp';

// WhatsApp das Cotações no Firestore (The Manuscript, 01_FIRESTORE/COLECOES/whatsapp-conversas.md). A ponte do PC de
// automações grava; a tela só lê e põe as respostas em whatsapp-saida (pendente, assinada, na hora do servidor), que a ponte
// entrega. As Rules só deixam quem edita a área Compras.
type Erro = (erro: FirestoreError) => void;
const estimado = { serverTimestamps: 'estimate' } as const;

export const ouvirSessao = (onNext: (s: Sessao | null) => void, onError: Erro) =>
  onSnapshot(doc(db, 'whatsapp-sessao', SESSAO), (d) => onNext(d.exists() ? sessaoDoDocumento(d.data(estimado)) : null), onError);

/** As 300 conversas mais recentes. */
export const ouvirConversas = (onNext: (c: Conversa[]) => void, onError: Erro) =>
  onSnapshot(query(collection(db, 'whatsapp-conversas'), orderBy('ultimaEm', 'desc'), limit(300)),
    (snap) => onNext(snap.docs.map((d) => conversaDoDocumento(d.id, d.data(estimado)))), onError);

/** As 200 últimas mensagens da conversa, da mais antiga para a mais nova. */
export const ouvirMensagens = (chatId: string, onNext: (m: Mensagem[]) => void, onError: Erro) =>
  onSnapshot(query(collection(db, 'whatsapp-conversas', chatId, 'mensagens'), orderBy('em', 'desc'), limit(200)),
    (snap) => onNext(snap.docs.map((d) => mensagemDoDocumento(d.id, d.data(estimado))).reverse()), onError);

/** O que está na fila da conversa e ainda não virou mensagem: pendente, enviando ou com erro. */
export const ouvirFila = (chatId: string, onNext: (s: Saida[]) => void, onError: Erro) =>
  onSnapshot(query(collection(db, 'whatsapp-saida'), where('chatId', '==', chatId), where('estado', 'in', ['pendente', 'enviando', 'erro'])),
    (snap) => onNext(snap.docs.map((d) => saidaDoDocumento(d.id, d.data(estimado))).sort((a, b) => a.criadaEm - b.criadaEm)), onError);

export const responder = (chatId: string, texto: string, uid: string) =>
  addDoc(collection(db, 'whatsapp-saida'), { chatId, texto, estado: 'pendente', criadaEm: serverTimestamp(), criadaPor: uid });

export const linkDoArquivo = (caminho: string) => getDownloadURL(ref(storage, caminho));
