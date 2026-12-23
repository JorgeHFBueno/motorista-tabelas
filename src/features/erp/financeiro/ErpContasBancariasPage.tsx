import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { AJUDA_CONTAS_BANCARIAS, FILTRO_TIPOS_CONTA } from './contasBancariasExemplo';
import { AVISO_CONTAS_REAL, CATALOGO_CONTAS, comDigito, empresasDasContas, filtrarContasReal, type FiltroContas } from './contasBancariasReal';

// /erp/contas-bancarias: Consulta de Bancos/Caixa (CL_Bancos do Elevor; Cadastros > Financeiro > Bancos/Caixa), como a consulta do
// cadastro "bancos" do ERP do Samuel, com os dados reais do catálogo erp-catalogos/contas-bancarias (contasBancariasReal.ts):
// Pesquisa (descrição ou conta), Empresa (o código: a padrão ou uma das empresas da conta) e Tipo (Caixa, Banco, Outros ou Todos),
// Pesquisar e Novo, e a grade com o banco, Código, Descrição, Empresa (a padrão), Agência e Conta; o banco, o Código e a Descrição
// abrem o cadastro. O Saldo saiu da grade: não é do cadastro, vem dos movimentos (módulo Financeiro). Os movimentos ficam em
// /erp/bancos (Financeiro > Bancos/Caixa). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpContasBancariasPage() {
  useTituloPagina('Consulta de Bancos/Caixa');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_CONTAS);
  const [f, setF] = useState<FiltroContas>({ texto: '', empresa: '', tipo: '' });
  const [aplicado, setAplicado] = useState(f);
  const lista = useMemo(() => filtrarContasReal(itens, aplicado), [itens, aplicado]);
  const empresas = useMemo(() => empresasDasContas(itens), [itens]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONTAS_REAL}</div>
      <div className="consulta-cad largo">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          <label className="cc-rotulo" htmlFor="contas-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="contas-pesquisa" className="campo cheio" value={f.texto} onChange={(e) => setF((x) => ({ ...x, texto: e.target.value }))} autoFocus />
            <span className="fc-ajuda" title={AJUDA_CONTAS_BANCARIAS}><HelpOutlineIcon /></span>
          </div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Empresa:</span>
          <div className="cc-controle">
            <select className="campo" style={{ width: 120, maxWidth: '100%' }} aria-label="Empresa" title="O código da empresa no Elevor" value={f.empresa} onChange={(e) => setF((x) => ({ ...x, empresa: e.target.value }))}>
              <option value="" />{empresas.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <div />
          <span className="cc-rotulo">Tipo:</span>
          {/* Tipo aplica na hora, como os rádios das outras consultas do ERP. */}
          <div className="cc-controle">
            <Opcoes nome="tipo-conta" valor={f.tipo} opcoes={FILTRO_TIPOS_CONTA} onChange={(v) => { setF((x) => ({ ...x, tipo: v })); setAplicado((x) => ({ ...x, tipo: v })); }} />
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="icone-linha" /><th className="num">Código</th><th>Descrição</th><th className="num">Empresa</th><th>Agência</th><th>Conta</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.codigo}>
                <td className="icone-linha"><Link to={`/erp/contas-bancarias/${c.codigo}`} title="Abrir"><AccountBalanceOutlinedIcon /></Link></td>
                <td className="num"><Link className="linha-link" to={`/erp/contas-bancarias/${c.codigo}`}>{c.codigo}</Link></td>
                <td><Link className="linha-link" to={`/erp/contas-bancarias/${c.codigo}`}>{c.descricao}</Link></td>
                <td className="num">{c.empresa}</td><td>{comDigito(c.agencia, c.agenciaDigito)}</td><td>{comDigito(c.conta, c.contaDigito)}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={6} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
