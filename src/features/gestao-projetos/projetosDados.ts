import { collection, deleteField, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, type FirestoreError } from 'firebase/firestore';
import { db } from '../../firebase';
import type { EtiquetaStatus } from '../cronograma-logistica/domain/status';
import {
  ETIQUETAS_PADRAO, STATUS_NAO_INICIADO, ordenarProjetos, participantesDe, projetoDoDocumento, proximaOrdem,
  type DataPlano, type Etapa, type Pessoa, type Projeto,
} from './projetosDominio';

// Gestão de Projetos: gestao-projetos (um documento por projeto, etapas no mapa etapas.{id}) e gestao-projetos-config/status
// (as etiquetas). Contrato: The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md. Cada gravação muda uma etapa só, pelo
// caminho do campo (duas pessoas em etapas diferentes não se atropelam), e diz qual em etapaAlterada (as Rules conferem).
// Quando os responsáveis mudam (ou a etapa sai), a gravação relê o projeto e regrava participantes no mesmo passo.

const PROJETOS = 'gestao-projetos';
const CONFIG = 'gestao-projetos-config';

/** Campos da etapa como estão no documento. */
export type CamposEtapa = {
  nome: string; comoFazer: string; responsaveis: Pessoa[]; inicio: DataPlano; prazo: DataPlano; status: string; adiamento: string;
};

/** Todos os projetos (quem vê a área) ou, com o uid, só os do participante (as Rules só deixam ler esses). */
export function ouvirProjetos(onNext: (projetos: Projeto[]) => void, onError: (erro: FirestoreError) => void, participante?: string) {
  const fonte = participante ? query(collection(db, PROJETOS), where('participantes', 'array-contains', participante)) : collection(db, PROJETOS);
  return onSnapshot(fonte, (snap) => {
    onNext(ordenarProjetos(snap.docs.map((d) => projetoDoDocumento(d.id, d.data()))));
  }, onError);
}

/** Os projetos em que a pessoa é responsável, numa leitura só (Home, coluna Meus projetos). */
export async function lerMeusProjetos(uid: string) {
  const snap = await getDocs(query(collection(db, PROJETOS), where('participantes', 'array-contains', uid)));
  return ordenarProjetos(snap.docs.map((d) => projetoDoDocumento(d.id, d.data())));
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

/** Grava a alteração com participantes recalculado sobre o projeto lido agora (outra pessoa pode ter mudado outra etapa). */
const comParticipantes = (projeto: Projeto, etapaId: string, alteracao: Record<string, unknown>, depois: (etapas: readonly Etapa[]) => readonly Etapa[], autor: Pessoa) =>
  runTransaction(db, async (tx) => {
    const ref = doc(db, PROJETOS, projeto.docId);
    const atual = await tx.get(ref);
    if (!atual.exists()) throw new Error('o projeto não existe mais');
    const etapas = depois(projetoDoDocumento(atual.id, atual.data()).etapas);
    tx.update(ref, { ...alteracao, participantes: participantesDe(etapas), ...assinatura(autor, etapaId) });
  });

export function mudarEtapa(projeto: Projeto, etapaId: string, campos: Partial<CamposEtapa>, autor: Pessoa) {
  const caminhos = Object.fromEntries(Object.entries(campos).map(([campo, valor]) => [`etapas.${etapaId}.${campo}`, valor]));
  const { responsaveis } = campos;
  if (responsaveis) {
    return comParticipantes(projeto, etapaId, caminhos, (etapas) => etapas.map((e) => (e.id === etapaId ? { ...e, responsaveis } : e)), autor);
  }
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
  comParticipantes(projeto, etapaId, { [`etapas.${etapaId}`]: deleteField() }, (etapas) => etapas.filter((e) => e.id !== etapaId), autor);
