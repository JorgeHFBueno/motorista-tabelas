import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { Opcoes } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { useCheques } from './chequesErp';
import { FILTRO_CHEQUES, filtrarCheques, nomeStatus, STATUS_CHEQUES, type FiltroCheques } from './chequesRegras';
import { AVISO_TITULOS_REAL } from './titulosRegras';

// /erp/cheques: Consulta de Cheques com dados reais (Módulo 2 — Financeiro, parte 5, 2026-12-11), como a do ERP do Samuel: Pesquisa
// (número, titular, banco ou cliente), Tipo, Status e Vencimento, e a grade Cod, Tipo, Número, Banco, Titular, Valor, Vencimento e
// Status. Lê erp-cheques (os 262 do Elevor cabem numa leitura) e filtra aqui. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

export default function ErpChequesPage() {
  useTituloPagina('Consulta de Cheques');
  const navigate = useNavigate();
  const { cheques, carregando, erro } = useCheques();
  const [f, setF] = useState<FiltroCheques>(FILTRO_CHEQUES);
  const [aplicado, setAplicado] = useState<FiltroCheques>(FILTRO_CHEQUES);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(25);
  const lista = filtrarCheques(cheques, aplicado);
  const escolher = (k: keyof FiltroCheques) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="consulta-cad largo">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); setPagina(0); }}>
          <label className="cc-rotulo" htmlFor="cheques-pesquisa">Pesquisa:</label>
          <div className="cc-controle"><input id="cheques-pesquisa" className="campo cheio" value={f.busca} onChange={(e) => escolher('busca')(e.target.value)} placeholder="número, titular, banco ou cliente" /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/cheques/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Tipo:</span>
          <div className="cc-controle">
            <Opcoes nome="tipo-cheque" valor={f.tipo} onChange={escolher('tipo')} opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: 'E', rotulo: 'Emitido' }, { valor: 'R', rotulo: 'Recebido' }]} />
          </div>
          <div />
          <span className="cc-rotulo">Status:</span>
          <div className="cc-controle">
            <select className="campo medio" aria-label="Status" value={f.status} onChange={(e) => escolher('status')(e.target.value)}>
              <option value="" />{STATUS_CHEQUES.map((s) => <option key={s.id} value={s.id}>{s.descricao}</option>)}
            </select>
          </div>
          <div />
          <span className="cc-rotulo">Vencimento:</span>
          <div className="cc-controle">
            <input type="date" className="campo" aria-label="Vencimento: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a{' '}
            <input type="date" className="campo" aria-label="Vencimento: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          </div>
          <div />
        </form>
        {erro && <div className="mensagem erro">{erro}</div>}
        <table className="grade">
          <thead><tr><th>Cod</th><th>Tipo</th><th>Número</th><th>Banco</th><th>Titular</th><th>Cliente/Forn.</th><th className="num">Valor</th><th>Vencimento</th><th>Status</th></tr></thead>
          <tbody>
            {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((x) => (
              <tr key={x.codigo}>
                <td><Link className="linha-link" to={`/erp/cheques/${x.codigo}`}>{x.codigo}</Link></td>
                <td>{x.tipo === 'E' ? 'Emitido' : 'Recebido'}</td>
                <td><Link className="linha-link" to={`/erp/cheques/${x.codigo}`}>{x.numero}</Link></td>
                <td>{x.banco}</td><td>{x.titular}</td><td>{x.nomePessoa}</td><td className="num">{moeda(x.valor)}</td><td>{data(x.vencimento)}</td>
                <td>{nomeStatus(x.status)}</td>
              </tr>
            ))}
            {carregando && <tr><td colSpan={9} className="vazio">Carregando…</td></tr>}
            {!carregando && !lista.length && <tr><td colSpan={9} className="vazio">Nenhum cheque encontrado.</td></tr>}
          </tbody>
          {lista.length > 0 && (
            <tfoot><tr className="linha-total"><td colSpan={6}>Total ({lista.length})</td><td className="num">{moeda(lista.reduce((s, x) => s + x.valor, 0))}</td><td colSpan={2} /></tr></tfoot>
          )}
        </table>
        <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
      </div>
    </div>
  );
}
