import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { AJUDA_SUBCENTROS, AVISO_SUBCENTROS, filtrarSubcentros } from './centrosCustoExemplo';

// /erp/subcentros-custo: Consulta de Sub Centros de Custo (CL_SubCentrosCusto do Elevor), como a consulta do cadastro "subcentros_custo" do ERP
// do Samuel: Pesquisa e Situação (Todos, Ativos ou Inativos; abre em Ativos), Pesquisar e Novo embaixo, e a grade Cod e
// Descrição; Cod e Descrição abrem o cadastro. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SITUACOES = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: 'nao' as const, rotulo: 'Inativos' }];

export default function ErpSubcentrosCustoPage() {
  useTituloPagina('Consulta de Sub Centros de Custo');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<'' | 'sim' | 'nao'>('sim');
  const lista = useMemo(() => filtrarSubcentros(busca, situacao), [busca, situacao]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_SUBCENTROS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="subcentros-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="subcentros-pesquisa" className="campo curto" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
            <span className="fc-ajuda" title={AJUDA_SUBCENTROS}><HelpOutlineIcon /></span>
          </div>
          <div />
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle"><Opcoes nome="situacao-subcentro" valor={situacao} opcoes={SITUACOES} onChange={setSituacao} /></div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="num"><Link className="linha-link" to={`/erp/subcentros-custo/${c.id}`}>{c.id}</Link></td>
                <td><Link className="linha-link" to={`/erp/subcentros-custo/${c.id}`}>{c.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
