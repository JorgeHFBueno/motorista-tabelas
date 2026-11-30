// Listas guardadas no aparelho (2026-11-30): veículos, obras, motoristas e a obra Fábrica das telas /motorista. O cache
// do próprio Firestore fica atrás do Auth, que sem internet (com sinal) demora até 30 s para responder
// (src/services/sessaoLocal.ts); por isso cada lista que chega do Firestore também é guardada aqui, e, se o Firestore não
// responder em ESPERA_LISTA_MS, a tela usa a cópia guardada (a consulta continua e renova a cópia quando chegar).
// IndexedDB (structured clone): obras e veículos não cabem bem no localStorage.
import type { ItemFrotaV2 } from '../../../utils/cadastrosV2';
import { uidDaSessaoEmUso } from '../../../services/sessaoLocal';

export const ESPERA_LISTA_MS = 3000;

type Agenda = { agendar: (fn: () => void, ms: number) => unknown; cancelar: (id: unknown) => void };
const agendaReal: Agenda = { agendar: (fn, ms) => setTimeout(fn, ms), cancelar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

/**
 * A consulta, ou a cópia guardada se ela não responder em `esperaMs` (ou falhar). Sem cópia, espera a consulta. O que
 * a consulta trouxer é guardado, mesmo depois de a tela já ter usado a cópia.
 */
export function comCopiaLocal<T>(opcoes: {
  buscar: () => Promise<T>;
  ler: () => Promise<T | null>;
  guardar: (valor: T) => Promise<void>;
  esperaMs?: number;
  agenda?: Agenda;
}): Promise<T> {
  const { buscar, ler, guardar, esperaMs = ESPERA_LISTA_MS, agenda = agendaReal } = opcoes;
  const consulta = buscar();
  consulta.then((valor) => guardar(valor)).catch(() => undefined);
  return new Promise<T>((resolve, reject) => {
    let pronto = false;
    const usarCopia = async (erro?: unknown) => {
      const copia = await ler().catch(() => null);
      if (pronto) return;
      if (copia != null) {
        pronto = true;
        resolve(copia);
      } else if (erro !== undefined) {
        pronto = true;
        reject(erro);
      }
      // Sem cópia e sem erro: continua esperando a consulta.
    };
    const relogio = agenda.agendar(() => void usarCopia(), esperaMs);
    consulta.then(
      (valor) => {
        agenda.cancelar(relogio);
        if (pronto) return;
        pronto = true;
        resolve(valor);
      },
      (erro: unknown) => {
        agenda.cancelar(relogio);
        void usarCopia(erro);
      },
    );
  });
}

// ------------------------------------------------------------------ IndexedDB

const BANCO = 'ledur-listas';
const LOJA = 'listas';
let aberto: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  aberto ??= new Promise((resolve, reject) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => {
      if (!pedido.result.objectStoreNames.contains(LOJA)) pedido.result.createObjectStore(LOJA);
    };
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => {
      aberto = null;
      reject(pedido.error);
    };
  });
  return aberto;
}

async function executar<T>(modo: IDBTransactionMode, acao: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const transacao = db.transaction(LOJA, modo);
    const pedido = acao(transacao.objectStore(LOJA));
    transacao.oncomplete = () => resolve(pedido.result);
    transacao.onerror = () => reject(transacao.error);
    transacao.onabort = () => reject(transacao.error);
  });
}

const lerLista = async <T>(chave: string): Promise<T | null> => (await executar<T | undefined>('readonly', (s) => s.get(chave))) ?? null;
const guardarLista = async <T>(chave: string, valor: T): Promise<void> => { await executar('readwrite', (s) => s.put(valor, chave)); };

/**
 * A consulta com cópia guardada sob `chave` (ex.: "veiculos"). Com a sessão guardada em uso o Auth ainda não respondeu, e
 * o Firestore só responde depois dele: a cópia vale na hora.
 */
export const guardada = <T>(chave: string, buscar: () => Promise<T>): Promise<T> => comCopiaLocal({
  buscar,
  ler: () => lerLista<T>(chave),
  guardar: (valor) => guardarLista(chave, valor),
  esperaMs: uidDaSessaoEmUso() ? 0 : ESPERA_LISTA_MS,
});

/** Veículo sem os dados crus do Firestore (que podem não ser copiáveis) e sem as datas, que as telas não usam. */
export const veiculoParaGuardar = (v: ItemFrotaV2): ItemFrotaV2 => ({ ...v, raw: {}, dataQuilometragemInicial: null, dataUltimaAtualizacao: null });
