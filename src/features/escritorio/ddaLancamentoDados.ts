import { collection, doc, onSnapshot, type FirestoreError } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../firebase';
import { lancamentoDoDocumento, type LancamentoErp, type RoboLancador, type StatusLancamento } from './ddaLancamento';

// A fila do Lançar no ERP: a tela só lê (as Rules negam gravar); quem muda é a Function escritorioDdaLancar.
type Pedido = { acao: 'pedir'; tipo: 'titulo' | 'nota'; boleto: string; dados: unknown } | { acao: 'aprovar'; boleto: string; versao: number } | { acao: 'cancelar'; boleto: string } | { acao: 'resolver'; boleto: string; titulo: string | null };
const lancar = httpsCallable<Pedido, { status: StatusLancamento; versao: number }>(functions, 'escritorioDdaLancar', { timeout: 60_000 });

export const enviarPedido = async (p: Pedido) => (await lancar(p)).data;

export function ouvirLancamentos(onNext: (m: Map<string, LancamentoErp>) => void, onError: (e: FirestoreError) => void) {
  return onSnapshot(collection(db, 'escritorio-dda-lancamentos'), (s) => onNext(new Map(s.docs.map((d) => [d.id, lancamentoDoDocumento(d.id, d.data())]))), onError);
}

export function ouvirRobo(onNext: (r: RoboLancador | null) => void, onError: (e: FirestoreError) => void) {
  return onSnapshot(doc(db, 'escritorio-dda-robo', 'lancador'), (s) => {
    const d = s.data();
    onNext(d ? { grava: d.grava === true, vistoEm: d.vistoEm?.toDate?.() ?? null } : null);
  }, onError);
}
