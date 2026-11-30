import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { EMPRESAS, moeda } from '../estoques/estoquesExemplo';
import { AJUDA_CONTAS_BANCARIAS, AVISO_CONTAS_BANCARIAS, FILTRO_TIPOS_CONTA, filtrarContasBancarias, saldoContaBancaria } from './contasBancariasExemplo';
import { nomeEmpresa } from './titulosExemplo';

// /erp/contas-bancarias: Consulta de Bancos/Caixa (CL_Bancos do Elevor; Cadastros > Financeiro > Bancos/Caixa), como a consulta do
// cadastro "bancos" do ERP do Samuel: Pesquisa (descrição ou conta), Empresa e Tipo (Caixa, Banco, Outros ou Todos), Pesquisar e
// Novo, e a grade com o banco, Código, Descrição, Empresa, Agência, Conta e Saldo (a soma dos movimentos da conta); o banco, o
// Código e a Descrição abrem o cadastro. É o cadastro das contas; os movimentos ficam em /erp/bancos (Financeiro > Bancos/Caixa).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpContasBancariasPage() {
  useTituloPagina('Consulta de Bancos/Caixa');
  const navigate = useNavigate();
  const [f, setF] = useState({ texto: '', empresa: '', tipo: '' });
  const [aplicado, setAplicado] = useState(f);
  const lista = useMemo(() => filtrarContasBancarias(aplicado), [aplicado]);
  const agencia = (a: string, d: string) => (a ? `${a}${d ? `-${d}` : ''}` : '');

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONTAS_BANCARIAS}</div>
      <div className="consulta-cad largo">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          <label className="cc-rotulo" htmlFor="contas-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="contas-pesquisa" className="campo cheio" value={f.texto} onChange={(e) => setF((x) => ({ ...x, texto: e.target.value }))} autoFocus />
            <span className="fc-ajuda" title={AJUDA_CONTAS_BANCARIAS}><HelpOutlineIcon /></span>
          </div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Empresa:</span>
          <div className="cc-controle">
            <select className="campo cheio" aria-label="Empresa" value={f.empresa} onChange={(e) => setF((x) => ({ ...x, empresa: e.target.value }))}>
              <option value="" />{EMPRESAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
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
          <thead><tr><th className="icone-linha" /><th className="num">Código</th><th>Descrição</th><th>Empresa</th><th>Agência</th><th>Conta</th><th className="num">Saldo</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="icone-linha"><Link to={`/erp/contas-bancarias/${c.id}`} title="Abrir"><AccountBalanceOutlinedIcon /></Link></td>
                <td className="num"><Link className="linha-link" to={`/erp/contas-bancarias/${c.id}`}>{c.id}</Link></td>
                <td><Link className="linha-link" to={`/erp/contas-bancarias/${c.id}`}>{c.descricao}</Link></td>
                <td>{c.empresa ? nomeEmpresa(c.empresa) : ''}</td><td>{agencia(c.agencia, c.agenciaDigito)}</td><td>{agencia(c.conta, c.contaDigito)}</td>
                <td className="num">{moeda(saldoContaBancaria(c.descricao))}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={7} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
