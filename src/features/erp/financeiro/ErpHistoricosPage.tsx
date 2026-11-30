import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { AJUDA_HISTORICOS, AVISO_HISTORICOS, filtrarHistoricos } from './historicosExemplo';

// /erp/historicos: Consulta de Históricos (CL_Historicos do Elevor), como a consulta do cadastro "historicos" do ERP do Samuel:
// Cod e Descrição na mesma linha, Pesquisar e Novo embaixo, e a grade Cod e Descrição; Cod e Descrição abrem o cadastro.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpHistoricosPage() {
  useTituloPagina('Consulta de Históricos');
  const navigate = useNavigate();
  const [f, setF] = useState({ codigo: '', descricao: '' });
  const [aplicado, setAplicado] = useState(f);
  const lista = useMemo(() => filtrarHistoricos(aplicado.codigo, aplicado.descricao), [aplicado]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_HISTORICOS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          <label className="cc-rotulo" htmlFor="historicos-cod">Cod:</label>
          <div className="cc-controle">
            <input id="historicos-cod" className="campo" style={{ width: 80, flex: 'none' }} inputMode="numeric" value={f.codigo} onChange={(e) => setF((x) => ({ ...x, codigo: e.target.value }))} autoFocus />
            <label className="cc-rotulo" htmlFor="historicos-descricao">Descrição:</label>
            <input id="historicos-descricao" className="campo" style={{ width: 178, flex: 'none' }} value={f.descricao} onChange={(e) => setF((x) => ({ ...x, descricao: e.target.value }))} />
            <span className="fc-ajuda" title={AJUDA_HISTORICOS}><HelpOutlineIcon /></span>
          </div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/historicos/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((h) => (
              <tr key={h.id}>
                <td className="num"><Link className="linha-link" to={`/erp/historicos/${h.id}`}>{h.id}</Link></td>
                <td><Link className="linha-link" to={`/erp/historicos/${h.id}`}>{h.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
