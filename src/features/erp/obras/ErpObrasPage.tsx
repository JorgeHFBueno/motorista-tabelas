import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { nomeEmpresa } from '../estoques/estoquesExemplo';
import { SUBCENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';
import { AJUDA_OBRAS, AVISO_OBRAS, filtrarObras } from './obrasExemplo';

// /erp/obras: Consulta de Obras do ERP do Samuel (web/src/erp/Obras.tsx; tela só do ERP): Pesquisa (nome ou sigla do Plannix) e
// Situação (Ativas, Inativas ou Ambas; abre em Ativas), e a grade com o prédio, Obra (abre o cadastro), Situação, Subcentro
// (código e descrição), Cliente, Empresa e Plannix, e quantas obras. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SITUACOES = [{ valor: 'ativa' as const, rotulo: 'Ativas' }, { valor: 'inativa' as const, rotulo: 'Inativas' }, { valor: '' as const, rotulo: 'Ambas' }];

export default function ErpObrasPage() {
  useTituloPagina('Consulta de Obras');
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<'' | 'ativa' | 'inativa'>('ativa');
  const lista = useMemo(() => filtrarObras(busca, situacao), [busca, situacao]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_OBRAS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto.trim()); }}>
          <label className="cc-rotulo" htmlFor="obras-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="obras-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nome da obra" autoFocus />
            <span className="fc-ajuda" title={AJUDA_OBRAS}><HelpOutlineIcon /></span>
          </div>
          <div className="cc-botoes"><button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button></div>
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle"><Opcoes nome="situacao-obra" valor={situacao} opcoes={SITUACOES} onChange={setSituacao} /></div>
          <div />
        </form>
        <table className="grade">
          <thead><tr><th className="icone-linha" /><th>Obra</th><th>Situação</th><th>Subcentro</th><th>Cliente</th><th>Empresa</th><th>Plannix</th></tr></thead>
          <tbody>
            {lista.map((o) => {
              const sub = SUBCENTROS_EXEMPLO.find((s) => s.id === o.subcentro);
              return (
                <tr key={o.id}>
                  <td className="icone-linha"><ApartmentOutlinedIcon /></td>
                  <td><Link className="linha-link" to={`/erp/obras/${o.id}`}>{o.nome}</Link></td>
                  <td><span className={`etiqueta ${o.situacao === 'ativa' ? 'ok' : 'inativo'}`}>{o.situacao}</span></td>
                  <td>{sub ? `${sub.id} - ${sub.descricao}` : ''}</td><td>{o.cliente}</td><td>{o.empresa ? nomeEmpresa(o.empresa) : ''}</td><td>{o.plannixSigla}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={7} className="vazio">Nenhuma obra encontrada.</td></tr>}
          </tbody>
        </table>
        <p className="muted small">{lista.length} {lista.length === 1 ? 'obra' : 'obras'}.</p>
      </div>
    </div>
  );
}
