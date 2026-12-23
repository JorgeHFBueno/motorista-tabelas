import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { AVISO_PAGAMENTOS_REAL, CATALOGO_BANDEIRAS, filtrarBandeirasReal, SITUACOES_BANDEIRA_REAL } from './pagamentosReal';

// /erp/bandeiras-cartao: Consulta de Bandeiras de Cartão (CL_BandeirasCartao do Elevor), com os dados reais do catálogo
// erp-catalogos/bandeiras-cartao (pagamentosReal.ts): Pesquisa, Situação (os três estados do Elevor; abre em Ativo), Pesquisar e
// Novo, e a grade com o cartão e a Descrição, na ordem do nome; o cartão e a Descrição abrem o cadastro.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpBandeirasCartaoPage() {
  useTituloPagina('Consulta de Bandeiras de Cartão');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_BANDEIRAS);
  const [texto, setTexto] = useState('');
  const [situacao, setSituacao] = useState('1');
  const [aplicado, setAplicado] = useState({ texto: '', situacao: '1' });
  const lista = useMemo(() => filtrarBandeirasReal(itens, aplicado.texto, aplicado.situacao), [itens, aplicado]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PAGAMENTOS_REAL}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado({ texto, situacao }); }}>
          <label className="cc-rotulo" htmlFor="bandeiras-pesquisa">Pesquisa:</label>
          <div className="cc-controle"><input id="bandeiras-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/bandeiras-cartao/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle">
            <select className="campo cheio" aria-label="Situação" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
              <option value="">Todas</option>{Object.entries(SITUACOES_BANDEIRA_REAL).map(([c, s]) => <option key={c} value={c}>{s}</option>)}
            </select>
          </div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="icone-linha" /><th>Descrição</th></tr></thead>
          <tbody>
            {lista.map((b) => (
              <tr key={b.codigo}>
                <td className="icone-linha"><Link to={`/erp/bandeiras-cartao/${b.codigo}`} title="Abrir"><CreditCardOutlinedIcon /></Link></td>
                <td><Link className="linha-link" to={`/erp/bandeiras-cartao/${b.codigo}`}>{b.descricao}</Link></td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
