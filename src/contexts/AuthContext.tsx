import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { app } from '../firebase';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { getAuthorizationProfile, registrarUltimoAcesso, type AuthorizationProfile } from '../services/authorizationProfile';
import {
  pendingAuthorization,
  resolveAuthorizationSession,
  type AuthorizationSessionState,
} from '../services/authorizationSession';
import {
  apagarSessao, ESPERA_SESSAO_LOCAL_MS, guardarSessao, lerSessao, marcarSessaoEmUso, usarSessaoGuardada, usuarioDaSessao,
  type SessaoLocal,
} from '../services/sessaoLocal';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  authorizationLoading: boolean;
  authorizationProfile: AuthorizationProfile | null;
  authorizationError: Error | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  // Lê de novo funcionarios/{uid} (ex.: depois de trocar o nome em Meu perfil).
  refreshAuthorizationProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  loading: true,
  authorizationLoading: true,
  authorizationProfile: null,
  authorizationError: null,
  signIn: async () => {},
  signOut: async () => {},
  refreshAuthorizationProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authorizationState, setAuthorizationState] = useState<AuthorizationSessionState>(
    pendingAuthorization(null),
  );
  // Sessão guardada no aparelho em uso enquanto o Auth (ou o perfil) não responde, só em /motorista
  // (src/services/sessaoLocal.ts).
  const [sessaoLocal, setSessaoLocal] = useState<SessaoLocal | null>(null);
  const auth = getAuth(app);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      marcarSessaoEmUso(null);
      if (!user) {
        // Sem login válido: a sessão guardada não vale mais.
        apagarSessao();
        setSessaoLocal(null);
      }
      setCurrentUser(user);
      setLoading(false);
    });
    return unsub;
  }, [auth]);

  useEffect(() => {
    const uid = currentUser?.uid ?? null;
    if (loading) {
      setAuthorizationState(pendingAuthorization(uid));
      return;
    }
    if (uid === null) {
      setAuthorizationState({ uid: null, loading: false, profile: null, error: null });
      return;
    }

    let cancelled = false;
    setAuthorizationState(pendingAuthorization(uid));
    void getAuthorizationProfile(uid)
      .then((profile) => {
        if (!cancelled) setAuthorizationState({ uid, loading: false, profile, error: null });
        if (profile.exists && profile.ativo) {
          guardarSessao({ uid, email: currentUser?.email ?? null, nome: profile.nome ?? currentUser?.displayName ?? null, profile });
        } else {
          apagarSessao();
        }
        if (!cancelled) setSessaoLocal(null);
        if (profile.exists && profile.ativo) {
          registrarUltimoAcesso(uid).catch((error: unknown) => console.warn('[auth] último acesso não gravado', error));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAuthorizationState({
            uid,
            loading: false,
            profile: null,
            error: error instanceof Error ? error : new Error('authorization_profile_read_failed'),
          });
        }
      });

    return () => {
      cancelled = true;
    };
    // currentUser só muda junto com o uid; o e-mail e o nome dele vão para a sessão guardada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, loading]);

  const refreshAuthorizationProfile = useCallback(async () => {
    const uid = currentUser?.uid;
    if (!uid) return;
    const profile = await getAuthorizationProfile(uid);
    setAuthorizationState((state) => (state.uid === uid ? { uid, loading: false, profile, error: null } : state));
  }, [currentUser?.uid]);

  const resolvedAuthorization = resolveAuthorizationSession(
    currentUser?.uid ?? null,
    loading,
    authorizationState,
  );

  // Sem resposta do Auth ou do perfil em ESPERA_SESSAO_LOCAL_MS nas telas /motorista: usa a sessão guardada.
  const aguardando = loading || resolvedAuthorization.loading;
  const uidDoAuth = loading ? null : currentUser?.uid ?? null;
  useEffect(() => {
    if (!aguardando || sessaoLocal) return undefined;
    const id = window.setTimeout(() => {
      const sessao = lerSessao();
      if (!sessao || !usarSessaoGuardada({ caminho: window.location.pathname, sessao, uidDoAuth })) return;
      // Antes de renderizar: as filas de envio das telas já contam o que é desta pessoa.
      if (uidDoAuth === null) marcarSessaoEmUso(sessao.uid);
      setSessaoLocal(sessao);
    }, ESPERA_SESSAO_LOCAL_MS);
    return () => window.clearTimeout(id);
  }, [aguardando, sessaoLocal, uidDoAuth]);

  const comSessao = sessaoLocal !== null && (loading || currentUser?.uid === sessaoLocal.uid);
  const usuarioGuardado = useMemo(() => (sessaoLocal ? usuarioDaSessao(sessaoLocal) : null), [sessaoLocal]);
  const usuario = loading ? (comSessao ? usuarioGuardado : null) : currentUser;
  // Com a sessão guardada em uso, vale o perfil guardado até chegar o desta pessoa (sem erro).
  const autorizacao = useMemo(() => {
    if (!comSessao || !sessaoLocal) return resolvedAuthorization;
    const perfilChegou = !loading && resolvedAuthorization.uid === sessaoLocal.uid && !resolvedAuthorization.loading
      && !resolvedAuthorization.error && resolvedAuthorization.profile !== null;
    return perfilChegou ? resolvedAuthorization : { uid: sessaoLocal.uid, loading: false, profile: sessaoLocal.profile, error: null };
  }, [comSessao, sessaoLocal, loading, resolvedAuthorization]);

  const value = useMemo<AuthContextType>(() => ({
    currentUser: usuario,
    loading: loading && !comSessao,
    authorizationLoading: autorizacao.loading,
    authorizationProfile: autorizacao.profile,
    authorizationError: autorizacao.error,
    signIn: async (email, password) => {
      await signInWithEmailAndPassword(auth, email, password);
    },
    signOut: async () => {
      apagarSessao();
      marcarSessaoEmUso(null);
      setSessaoLocal(null);
      setAuthorizationState({ uid: null, loading: false, profile: null, error: null });
      await firebaseSignOut(auth);
    },
    refreshAuthorizationProfile,
  }), [auth, usuario, loading, comSessao, autorizacao, refreshAuthorizationProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
