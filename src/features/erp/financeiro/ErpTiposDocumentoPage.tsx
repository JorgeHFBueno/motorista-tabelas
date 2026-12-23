import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { AVISO_REAL, filtrarTiposReais } from './cadastrosFinanceiroReal';

// /erp/tipos-documento: Tipos de Documentos (FN_LancamentosTipoDocumentosConsulta do Elevor), como a consulta do cadastro
// "tipos_documento" do ERP do Samuel: Pesquisa (descrição ou abreviatura), Pesquisar e Novo, Tipo (Pagar ou Receber; abre em
// Receber, como no ERP dele) e a grade Código, Abreviatura e Descrição; Código e Descrição abrem o cadastro. Dados reais
// (2026-12-08): lê erp-catalogos/tipos-documento (cadastrosFinanceiroReal.ts). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const TIPOS = [{ valor: 'P' as const, rotulo: 'Pagar' }, { valor: 'R' as const, rotulo: 'Receber' }];

export default function ErpTiposDocumentoPage() {
  useTituloPagina('Tipos de Documentos');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo('tipos-documento');
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<'P' | 'R'>('R');
  const lista = useMemo(() => filtrarTiposReais(itens, tipo, busca), [itens, tipo, busca]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="tipos-doc-pesquisa">Pesquisa:</label>
          <div className="cc-controle"><input id="tipos-doc-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/tipos-documento/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Tipo:</span>
          <div className="cc-controle"><Opcoes nome="tipo-documento" valor={tipo} opcoes={TIPOS} onChange={setTipo} /></div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Código</th><th>Abreviatura</th><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((d) => (
              <tr key={d.codigo}>
                <td className="num"><Link className="linha-link" to={`/erp/tipos-documento/${d.codigo}`}>{d.codigo}</Link></td>
                <td>{d.abreviatura}</td>
                <td><Link className="linha-link" to={`/erp/tipos-documento/${d.codigo}`}>{d.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={3} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
