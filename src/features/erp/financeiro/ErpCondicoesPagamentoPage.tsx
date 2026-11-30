import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { AVISO_CONDICOES, FILTRO_CONDICOES, filtrarCondicoes, type FiltroCondicoes } from './condicoesPagamentoExemplo';

// /erp/condicoes-pagamento: Consulta Condições de Pagamento (CL_Condicoes do Elevor), como a consulta do cadastro
// "condicoes_pagamento" do ERP do Samuel: Empresa, Pesquisa e Situação (Inativos, Ativos ou Ambos; abre em Ativos), com
// Pesquisar e Novo embaixo, e a grade Cod, Parcelas, Descrição e Intervalo; Cod e Descrição abrem o cadastro.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SITUACOES = [{ valor: 'nao' as const, rotulo: 'Inativos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: '' as const, rotulo: 'Ambos' }];

export default function ErpCondicoesPagamentoPage() {
  useTituloPagina('Consulta Condições de Pagamento');
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroCondicoes>(FILTRO_CONDICOES);
  const [aplicado, setAplicado] = useState<FiltroCondicoes>(FILTRO_CONDICOES);
  const lista = useMemo(() => filtrarCondicoes(aplicado), [aplicado]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONDICOES}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          <span className="cc-rotulo">Empresa:</span>
          <div className="cc-controle">
            <select className="campo" style={{ width: 448, maxWidth: '100%' }} aria-label="Empresa" value={f.empresa} onChange={(e) => setF((x) => ({ ...x, empresa: e.target.value }))}>
              <option value="" />{EMPRESAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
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
            <button className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th className="num">Parcelas</th><th>Descrição</th><th className="num">Intervalo</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="num"><Link className="linha-link" to={`/erp/condicoes-pagamento/${c.id}`}>{c.id}</Link></td>
                <td className="num">{c.parcelas}</td>
                <td><Link className="linha-link" to={`/erp/condicoes-pagamento/${c.id}`}>{c.descricao}</Link></td>
                <td className="num">{c.intervalo}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={4} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
