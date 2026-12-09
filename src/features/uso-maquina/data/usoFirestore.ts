// Uso de máquina no aparelho (IndexedDB `ledur-uso-maquina`) e no Firestore (`atividades`, tipo `uso_maquina`), com a
// fila de envio no molde da Saída/Chegada (envio com a tela aberta, ao voltar a internet e ao voltar para o app).
import { Timestamp, collection, doc, getDocs, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { useEffect, useSyncExternalStore } from 'react';
import { app, db } from '../../../firebase';
import { uidDaSessaoEmUso } from '../../../services/sessaoLocal';
import { listVeiculosAtivos } from '../../../services/veiculos.service';
import type { ItemFrotaV2 } from '../../../utils/cadastrosV2';
import { guardada, veiculoParaGuardar } from '../../saida-chegada/data/listasGuardadas';
import { EnviadorUsos, type ArmazenamentoUsos, type DestinoUsos } from '../domain/enviador';
import {
  TIPO_USO, atualizacaoParada, deveAtualizarHorimetro, documentoUso, lerInicioUso, maquinaDeUso, type InicioUso, type UsoLocal,
} from '../domain/uso';

// ------------------------------------------------------------------ aparelho

const BANCO = 'ledur-uso-maquina';
const LOJA = 'usos';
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
  const banco = await abrir();
  return new Promise((resolve, reject) => {
    const transacao = banco.transaction(LOJA, modo);
    const pedido = acao(transacao.objectStore(LOJA));
    transacao.oncomplete = () => resolve(pedido.result);
    transacao.onerror = () => reject(transacao.error);
    transacao.onabort = () => reject(transacao.error);
  });
}

const armazenamento: ArmazenamentoUsos = {
  listar: () => executar<UsoLocal[]>('readonly', (s) => s.getAll()),
  salvar: async (uso) => { await executar('readwrite', (s) => s.put(uso, uso.inicio.id)); },
  remover: async (id) => { await executar('readwrite', (s) => s.delete(id)); },
};

// ------------------------------------------------------------------ Firestore

const registro = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Sobe o horímetro da máquina (só sobe), na mesma transação. */
function horimetroDaMaquina(dadosMaquina: Record<string, unknown> | undefined, valor: number) {
  const atual = registro(dadosMaquina?.operacional).quilometragemUltima;
  return deveAtualizarHorimetro(typeof atual === 'number' ? Math.trunc(atual) : null, valor);
}

const destino: DestinoUsos = {
  async gravarInicio(uso) {
    const atividade = doc(db, 'atividades', uso.inicio.id);
    const maquina = doc(db, 'veiculos-v2', uso.inicio.itemFrotaId);
    await runTransaction(db, async (tx) => {
      if ((await tx.get(atividade)).exists()) return;
      const dadosMaquina = await tx.get(maquina);
      if (!dadosMaquina.exists()) throw new Error(`A máquina ${uso.inicio.itemFrotaSnapshot.identificador} não está mais no cadastro.`);
      tx.set(atividade, documentoUso(uso, (d) => Timestamp.fromDate(d), serverTimestamp()));
      const valor = uso.parada?.horimetro ?? uso.inicio.horimetro;
      if (horimetroDaMaquina(dadosMaquina.data(), valor)) {
        tx.update(maquina, { 'operacional.quilometragemUltima': valor, 'operacional.dataUltimaAtualizacao': serverTimestamp() });
      }
    });
  },

  async gravarParada(uso) {
    const parada = uso.parada;
    if (!parada) return;
    const atividade = doc(db, 'atividades', uso.inicio.id);
    const maquina = doc(db, 'veiculos-v2', uso.inicio.itemFrotaId);
    await runTransaction(db, async (tx) => {
      const atual = await tx.get(atividade);
      if (!atual.exists()) throw new Error('O uso não está no servidor.');
      // Outra pessoa já parou: nada a fazer.
      if (atual.data().emUso !== true) return;
      const dadosMaquina = await tx.get(maquina);
      tx.update(atividade, atualizacaoParada(parada, (d) => Timestamp.fromDate(d), serverTimestamp()));
      if (dadosMaquina.exists() && horimetroDaMaquina(dadosMaquina.data(), parada.horimetro)) {
        tx.update(maquina, { 'operacional.quilometragemUltima': parada.horimetro, 'operacional.dataUltimaAtualizacao': serverTimestamp() });
      }
    });
  },
};

export const enviador = new EnviadorUsos({
  armazenamento,
  destino,
  // Com a sessão guardada em uso (sem resposta do Auth), mostra o que é desta pessoa; o envio só passa com o Auth.
  uidAtual: () => getAuth(app).currentUser?.uid ?? uidDaSessaoEmUso(),
});

/** Máquinas (`EXTRA`) ativas, por identificador; sem resposta, a cópia guardada no aparelho. */
export const listarMaquinas = (): Promise<ItemFrotaV2[]> => guardada('maquinas-uso', async () => (await listVeiculosAtivos())
  .filter(maquinaDeUso)
  .sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR'))
  .map(veiculoParaGuardar));

/** Usos abertos de qualquer operador; vindo do servidor, esquece aqui os que foram parados em outro lugar. */
export const listarUsosAbertos = (): Promise<InicioUso[]> => guardada('usos-abertos', async () => {
  const snapshot = await getDocs(query(collection(db, 'atividades'), where('tipo', '==', TIPO_USO), where('emUso', '==', true)));
  const usos = snapshot.docs.map((d) => lerInicioUso(d.id, d.data())).filter((u): u is InicioUso => u !== null);
  if (!snapshot.metadata.fromCache) await enviador.esquecerParadosEmOutroLugar(new Set(usos.map((u) => u.id)));
  return usos;
});

let iniciada = false;

function iniciarFila() {
  if (iniciada) return;
  iniciada = true;
  window.addEventListener('online', () => void enviador.enviarPendentes({ forcar: true }));
  onAuthStateChanged(getAuth(app), () => void enviador.enviarPendentes());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void enviador.enviarPendentes();
  });
  window.addEventListener('beforeunload', (e) => {
    const { locais, enviando } = enviador.obterEstado();
    if (enviando || locais.some((u) => !u.inicioEnviado || u.parada)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  navigator.storage?.persist?.().catch(() => undefined);
}

/** Estado da fila para a tela; ao montar, liga os gatilhos e tenta enviar o que estiver pendente. */
export function useFilaUsos() {
  useEffect(() => {
    iniciarFila();
    void enviador.enviarPendentes();
  }, []);
  return useSyncExternalStore(enviador.assinar, enviador.obterEstado);
}
