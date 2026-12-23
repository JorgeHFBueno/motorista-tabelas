import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type FirestoreError } from 'firebase/firestore';
import { db } from '../../firebase';
import { somarDias, type LinhaDda } from './ddaDominio';
import {
  camposDaDecisao, camposDaRegra, camposDoBoleto, decisaoDoDocumento, regraDoDocumento, regraVazia,
  type DecisaoDda, type FormDecisao, type FormRegra, type PessoaRef, type RegraFornecedor,
} from './ddaDecisoes';

// escritorio-dda-decisoes e escritorio-dda-regras (The Manuscript, 01_FIRESTORE/COLECOES/escritorio-dda.md). Só quem edita o Escritório lê e grava.
const DECISOES = 'escritorio-dda-decisoes';
const REGRAS = 'escritorio-dda-regras';
/** Boleto vencido há mais que isso já saiu do DDA: a decisão fica guardada, mas a tela não a lê. */
const DIAS_LIDOS = 120;

const assinatura = (autor: PessoaRef) => ({ atualizadoPor: autor, atualizadoEm: serverTimestamp() });

export function ouvirDecisoes(hoje: string, onNext: (m: Map<string, DecisaoDda>) => void, onError: (e: FirestoreError) => void) {
  return onSnapshot(query(collection(db, DECISOES), where('vencimento', '>=', somarDias(hoje, -DIAS_LIDOS))),
    (s) => onNext(new Map(s.docs.map((d) => [d.id, decisaoDoDocumento(d.data())]))), onError);
}

export function ouvirRegras(onNext: (m: Map<string, RegraFornecedor>) => void, onError: (e: FirestoreError) => void) {
  return onSnapshot(collection(db, REGRAS), (s) => onNext(new Map(s.docs.map((d) => [d.id, regraDoDocumento(d.id, d.data())]))), onError);
}

export const gravarDecisao = (b: LinhaDda, form: FormDecisao, existe: boolean, autor: PessoaRef) => {
  const ref = doc(db, DECISOES, b.id);
  return existe
    ? updateDoc(ref, { ...camposDaDecisao(form), ...assinatura(autor) })
    : setDoc(ref, { schemaVersion: 1, ...camposDoBoleto(b), ...camposDaDecisao(form), criadoPor: autor, registradoEm: serverTimestamp(), ...assinatura(autor) });
};

/** Regra sem marca e sem anotação não serve para nada: é apagada. */
export async function gravarRegra(b: LinhaDda, form: FormRegra, existe: boolean, autor: PessoaRef) {
  const ref = doc(db, REGRAS, b.fornecedor.documento);
  if (regraVazia(form)) { if (existe) await deleteDoc(ref); return; }
  if (existe) await updateDoc(ref, { ...camposDaRegra(form), ...assinatura(autor) });
  else await setDoc(ref, { schemaVersion: 1, documento: b.fornecedor.documento, nome: b.fornecedor.nome, ...camposDaRegra(form), criadoPor: autor, registradoEm: serverTimestamp(), ...assinatura(autor) });
}
