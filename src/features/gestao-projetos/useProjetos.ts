import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea, veArea } from '../../services/credenciais';
import { listFuncionariosAtivos } from '../../services/funcionarios-selecao.service';
import type { PessoaV2 } from '../../utils/cadastrosV2';
import type { EtiquetaStatus } from '../cronograma-logistica/domain/status';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { ouvirEtiquetas, ouvirProjetos } from './projetosDados';
import type { Projeto } from './projetosDominio';

/**
 * Projetos e etiquetas de gestao-projetos em tempo real, para /gestao/projetos (todas as abas), e se a pessoa edita a
 * área. As pessoas ativas de funcionarios (para escolher o responsável) só vêm para quem edita. Sem a área gestao, a pessoa
 * é participante (2026-12-03): lê só os projetos em que é responsável de alguma etapa (participantes contém o seu uid).
 */
export function useProjetos() {
  const { authorizationProfile, currentUser } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'gestao');
  const participante = veArea(authorizationProfile, 'gestao') ? null : currentUser?.uid ?? null;
  const autor = usePessoaAtual();
  const [projetos, setProjetos] = useState<Projeto[] | null>(null);
  const [etiquetas, setEtiquetas] = useState<EtiquetaStatus[]>([]);
  const [pessoas, setPessoas] = useState<PessoaV2[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const falhou = (qual: string) => (err: unknown) => {
      console.error(`Erro ao carregar ${qual} dos Projetos`, err);
      setErro(`Não foi possível carregar ${qual}.`);
    };
    const pararProjetos = ouvirProjetos(setProjetos, falhou('os projetos'), participante ?? undefined);
    const pararEtiquetas = ouvirEtiquetas(setEtiquetas, falhou('as etiquetas de status'));
    return () => { pararProjetos(); pararEtiquetas(); };
  }, [participante]);

  useEffect(() => {
    if (!podeEditar) return;
    listFuncionariosAtivos().then(setPessoas).catch((err: unknown) => {
      console.error('Erro ao carregar as pessoas dos Projetos', err);
      setErro('Não foi possível carregar as pessoas.');
    });
  }, [podeEditar]);

  return { projetos, etiquetas, pessoas, autor, podeEditar, participante: participante !== null, erro, setErro };
}
