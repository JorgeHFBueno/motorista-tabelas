import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { AJUDA_CENTROS, AVISO_CENTROS, filtrarCentros } from './centrosCustoExemplo';

// /erp/centros-custo: Consulta de Centros de Custo (CL_CentrosCusto do Elevor), como a consulta do cadastro "centros_custo" do ERP
// do Samuel: Pesquisa e Situação (Todos, Ativos ou Inativos; abre em Ativos), Pesquisar e Novo embaixo, e a grade Cod e
// Descrição; Cod e Descrição abrem o cadastro. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SITUACOES = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: 'nao' as const, rotulo: 'Inativos' }];

export default function ErpCentrosCustoPage() {
  useTituloPagina('Consulta de Centros de Custo');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<'' | 'sim' | 'nao'>('sim');
  const lista = useMemo(() => filtrarCentros(busca, situacao), [busca, situacao]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CENTROS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="centros-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="centros-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
            <span className="fc-ajuda" title={AJUDA_CENTROS}><HelpOutlineIcon /></span>
          </div>
          <div />
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle"><Opcoes nome="situacao-centro" valor={situacao} opcoes={SITUACOES} onChange={setSituacao} /></div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/centros-custo/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="num"><Link className="linha-link" to={`/erp/centros-custo/${c.id}`}>{c.id}</Link></td>
                <td><Link className="linha-link" to={`/erp/centros-custo/${c.id}`}>{c.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
