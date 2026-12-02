import { collection, deleteField, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, type FirestoreError } from 'firebase/firestore';
import { db } from '../../firebase';
import type { EtiquetaStatus } from '../cronograma-logistica/domain/status';
import {
  ETIQUETAS_PADRAO, STATUS_NAO_INICIADO, ordenarProjetos, projetoDoDocumento, proximaOrdem,
  type DataPlano, type Pessoa, type Projeto,
} from './projetosDominio';

// Gestão de Projetos: gestao-projetos (um documento por projeto, etapas no mapa etapas.{id}) e gestao-projetos-config/status
// (as etiquetas). Contrato: The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md. Cada gravação muda uma etapa só, pelo
// caminho do campo (duas pessoas em etapas diferentes não se atropelam), e diz qual em etapaAlterada (as Rules conferem).

const PROJETOS = 'gestao-projetos';
const CONFIG = 'gestao-projetos-config';

/** Campos da etapa como estão no documento. */
export type CamposEtapa = {
  nome: string; comoFazer: string; responsaveis: Pessoa[]; inicio: DataPlano; prazo: DataPlano; status: string; adiamento: string;
};

export function ouvirProjetos(onNext: (projetos: Projeto[]) => void, onError: (erro: FirestoreError) => void) {
  return onSnapshot(collection(db, PROJETOS), (snap) => {
    onNext(ordenarProjetos(snap.docs.map((d) => projetoDoDocumento(d.id, d.data()))));
  }, onError);
}

/** Etiquetas de status (gestao-projetos-config/status); sem o documento, as três do Excel. */
export function ouvirEtiquetas(onNext: (etiquetas: EtiquetaStatus[]) => void, onError: (erro: FirestoreError) => void) {
  return onSnapshot(doc(db, CONFIG, 'status'), (snap) => {
    const lista = snap.exists() && Array.isArray(snap.data().etiquetas) ? snap.data().etiquetas as unknown[] : null;
    if (!lista) { onNext([...ETIQUETAS_PADRAO]); return; }
    onNext(lista.flatMap((item) => {
      const e = item as Partial<Record<keyof EtiquetaStatus, unknown>> | null;
      return e && typeof e.id === 'string' && typeof e.nome === 'string' ? [{ id: e.id, nome: e.nome, cor: typeof e.cor === 'string' ? e.cor : '#c4c4c4' }] : [];
    }));
  }, onError);
}

export const salvarEtiquetas = (etiquetas: readonly EtiquetaStatus[], autor: Pessoa) =>
  setDoc(doc(db, CONFIG, 'status'), { schemaVersion: 1, etiquetas, atualizadoPorUid: autor.uid, atualizadoEm: serverTimestamp() });

const assinatura = (autor: Pessoa, etapaAlterada: string) => ({ etapaAlterada, atualizadoPor: autor, atualizadoEm: serverTimestamp() });

export function mudarEtapa(projeto: Projeto, etapaId: string, campos: Partial<CamposEtapa>, autor: Pessoa) {
  const caminhos = Object.fromEntries(Object.entries(campos).map(([campo, valor]) => [`etapas.${etapaId}.${campo}`, valor]));
  return updateDoc(doc(db, PROJETOS, projeto.docId), { ...caminhos, ...assinatura(autor, etapaId) });
}

export function criarEtapa(projeto: Projeto, nome: string, autor: Pessoa) {
  const id = doc(collection(db, PROJETOS)).id;
  const etapa: CamposEtapa & { ordem: number } = {
    nome, comoFazer: '', responsaveis: [], inicio: null, prazo: null, status: STATUS_NAO_INICIADO, adiamento: '', ordem: proximaOrdem(projeto),
  };
  return updateDoc(doc(db, PROJETOS, projeto.docId), { [`etapas.${id}`]: etapa, ...assinatura(autor, id) });
}

export const excluirEtapa = (projeto: Projeto, etapaId: string, autor: Pessoa) =>
  updateDoc(doc(db, PROJETOS, projeto.docId), { [`etapas.${etapaId}`]: deleteField(), ...assinatura(autor, etapaId) });
