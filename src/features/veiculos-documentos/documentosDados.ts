import { addDoc, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, updateDoc, where, type FirestoreError } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  camposDoForm, documentoDoFirestore, ordenarDocumentos, type DocumentoForm, type DocumentoVeiculo, type PessoaRef,
} from './documentosDominio';

// veiculos-documentos: um documento por IPVA, tacógrafo ou AET de um veículo (The Manuscript,
// 01_FIRESTORE/COLECOES/veiculos-documentos.md). A janela "Documentos" lê só os do veículo, em tempo real, enquanto está aberta.
const COLECAO = 'veiculos-documentos';

export function ouvirDocumentos(
  veiculoId: string,
  onNext: (lista: DocumentoVeiculo[]) => void,
  onError: (erro: FirestoreError) => void,
) {
  return onSnapshot(query(collection(db, COLECAO), where('veiculoId', '==', veiculoId)), (snap) => {
    const lista = snap.docs.map((d) => documentoDoFirestore(d.id, d.data())).filter((d): d is DocumentoVeiculo => d !== null);
    onNext(ordenarDocumentos(lista));
  }, onError);
}

export const criarDocumento = (veiculoId: string, form: DocumentoForm, autor: PessoaRef) => addDoc(collection(db, COLECAO), {
  schemaVersion: 1, veiculoId, ...camposDoForm(form),
  criadoPor: autor, registradoEm: serverTimestamp(), atualizadoPor: autor, atualizadoEm: serverTimestamp(),
});

export const editarDocumento = (id: string, form: DocumentoForm, autor: PessoaRef) =>
  updateDoc(doc(db, COLECAO, id), { ...camposDoForm(form), atualizadoPor: autor, atualizadoEm: serverTimestamp() });

export const excluirDocumento = (id: string) => deleteDoc(doc(db, COLECAO, id));
