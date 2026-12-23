import { useAuth } from '../../contexts/AuthContext';
import { acessoDaTela, type AcessoTela } from './acessoErp';

/** O acesso da pessoa a outra tela do ERP: serve para mostrar (ou não) o que uma ficha traz de outro módulo. */
export function useAcessoErp(caminho: string): AcessoTela {
  const { authorizationProfile } = useAuth();
  return acessoDaTela(authorizationProfile, caminho);
}
