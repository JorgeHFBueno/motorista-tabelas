import { useSyncExternalStore } from 'react';
import { usaCorvo } from '../../components/avisos/preferenciaCorvo';

// Ferramenta "Corvo" (Ferramentas, no cabeçalho): liga o corvo 3D no canto da Home. Só existe para quem usa o corvo nos
// avisos (/perfil, credencial Retr0) e fica guardada no navegador, como aquela opção.
export const CHAVE_MASCOTE = 'ledur:corvo-home';
const EVENTO = 'ledur:corvo-home';

function ler(): boolean {
  try { return usaCorvo() && window.localStorage.getItem(CHAVE_MASCOTE) === '1'; } catch { return false; }
}

export function definirMascote(ligado: boolean): void {
  try {
    if (ligado) window.localStorage.setItem(CHAVE_MASCOTE, '1');
    else window.localStorage.removeItem(CHAVE_MASCOTE);
  } catch { /* navegador sem localStorage: fica sem o corvo */ }
  window.dispatchEvent(new Event(EVENTO));
}

function assinar(avisar: () => void): () => void {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener('storage', avisar);
  return () => { window.removeEventListener(EVENTO, avisar); window.removeEventListener('storage', avisar); };
}

/** O corvo 3D está ligado neste navegador (e a pessoa usa o corvo nos avisos). */
export function useMascoteLigado(): boolean {
  return useSyncExternalStore(assinar, ler, () => false);
}
