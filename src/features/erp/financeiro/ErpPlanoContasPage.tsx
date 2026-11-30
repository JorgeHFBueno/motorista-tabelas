import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { AVISO_PLANO, filtrarPlano } from './planoContasExemplo';

// /erp/plano-contas: Consulta de Plano de Contas (CL_ContabilidadePlanoContas do Elevor), como a consulta do cadastro
// "plano_contas" do ERP do Samuel: Pesquisa (classificação, descrição ou agrupamento), Novo e a grade Cod, Conta, Descrição,
// Destino, Ref, Ref. ECD e Tipo, na ordem da classificação; Cod e Conta abrem o Cadastro de Plano de Contas.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpPlanoContasPage() {
  useTituloPagina('Consulta de Plano de Contas');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const lista = useMemo(() => filtrarPlano(busca), [busca]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PLANO}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); setPagina(0); }}>
          <label className="cc-rotulo" htmlFor="plano-pesquisa">Pesquisa:</label>
          <div className="cc-controle"><input id="plano-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/plano-contas/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
        </form>
        <table className="grade compacta plano-contas">
          <thead><tr><th className="num">Cod</th><th>Conta</th><th>Descrição</th><th>Destino</th><th>Ref</th><th>Ref. ECD</th><th>Tipo</th></tr></thead>
          <tbody>
            {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((c) => (
              <tr key={c.id} className={c.analitica ? '' : 'sintetica'}>
                <td className="num"><Link className="linha-link" to={`/erp/plano-contas/${c.id}`}>{c.id}</Link></td>
                <td><Link className="linha-link" to={`/erp/plano-contas/${c.id}`}>{c.classificacao}</Link></td>
                <td>{c.descricao}</td><td>{c.destino}</td><td>{c.referencial}</td><td>{c.referencialEcd}</td>
                <td>{c.analitica ? 'Analítica' : 'Sintética'}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={7} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
        <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
      </div>
    </div>
  );
}
