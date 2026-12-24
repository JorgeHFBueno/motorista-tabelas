import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { excluirItemCatalogo, mensagemDoErro } from './catalogosErp';

/**
 * O Excluir das fichas dos catálogos (2026-12-24): confirma, exclui pela Function erpCatalogoGravar e volta à consulta. A Function
 * recusa o que está em uso e diz onde. `chave` vazia: registro novo, ainda sem nada a excluir. The Manuscript, erp-catalogos.md.
 */
export default function BotaoExcluir({ catalogo, chave, nome, consulta, ocupado, onErro }: {
  catalogo: string; chave: string | undefined; nome: string; consulta: string; ocupado?: boolean; onErro: (mensagem: string) => void;
}) {
  const navigate = useNavigate();
  const [excluindo, setExcluindo] = useState(false);
  const excluir = async () => {
    if (!chave || !window.confirm(`Excluir ${nome}? Não dá para desfazer.`)) return;
    onErro('');
    setExcluindo(true);
    try {
      await excluirItemCatalogo(catalogo, chave);
      navigate(consulta);
    } catch (e) {
      onErro(mensagemDoErro(e));
      setExcluindo(false);
    }
  };
  return <button data-grava className="btn" type="button" disabled={!chave || ocupado || excluindo} onClick={() => void excluir()}>{excluindo ? 'Excluindo…' : 'Excluir'}</button>;
}
