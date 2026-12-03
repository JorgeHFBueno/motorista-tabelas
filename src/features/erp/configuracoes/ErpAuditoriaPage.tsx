import { useState, type ReactNode } from 'react';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import {
  ACAO, AUDITORIA_EXEMPLO, AVISO_CONFIGURACOES, FILTRO_AUDITORIA, filtrarAuditoria, nomeUsuario, TABELA, USUARIOS_EXEMPLO,
  type AcaoAuditoria, type FiltroAuditoria,
} from './configuracoesExemplo';

// /erp/conf/auditoria: Auditoria (CL_UsuariosAuditoria do Elevor) como o Histórico do ERP do Samuel (web/src/erp/config/Historico.tsx):
// tudo o que foi gravado no ERP, por quem e quando. No ERP dele quem grava é o próprio banco (um gatilho em cada tabela), então
// nenhuma gravação escapa; a senha nunca aparece (só "alterada") e a importação do Elevor tem registro próprio. Filtros na ordem do
// Elevor: Usuário, Período, Ação, Texto, Objeto e Página (desligado: o ERP grava a tabela, não a página).
// Demonstração: registros de exemplo. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const valor = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
};
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const TABELAS = [...new Set(AUDITORIA_EXEMPLO.map((h) => h.tabela))].sort();

function Mudancas({ acao, dados }: { acao: AcaoAuditoria; dados: Record<string, unknown> }) {
  const [tudo, setTudo] = useState(false);
  const campos = Object.entries(dados).filter(([, v]) => acao === 'alteracao' || (v !== null && v !== ''));
  const mostrar = tudo ? campos : campos.slice(0, 6);
  return (
    <ul className="mudancas">
      {mostrar.map(([k, v]) => (acao === 'alteracao' && Array.isArray(v)
        ? <li key={k}><b>{k}</b>: <span className="antes">{valor(v[0])}</span> → <span className="depois">{valor(v[1])}</span></li>
        : <li key={k}><b>{k}</b>: {valor(v)}</li>))}
      {campos.length > 6 && <li><button type="button" className="link-botao" onClick={() => setTudo(!tudo)}>{tudo ? 'mostrar menos' : `+${campos.length - 6} campos`}</button></li>}
    </ul>
  );
}

export default function ErpAuditoriaPage() {
  useTituloPagina('Auditoria');
  const [f, setF] = useState<FiltroAuditoria>(FILTRO_AUDITORIA);
  const [lista, setLista] = useState(() => filtrarAuditoria(FILTRO_AUDITORIA));
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(25);
  const campo = (k: keyof FiltroAuditoria) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) });
  const linha = (rotulo: string, id: string, controle: ReactNode) => (
    <div className="form-linha"><label className="form-rotulo" htmlFor={id}>{rotulo}</label><div className="form-controle">{controle}</div></div>
  );

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONFIGURACOES}</div>
      <form className="auditoria-filtros" onSubmit={(e) => { e.preventDefault(); setLista(filtrarAuditoria(f)); setPagina(0); }}>
        {linha('Usuário:', 'aud-usuario', (
          <select id="aud-usuario" className="campo medio" {...campo('usuario')}>
            <option value="" />
            <option value="sistema">Sistema (sem usuário)</option>
            {USUARIOS_EXEMPLO.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        ))}
        {linha('Período:', 'aud-de', <><input id="aud-de" type="date" className="campo" {...campo('de')} /> à <input type="date" className="campo" aria-label="Até" {...campo('ate')} /></>)}
        {linha('Ação:', 'aud-acao', (
          <select id="aud-acao" className="campo medio" {...campo('acao')}>
            <option value="">Inclusão, Alteração, Exclusão</option>
            <option value="inclusao">Inclusão</option>
            <option value="alteracao">Alteração</option>
            <option value="exclusao">Exclusão</option>
            <option value="acesso">Acesso</option>
            <option value="sistema">Sistema</option>
          </select>
        ))}
        {linha('Texto:', 'aud-texto', <input id="aud-texto" className="campo medio" placeholder="campo, valor ou nº do registro" {...campo('texto')} />)}
        {linha('Objeto:', 'aud-tabela', (
          <select id="aud-tabela" className="campo cheio" {...campo('tabela')}>
            <option value="" />
            {TABELAS.map((t) => <option key={t} value={t}>{TABELA[t] ?? t}</option>)}
          </select>
        ))}
        {linha('Página:', 'aud-pagina', <select id="aud-pagina" className="campo cheio" disabled title="O ERP grava a tabela alterada, não a página de onde veio (use Objeto)."><option /></select>)}
        <div className="botoes">
          <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
          <button className="btn" type="button" onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
        </div>
      </form>

      <table className="grade compacta">
        <thead><tr><th>Quando</th><th>Usuário</th><th>Tabela</th><th className="num">Registro</th><th>Ação</th><th>O que mudou</th></tr></thead>
        <tbody>
          {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((h) => (
            <tr key={h.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{dataHora(h.quando)}</td>
              <td>{h.usuario === null ? <span className="muted">sistema</span> : nomeUsuario(h.usuario)}</td>
              <td>{TABELA[h.tabela] ?? h.tabela}</td>
              <td className="num">{h.registro ?? ''}</td>
              <td><span className={`etiqueta ${h.acao}`}>{ACAO[h.acao]}</span></td>
              <td><Mudancas acao={h.acao} dados={h.dados} /></td>
            </tr>
          ))}
          {!lista.length && <tr><td colSpan={6} className="vazio">Nenhuma alteração no filtro. A importação do Elevor não entra aqui (tem registro próprio em Importação do Elevor).</td></tr>}
        </tbody>
      </table>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
