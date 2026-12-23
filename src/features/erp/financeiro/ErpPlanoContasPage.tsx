import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { AVISO_DADOS_REAIS, filtrarContas } from './planoContasReal';

// /erp/plano-contas: Consulta de Plano de Contas (CL_ContabilidadePlanoContas do Elevor), como a consulta do cadastro
// "plano_contas" do ERP do Samuel: Pesquisa (classificação ou descrição), Novo e a grade Cod, Conta, Descrição, Destino e Tipo, na
// ordem da classificação; Cod e Conta abrem o Cadastro de Plano de Contas. Dados reais desde 2026-12-08: erp-catalogos/plano-contas
// (planoContasReal.ts); saíram as colunas Ref e Ref. ECD, vazias em todas as contas do Elevor.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpPlanoContasPage() {
  useTituloPagina('Consulta de Plano de Contas');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo('plano-contas');
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const lista = useMemo(() => filtrarContas(itens, busca), [itens, busca]);
  const porCodigo = useMemo(() => new Map(itens.map((c) => [c.codigo, c])), [itens]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_DADOS_REAIS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); setPagina(0); }}>
          <label className="cc-rotulo" htmlFor="plano-pesquisa">Pesquisa:</label>
          <div className="cc-controle"><input id="plano-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/plano-contas/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
        </form>
        <table className="grade compacta plano-contas">
          <thead><tr><th className="num">Cod</th><th>Conta</th><th>Descrição</th><th>Destino</th><th>Tipo</th></tr></thead>
          <tbody>
            {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((c) => (
              <tr key={c.codigo} className={c.analitica === '1' ? '' : 'sintetica'}>
                <td className="num"><Link className="linha-link" to={`/erp/plano-contas/${c.codigo}`}>{c.codigo}</Link></td>
                <td><Link className="linha-link" to={`/erp/plano-contas/${c.codigo}`}>{c.conta}</Link></td>
                <td>{c.descricao}</td><td>{porCodigo.get(c.destino)?.conta ?? c.destino}</td>
                <td>{c.analitica === '1' ? 'Analítica' : 'Sintética'}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={5} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
        <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
      </div>
    </div>
  );
}
