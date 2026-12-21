// mecanica-tarefas (The Manuscript, 01_FIRESTORE/COLECOES/mecanica-tarefas.md) e as manutenções (manutencoes-v2) que o
// Cronograma Mecânica mostra. Leitura pedida pelo responsável (2026-12-17): as abertas e as do mês; outro mês, quando a
// pessoa troca. Só consultas de um campo (índices automáticos).
import {
  Timestamp, collection, deleteDoc, doc, documentId, getDocs, query, runTransaction, serverTimestamp, updateDoc, where, writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { lerRevisao, type RevisaoLida } from '../revisao/domain/documento';
import type { Dia } from '../revisao/domain/registro';
import type { Mes } from './cronogramaMecanicaDominio';
import {
  camposDoForm, limitesDoMes, mesDoCodigo, tarefaDoDocumento, type PessoaRef, type Tarefa, type TarefaForm,
} from './tarefasDominio';

const TAREFAS = 'mecanica-tarefas';
/** Um documento por mês (AAAA-MM) com o último número de código dado (2026-12-21). */
const CONTADORES = 'mecanica-contadores';
const MANUTENCOES = 'manutencoes-v2';

async function buscar<T>(colecao: string, ler: (id: string, d: Record<string, unknown>) => T, ...filtros: QueryConstraint[]): Promise<Map<string, T>> {
  const snap = await getDocs(query(collection(db, colecao), ...filtros));
  return new Map(snap.docs.map((d) => [d.id, ler(d.id, d.data())]));
}

/** Busca por ids em lotes de 30 (limite do `in`). */
async function porIds<T>(colecao: string, campo: 'id' | 'manutencaoId', ids: readonly string[], ler: (id: string, d: Record<string, unknown>) => T): Promise<Map<string, T>> {
  const lotes: string[][] = [];
  for (let i = 0; i < ids.length; i += 30) lotes.push(ids.slice(i, i + 30) as string[]);
  const mapas = await Promise.all(lotes.map((lote) => buscar(colecao, ler, where(campo === 'id' ? documentId() : campo, 'in', lote))));
  return new Map(mapas.flatMap((m) => [...m]));
}

const inicioDoDia = (dia: Dia) => Timestamp.fromDate(new Date(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10))));
const lerManutencao = (id: string, d: Record<string, unknown>) => lerRevisao(id, d);

/**
 * As tarefas e as manutenções do mês e as abertas: tarefas abertas, criadas, planejadas ou concluídas no mês;
 * manutenções abertas, que foram ou voltaram no mês. Depois, as tarefas ligadas a essas manutenções e as manutenções das
 * tarefas abertas que ficaram de fora (para saber se o app já as fechou).
 */
export async function carregarCronograma(mes: Mes): Promise<{ tarefas: Tarefa[]; manutencoes: RevisaoLida[] }> {
  const { de, ate } = limitesDoMes(mes);
  const fimExclusivo = Timestamp.fromMillis(inicioDoDia(ate).toMillis() + 86_400_000);
  const [abertas, criadas, planejadas, concluidas, mAbertas, mForam, mVoltaram] = await Promise.all([
    buscar(TAREFAS, tarefaDoDocumento, where('aberta', '==', true)),
    buscar(TAREFAS, tarefaDoDocumento, where('criadoEm', '>=', inicioDoDia(de)), where('criadoEm', '<', fimExclusivo)),
    buscar(TAREFAS, tarefaDoDocumento, where('data', '>=', de), where('data', '<=', ate)),
    buscar(TAREFAS, tarefaDoDocumento, where('concluidaEm', '>=', de), where('concluidaEm', '<=', ate)),
    buscar(MANUTENCOES, lerManutencao, where('status', '==', 'aberta')),
    buscar(MANUTENCOES, lerManutencao, where('datas.entrada', '>=', de), where('datas.entrada', '<=', ate)),
    buscar(MANUTENCOES, lerManutencao, where('datas.retorno', '>=', de), where('datas.retorno', '<=', ate)),
  ]);
  const tarefas = new Map([...abertas, ...criadas, ...planejadas, ...concluidas]);
  const manutencoes = new Map([...mAbertas, ...mForam, ...mVoltaram]);
  const ligadas = await porIds(TAREFAS, 'manutencaoId', [...manutencoes.keys()], tarefaDoDocumento);
  for (const [id, t] of ligadas) tarefas.set(id, t);
  const faltam = [...tarefas.values()].filter((t) => t.status !== 'feito' && t.manutencaoId && !manutencoes.has(t.manutencaoId)).map((t) => t.manutencaoId!);
  for (const [id, m] of await porIds(MANUTENCOES, 'id', [...new Set(faltam)], lerManutencao)) manutencoes.set(id, m);
  return { tarefas: [...tarefas.values()], manutencoes: [...manutencoes.values()] };
}

const assinatura = (autor: PessoaRef) => ({ atualizadoPor: autor, atualizadoEm: serverTimestamp() });

/**
 * `checklist`: a avaria de onde o mecânico abriu a tarefa (2026-12-17); sem ela, o campo não é gravado. A tarefa nasce com
 * o código (2026-12-21): o contador do mês (mecanica-contadores/AAAA-MM) sobe um na mesma transação, então duas pessoas
 * criando ao mesmo tempo não repetem número (como o CronoLog).
 */
export async function criarTarefa(form: TarefaForm, autor: PessoaRef, hoje: Dia, checklist: Tarefa['checklist'] = null): Promise<string> {
  const ref = doc(collection(db, TAREFAS));
  const mes = mesDoCodigo(hoje);
  const contadorRef = doc(db, CONTADORES, mes);
  await runTransaction(db, async (transacao) => {
    const contador = await transacao.get(contadorRef);
    const ultimo = contador.exists() && typeof contador.data().ultimo === 'number' ? contador.data().ultimo as number : 0;
    const numero = ultimo + 1;
    if (contador.exists()) transacao.update(contadorRef, { ultimo: numero });
    else transacao.set(contadorRef, { ultimo: numero });
    transacao.set(ref, {
      schemaVersion: 1,
      codigo: { mes, numero },
      ...camposDoForm(form, hoje, null),
      manutencaoId: null, comecadaEm: null, comecadaPor: null,
      origem: 'web', friday: null,
      ...(checklist ? { checklist } : {}),
      criadoEm: serverTimestamp(), criadoPor: autor,
      ...assinatura(autor),
    });
  });
  return ref.id;
}

export const editarTarefa = (antes: Tarefa, form: TarefaForm, autor: PessoaRef, hoje: Dia) =>
  updateDoc(doc(db, TAREFAS, antes.id), { ...camposDoForm(form, hoje, antes), ...assinatura(autor) });

/** Desfaz a ligação com a manutenção (rascunho descartado num aparelho que não avisou). */
export const desligarManutencao = (id: string, autor: PessoaRef) =>
  updateDoc(doc(db, TAREFAS, id), { manutencaoId: null, comecadaEm: null, comecadaPor: null, ...assinatura(autor) });

export const excluirTarefa = (id: string) => deleteDoc(doc(db, TAREFAS, id));

/** Grava Feito nas tarefas cuja manutenção o app fechou (só quem edita a área). */
export async function concluirPeloApp(lista: readonly { id: string; concluidaEm: Dia }[], autor: PessoaRef) {
  if (!lista.length) return;
  const lote = writeBatch(db);
  for (const t of lista) lote.update(doc(db, TAREFAS, t.id), { status: 'feito', aberta: false, concluidaEm: t.concluidaEm, ...assinatura(autor) });
  await lote.commit();
}

// ---------------------------------------------------------------- /motorista/manutencao (mecânico)

/** As tarefas abertas de uma avaria de checklist (histórico do mecânico). */
export async function tarefasDoChecklist(checklistId: string): Promise<Tarefa[]> {
  return [...(await buscar(TAREFAS, tarefaDoDocumento, where('checklist.id', '==', checklistId))).values()];
}

/** As tarefas abertas (o mecânico escolhe entre as programadas que ainda não começaram). */
export async function listarTarefasAbertas(): Promise<Tarefa[]> {
  return [...(await buscar(TAREFAS, tarefaDoDocumento, where('aberta', '==', true))).values()];
}

/** Liga a tarefa à manutenção que o mecânico começou (id gerado no aparelho, antes de enviar). */
export const comecarTarefa = (tarefaId: string, manutencaoId: string, autor: PessoaRef) =>
  updateDoc(doc(db, TAREFAS, tarefaId), { manutencaoId, comecadaEm: serverTimestamp(), comecadaPor: autor, ...assinatura(autor) });

/** O mecânico descartou o rascunho: a tarefa volta a ser programada. */
export const desfazerComeco = (tarefaId: string, autor: PessoaRef) =>
  updateDoc(doc(db, TAREFAS, tarefaId), { manutencaoId: null, comecadaEm: null, comecadaPor: null, ...assinatura(autor) });
