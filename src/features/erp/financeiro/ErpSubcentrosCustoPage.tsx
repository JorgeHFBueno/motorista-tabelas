import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { AVISO_REAL, filtrarCentrosReais, type SituacaoConsulta } from './cadastrosFinanceiroReal';
import { AJUDA_SUBCENTROS } from './centrosCustoExemplo';

// /erp/subcentros-custo: Consulta de Sub Centros de Custo (CL_SubCentrosCusto do Elevor), como a consulta do cadastro "subcentros_custo" do ERP
// do Samuel: Pesquisa e Situação (Todos, Ativos ou Inativos; abre em Ativos), Pesquisar e Novo embaixo, e a grade Cod e
// Descrição; Cod e Descrição abrem o cadastro. Dados reais (2026-12-08): lê erp-catalogos/subcentros-custo e, para o filtro Centro
// (os subcentros ligados ao centro; as obras são os do centro 4), erp-catalogos/centros-custo. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SITUACOES = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: 'nao' as const, rotulo: 'Inativos' }];

export default function ErpSubcentrosCustoPage() {
  useTituloPagina('Consulta de Sub Centros de Custo');
  const navigate = useNavigate();
  const subcentros = useItensCatalogo('subcentros-custo');
  const centros = useItensCatalogo('centros-custo');
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<SituacaoConsulta>('sim');
  const [centro, setCentro] = useState('');
  const lista = useMemo(() => filtrarCentrosReais(subcentros.itens, busca, situacao, centro ? centros.itens.find((c) => c.codigo === centro) ?? null : null),
    [subcentros.itens, centros.itens, busca, situacao, centro]);
  const erro = subcentros.erro || centros.erro;

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="subcentros-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="subcentros-pesquisa" className="campo curto" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
            <span className="fc-ajuda" title={AJUDA_SUBCENTROS}><HelpOutlineIcon /></span>
          </div>
          <div />
          <label className="cc-rotulo" htmlFor="subcentros-centro">Centro:</label>
          <div className="cc-controle">
            <select id="subcentros-centro" className="campo curto" value={centro} onChange={(e) => setCentro(e.target.value)}>
              <option value="" />
              {centros.itens.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} - {c.descricao}</option>)}
            </select>
          </div>
          <div />
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle"><Opcoes nome="situacao-subcentro" valor={situacao} opcoes={SITUACOES} onChange={setSituacao} /></div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.codigo}>
                <td className="num"><Link className="linha-link" to={`/erp/subcentros-custo/${c.codigo}`}>{c.codigo}</Link></td>
                <td><Link className="linha-link" to={`/erp/subcentros-custo/${c.codigo}`}>{c.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && (
              <tr><td colSpan={2} className="vazio">{erro || (subcentros.carregando || centros.carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
