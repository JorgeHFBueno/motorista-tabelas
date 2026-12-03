import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, type FirestoreError } from 'firebase/firestore';
import { connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { db, functions } from '../../firebase';
import {
  camposDoForm, manutencaoDoDocumento, ordenarManutencoes, type ManutencaoAlmoxarifado, type ManutencaoForm, type PessoaRef,
} from './manutencoesDominio';

// almoxarifado-manutencoes: um documento por manutenção (The Manuscript, 01_FIRESTORE/COLECOES/almoxarifado-manutencoes.md).
// A tela lê a coleção inteira em tempo real; a busca por consulta fica para quando a lista crescer.
const COLECAO = 'almoxarifado-manutencoes';

if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  try { connectFunctionsEmulator(functions, '127.0.0.1', 5001); } catch { /* já conectado */ }
}

export function ouvirManutencoes(onNext: (lista: ManutencaoAlmoxarifado[]) => void, onError: (erro: FirestoreError) => void) {
  return onSnapshot(collection(db, COLECAO), (snap) => {
    onNext(ordenarManutencoes(snap.docs.map((d) => manutencaoDoDocumento(d.id, d.data()))));
  }, onError);
}

export const criarManutencao = (form: ManutencaoForm, autor: PessoaRef) => addDoc(collection(db, COLECAO), {
  schemaVersion: 1, ...camposDoForm(form),
  criadoPor: autor, registradoEm: serverTimestamp(), atualizadoPor: autor, atualizadoEm: serverTimestamp(),
});

export const editarManutencao = (id: string, form: ManutencaoForm, autor: PessoaRef) =>
  updateDoc(doc(db, COLECAO, id), { ...camposDoForm(form), atualizadoPor: autor, atualizadoEm: serverTimestamp() });

export const excluirManutencao = (id: string) => deleteDoc(doc(db, COLECAO, id));

// Sugestões do "Em uso por": os nomes do quadro Banco de Currículos do Friday, pela Function almoxarifadoPessoasFriday
// (o quadro não é lido pelas Rules). Uma chamada por carregamento da tela; se falhar, tenta de novo na próxima abertura.
let pessoas: Promise<string[]> | null = null;

export function sugestoesEmUsoPor(): Promise<string[]> {
  pessoas ??= httpsCallable<void, { pessoas?: { nome: string }[] }>(functions, 'almoxarifadoPessoasFriday')()
    .then((r) => [...new Set((r.data?.pessoas ?? []).map((p) => p.nome))])
    .catch((err) => { pessoas = null; throw err; });
  return pessoas;
}
