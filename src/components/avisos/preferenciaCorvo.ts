// O corvo (mascote antigo dos avisos) é opção de quem tem a credencial Retr0, marcada em /perfil e guardada no navegador,
// como o modo noturno. Sem a marca, os avisos usam os desenhos de obra (Ilustracao.tsx).
export const CHAVE_CORVO = 'ledur:corvo';

export function usaCorvo(): boolean {
  try { return window.localStorage.getItem(CHAVE_CORVO) === '1'; } catch { return false; }
}

export function definirCorvo(ligado: boolean): void {
  try {
    if (ligado) window.localStorage.setItem(CHAVE_CORVO, '1');
    else window.localStorage.removeItem(CHAVE_CORVO);
  } catch { /* navegador sem localStorage: fica sem o corvo */ }
}
