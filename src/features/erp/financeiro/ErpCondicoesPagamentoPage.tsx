import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import {
  AVISO_PAGAMENTOS_REAL, CATALOGO_CONDICOES, empresasDasCondicoes, FILTRO_CONDICOES_REAL, filtrarCondicoesReal, type FiltroCondicoesReal,
} from './pagamentosReal';

// /erp/condicoes-pagamento: Consulta Condições de Pagamento (CL_Condicoes do Elevor), com os dados reais do catálogo
// erp-catalogos/condicoes-pagamento (pagamentosReal.ts): Empresa (o código; a condição Geral vale para todas), Pesquisa e
// Situação (Inativos, Ativos ou Ambos; abre em Ativos), com Pesquisar e Novo embaixo, e a grade Cod, Parcelas, Descrição e
// Intervalo; Cod e Descrição abrem o cadastro. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SITUACOES = [{ valor: 'nao' as const, rotulo: 'Inativos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: '' as const, rotulo: 'Ambos' }];

export default function ErpCondicoesPagamentoPage() {
  useTituloPagina('Consulta Condições de Pagamento');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_CONDICOES);
  const [f, setF] = useState<FiltroCondicoesReal>(FILTRO_CONDICOES_REAL);
  const [aplicado, setAplicado] = useState<FiltroCondicoesReal>(FILTRO_CONDICOES_REAL);
  const lista = useMemo(() => filtrarCondicoesReal(itens, aplicado), [itens, aplicado]);
  const empresas = useMemo(() => empresasDasCondicoes(itens), [itens]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PAGAMENTOS_REAL}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          <span className="cc-rotulo">Empresa:</span>
          <div className="cc-controle">
            <select className="campo" style={{ width: 120, maxWidth: '100%' }} aria-label="Empresa" title="O código da empresa no Elevor" value={f.empresa} onChange={(e) => setF((x) => ({ ...x, empresa: e.target.value }))}>
              <option value="" />{empresas.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <div />
          <label className="cc-rotulo" htmlFor="condicoes-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="condicoes-pesquisa" className="campo" style={{ width: 450, maxWidth: '100%' }} value={f.texto} onChange={(e) => setF((x) => ({ ...x, texto: e.target.value }))} autoFocus />
          </div>
          <div />
          <span className="cc-rotulo">Situação:</span>
          {/* Situação aplica na hora, como os rádios das outras consultas do ERP. */}
          <div className="cc-controle"><Opcoes nome="situacao-condicao" valor={f.situacao} opcoes={SITUACOES} onChange={(v) => { setF((x) => ({ ...x, situacao: v })); setAplicado((x) => ({ ...x, situacao: v })); }} /></div>
          <div />
          <div />
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th className="num">Parcelas</th><th>Descrição</th><th className="num">Intervalo</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.codigo}>
                <td className="num"><Link className="linha-link" to={`/erp/condicoes-pagamento/${c.codigo}`}>{c.codigo}</Link></td>
                <td className="num">{c.parcelas}</td>
                <td><Link className="linha-link" to={`/erp/condicoes-pagamento/${c.codigo}`}>{c.descricao}</Link></td>
                <td className="num">{c.intervalo}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={4} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
