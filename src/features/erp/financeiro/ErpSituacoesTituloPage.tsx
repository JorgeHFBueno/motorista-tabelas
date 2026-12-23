import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { AVISO_REAL, filtrarSituacoesReais } from './cadastrosFinanceiroReal';

// /erp/situacoes-titulo: Situação de Títulos (FN_SituacaoTitulos do Elevor), como a consulta do cadastro "situacoes_titulo" do
// ERP do Samuel: Descrição, Pesquisar e Novo embaixo, e a grade Cod, Descrição e Abreviatura; Cod e Descrição abrem o cadastro.
// Dados reais (2026-12-08): lê erp-catalogos/situacoes-titulo (cadastrosFinanceiroReal.ts). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpSituacoesTituloPage() {
  useTituloPagina('Situação de Títulos');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo('situacoes-titulo');
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => filtrarSituacoesReais(itens, busca), [itens, busca]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="situacoes-pesquisa">Descrição:</label>
          <div className="cc-controle"><input id="situacoes-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th><th>Abreviatura</th></tr></thead>
          <tbody>
            {lista.map((s) => (
              <tr key={s.codigo}>
                <td className="num"><Link className="linha-link" to={`/erp/situacoes-titulo/${s.codigo}`}>{s.codigo}</Link></td>
                <td><Link className="linha-link" to={`/erp/situacoes-titulo/${s.codigo}`}>{s.descricao}</Link></td>
                <td>{s.abreviatura}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={3} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
