import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { AVISO_MEIOS, filtrarMeios } from './meiosPagamentoExemplo';

// /erp/meios-pagamento: Consulta de Meios de Pagamento (CL_MeiosPagamento do Elevor), como a consulta do cadastro
// "meios_pagamento" do ERP do Samuel: Descrição, Pesquisar e Novo, e a grade Descrição e Abreviatura, na ordem da descrição;
// a Descrição abre o cadastro. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpMeiosPagamentoPage() {
  useTituloPagina('Consulta de Meios de Pagamento');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => filtrarMeios(busca), [busca]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_MEIOS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="meios-pesquisa">Descrição:</label>
          <div className="cc-controle"><input id="meios-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/meios-pagamento/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
        </form>
        <table className="grade compacta">
          <thead><tr><th>Descrição</th><th>Abreviatura</th></tr></thead>
          <tbody>
            {lista.map((m) => (
              <tr key={m.id}>
                <td><Link className="linha-link" to={`/erp/meios-pagamento/${m.id}`}>{m.descricao}</Link></td>
                <td>{m.abreviatura}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
