import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { AVISO_SITUACOES, filtrarSituacoes } from './situacoesTituloExemplo';

// /erp/situacoes-titulo: Situação de Títulos (FN_SituacaoTitulos do Elevor), como a consulta do cadastro "situacoes_titulo" do
// ERP do Samuel: Descrição, Pesquisar e Novo embaixo, e a grade Cod, Descrição e Abreviatura; Cod e Descrição abrem o cadastro.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpSituacoesTituloPage() {
  useTituloPagina('Situação de Títulos');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => filtrarSituacoes(busca), [busca]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_SITUACOES}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="situacoes-pesquisa">Descrição:</label>
          <div className="cc-controle"><input id="situacoes-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th><th>Abreviatura</th></tr></thead>
          <tbody>
            {lista.map((s) => (
              <tr key={s.id}>
                <td className="num"><Link className="linha-link" to={`/erp/situacoes-titulo/${s.id}`}>{s.id}</Link></td>
                <td><Link className="linha-link" to={`/erp/situacoes-titulo/${s.id}`}>{s.descricao}</Link></td>
                <td>{s.abreviatura}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={3} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
