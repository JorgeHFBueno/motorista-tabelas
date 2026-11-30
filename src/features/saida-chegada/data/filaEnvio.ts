// A fila de envio da tela: uma por aba, com reenvio ao abrir, ao voltar a internet e ao voltar para o app. O envio só
// acontece com o app aberto (limite do navegador; no app Flutter também é assim).
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { useEffect, useSyncExternalStore } from 'react';
import { uidDaSessaoEmUso } from '../../../services/sessaoLocal';
import { app } from '../../../firebase';
import { EnviadorAtividades } from '../domain/enviador';
import { listarPendentes, removerPendente, salvarPendente } from './armazenamentoLocal';
import { destinoFirebase } from './atividadesFirestore';

export const enviador = new EnviadorAtividades({
  armazenamento: { listarPendentes, salvarPendente, removerPendente },
  destino: destinoFirebase,
  // Com a sessão guardada em uso (sem resposta do Auth), conta o que é desta pessoa; o envio só passa com o Auth.
  uidAtual: () => getAuth(app).currentUser?.uid ?? uidDaSessaoEmUso(),
});

let iniciada = false;

/** Liga uma vez os gatilhos de reenvio e pede armazenamento persistente (o navegador pode apagar dados de sites). */
function iniciarFila() {
  if (iniciada) return;
  iniciada = true;
  window.addEventListener('online', () => void enviador.enviarPendentes({ forcar: true }));
  // O Auth respondeu (ou trocou de pessoa): conta e envia o que é de quem está logado.
  onAuthStateChanged(getAuth(app), () => void enviador.enviarPendentes());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void enviador.enviarPendentes();
  });
  // Fechar a aba com envio pendente: o navegador pergunta se quer sair.
  window.addEventListener('beforeunload', (e) => {
    const { pendentes, enviando } = enviador.obterEstado();
    if (pendentes.length > 0 || enviando) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  navigator.storage?.persist?.().catch(() => undefined);
}

/** Estado da fila para a tela; ao montar, liga os gatilhos e tenta enviar o que estiver pendente. */
export function useFilaEnvio() {
  useEffect(() => {
    iniciarFila();
    void enviador.enviarPendentes();
  }, []);
  return useSyncExternalStore(enviador.assinar, enviador.obterEstado);
}
