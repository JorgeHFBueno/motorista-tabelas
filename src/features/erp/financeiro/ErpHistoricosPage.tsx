import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { AJUDA_HISTORICOS_REAIS, filtrarHistoricosReais } from './historicosReal';
import { AVISO_DADOS_REAIS } from './planoContasReal';

// /erp/historicos: Consulta de Históricos (CL_Historicos do Elevor), como a consulta do cadastro "historicos" do ERP do Samuel:
// Cod e Descrição na mesma linha, Pesquisar e Novo embaixo, e a grade Cod e Descrição; Cod e Descrição abrem o cadastro. Dados reais
// desde 2026-12-08: erp-catalogos/historicos (historicosReal.ts).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpHistoricosPage() {
  useTituloPagina('Consulta de Históricos');
  const navigate = useNavigate();
  const [f, setF] = useState({ codigo: '', descricao: '' });
  const [aplicado, setAplicado] = useState(f);
  const { itens, carregando, erro } = useItensCatalogo('historicos');
  const lista = useMemo(() => filtrarHistoricosReais(itens, aplicado.codigo, aplicado.descricao), [itens, aplicado]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_DADOS_REAIS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          <label className="cc-rotulo" htmlFor="historicos-cod">Cod:</label>
          <div className="cc-controle">
            <input id="historicos-cod" className="campo" style={{ width: 80, flex: 'none' }} inputMode="numeric" value={f.codigo} onChange={(e) => setF((x) => ({ ...x, codigo: e.target.value }))} autoFocus />
            <label className="cc-rotulo" htmlFor="historicos-descricao">Descrição:</label>
            <input id="historicos-descricao" className="campo" style={{ width: 178, flex: 'none' }} value={f.descricao} onChange={(e) => setF((x) => ({ ...x, descricao: e.target.value }))} />
            <span className="fc-ajuda" title={AJUDA_HISTORICOS_REAIS}><HelpOutlineIcon /></span>
          </div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/historicos/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((h) => (
              <tr key={h.codigo}>
                <td className="num"><Link className="linha-link" to={`/erp/historicos/${h.codigo}`}>{h.codigo}</Link></td>
                <td><Link className="linha-link" to={`/erp/historicos/${h.codigo}`}>{h.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
