// Sessão guardada no aparelho (2026-11-30): abrir o app Motorista sem internet. Ao abrir, o Firebase Auth revalida o
// usuário salvo pela rede antes de avisar quem está logado; com sinal mas sem internet (a rede não responde), espera até
// 30 s, e o Firestore espera o Auth (e mais ~10 s para desistir do servidor): a tela ficava em "Validando acesso…" por
// ~40 s. Nas telas /motorista, se o login não responder em ESPERA_SESSAO_LOCAL_MS, a WEB usa a última sessão que deu
// certo neste aparelho (uid, nome, e-mail e o perfil de funcionarios); quando o Auth responde, ele assume. Só dados do
// próprio aparelho: o servidor continua conferindo tudo (Rules) quando a internet volta. The Manuscript,
// 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md ("Sem internet").
import type { User } from 'firebase/auth';
import type { AuthorizationProfile } from './authorizationProfile';

export const ESPERA_SESSAO_LOCAL_MS = 3000;
const CHAVE = 'ledur-sessao-local';

export type SessaoLocal = { uid: string; email: string | null; nome: string | null; profile: AuthorizationProfile };

const ehSessao = (v: unknown): v is SessaoLocal => {
  const s = v as Partial<SessaoLocal> | null;
  return Boolean(s && typeof s.uid === 'string' && s.uid !== '' && s.profile && typeof s.profile === 'object'
    && s.profile.exists === true && s.profile.ativo === true);
};

/** Guarda a sessão que acabou de dar certo (perfil lido do servidor ou do cache do Firestore). */
export function guardarSessao(sessao: SessaoLocal): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(sessao)); } catch { /* sem armazenamento: só não guarda */ }
}

export function lerSessao(): SessaoLocal | null {
  try {
    const valor: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? 'null');
    return ehSessao(valor) ? valor : null;
  } catch {
    return null;
  }
}

/** Ao sair, ou quando o Auth diz que não há mais login válido, ou o funcionário deixou de valer. */
export function apagarSessao(): void {
  try { localStorage.removeItem(CHAVE); } catch { /* nada a apagar */ }
}

/**
 * Usa a sessão guardada? Só nas telas do app Motorista, enquanto o Auth (ou o perfil) não respondeu, com uma sessão
 * válida guardada e, se o Auth já disse quem está logado, da mesma pessoa.
 */
export function usarSessaoGuardada(dados: { caminho: string; sessao: SessaoLocal | null; uidDoAuth: string | null }): boolean {
  const { caminho, sessao, uidDoAuth } = dados;
  const motorista = caminho === '/motorista' || caminho.startsWith('/motorista/');
  return motorista && sessao !== null && (uidDoAuth === null || uidDoAuth === sessao.uid);
}

/** As telas leem só uid, e-mail e nome do usuário; enquanto o Auth não responde, é isso que a sessão guardada dá. */
export const usuarioDaSessao = (s: SessaoLocal): User => ({ uid: s.uid, email: s.email, displayName: s.nome }) as unknown as User;

// Quem está na sessão guardada em uso, para as filas de envio mostrarem o que está aguardando (o envio em si só passa
// quando o Auth e a internet respondem).
let uidEmUso: string | null = null;
export const marcarSessaoEmUso = (uid: string | null) => { uidEmUso = uid; };
export const uidDaSessaoEmUso = () => uidEmUso;
