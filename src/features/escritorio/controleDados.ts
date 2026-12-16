import { collection, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch, type FirestoreError } from 'firebase/firestore';
import { db } from '../../firebase';
import { listObrasAtivas } from '../../services/obras.service';
import { obraLabel } from '../../utils/cadastrosV2';
import { FirestoreMestresDataSource } from '../cronograma-obras/data/mestresFirestore';
import { camposDoForm, lancamentoDoDocumento, ordenar, vencimentosDaSerie, type Lancamento, type LancamentoForm, type PagoNo, type PessoaRef } from './controleDominio';

// escritorio-controle: um documento por lançamento (The Manuscript, 01_FIRESTORE/COLECOES/escritorio-controle.md).
// A tela lê a coleção inteira em tempo real (algumas dezenas de lançamentos por mês).
const COLECAO = 'escritorio-controle';

export function ouvirLancamentos(onNext: (lista: Lancamento[]) => void, onError: (erro: FirestoreError) => void) {
  return onSnapshot(collection(db, COLECAO), (snap) => {
    onNext(ordenar(snap.docs.map((d) => lancamentoDoDocumento(d.id, d.data()))));
  }, onError);
}

const assinatura = (autor: PessoaRef) => ({ atualizadoPor: autor, atualizadoEm: serverTimestamp() });

/** Cria o lançamento e as repetições de uma vez; a série leva o ID do primeiro. */
export async function criarLancamentos(form: LancamentoForm, autor: PessoaRef) {
  const vencimentos = vencimentosDaSerie(form.vencimento, form.repetir, form.vezes);
  const refs = vencimentos.map(() => doc(collection(db, COLECAO)));
  const serieId = vencimentos.length > 1 ? refs[0].id : '';
  const campos = camposDoForm(form);
  const lote = writeBatch(db);
  vencimentos.forEach((vencimento, i) => lote.set(refs[i], {
    schemaVersion: 1, ...campos, vencimento, pagoEm: i === 0 ? campos.pagoEm : '', pagoNo: i === 0 ? campos.pagoNo : '', serieId, serieOrdem: i,
    criadoPor: autor, registradoEm: serverTimestamp(), ...assinatura(autor),
  }));
  await lote.commit();
  return vencimentos.length;
}

export const editarLancamento = (id: string, form: LancamentoForm, autor: PessoaRef) =>
  updateDoc(doc(db, COLECAO, id), { ...camposDoForm(form), ...assinatura(autor) });

/** Paga hoje no caixa ou no banco; pagoNo '' = volta a "a pagar". */
export const marcarPago = (id: string, pagoNo: PagoNo | '', hoje: string, autor: PessoaRef) =>
  updateDoc(doc(db, COLECAO, id), { pagoEm: pagoNo ? hoje : '', pagoNo, ...assinatura(autor) });

export async function excluirLancamentos(ids: readonly string[]) {
  const lote = writeBatch(db);
  for (const id of ids) lote.delete(doc(db, COLECAO, id));
  await lote.commit();
}

export type Opcao = { id: string; nome: string };

/** Obras em andamento de obras-v2, pelo nome da tela. */
export const carregarObras = (): Promise<Opcao[]> =>
  listObrasAtivas().then((obras) => obras.map((o) => ({ id: o.id, nome: obraLabel(o) })));

/** Os mestres do CronoObra (monday-mestres), em ordem alfabética. */
export const carregarMestres = (): Promise<Opcao[]> =>
  new FirestoreMestresDataSource().carregar()
    .then(({ mestres }) => mestres.map((m) => ({ id: m.id, nome: m.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
