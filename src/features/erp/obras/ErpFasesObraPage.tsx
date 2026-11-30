import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { AJUDA_FASES, AVISO_OBRAS, filtrarFases, TIPOS_FASE } from './obrasExemplo';

// /erp/fases-obra: consulta do cadastro "fases_obra" do ERP do Samuel (tela só do ERP): Pesquisa, Tipo (Todos, Pavimento, Fase ou
// SubFase), Situação (Todos, Ativos ou Inativos; abre em Ativos), Pesquisar e Novo, e a grade Descrição e Tipo, pelo tipo e depois
// pela descrição; a Descrição abre o cadastro. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const TIPOS = [{ valor: '', rotulo: 'Todos' }, ...TIPOS_FASE.map((t) => ({ valor: t, rotulo: t }))];
const SITUACOES = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: 'nao' as const, rotulo: 'Inativos' }];

export default function ErpFasesObraPage() {
  useTituloPagina('Fases da Obra');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [situacao, setSituacao] = useState<'' | 'sim' | 'nao'>('sim');
  const lista = useMemo(() => filtrarFases(busca, tipo, situacao), [busca, tipo, situacao]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_OBRAS}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="fases-pesquisa">Pesquisa:</label>
          <div className="cc-controle">
            <input id="fases-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
            <span className="fc-ajuda" title={AJUDA_FASES}><HelpOutlineIcon /></span>
          </div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button className="btn" type="button" onClick={() => navigate('/erp/fases-obra/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Tipo:</span>
          <div className="cc-controle"><Opcoes nome="tipo-fase" valor={tipo} opcoes={TIPOS} onChange={setTipo} /></div>
          <div />
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle"><Opcoes nome="situacao-fase" valor={situacao} opcoes={SITUACOES} onChange={setSituacao} /></div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th>Descrição</th><th>Tipo</th></tr></thead>
          <tbody>
            {lista.map((f) => (
              <tr key={f.id}><td><Link className="linha-link" to={`/erp/fases-obra/${f.id}`}>{f.descricao}</Link></td><td>{f.tipo}</td></tr>
            ))}
            {!lista.length && <tr><td colSpan={2} className="vazio">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
