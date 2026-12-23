import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, getDocsFromServer, limit, orderBy, query, Timestamp, where } from 'firebase/firestore';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import { db } from '../../../firebase';
import { listFuncionariosAtivos } from '../../../services/funcionarios-selecao.service';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { avisoCheio, LIMITE_BUSCA, usePesquisa } from '../leituraErp';
import { ACAO, filtrarAuditoria, mudancasDoRegistro, OBJETO, type FiltroAuditoria, type RegistroHistorico } from './auditoriaRegras';

// /erp/conf/auditoria: Auditoria (CL_UsuariosAuditoria do Elevor), só adm2: o que as Functions do ERP gravaram, por quem e quando
// (erp-historico). Cada Pesquisar lê o período, até 1.000 registros. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const valor = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
};
const diaBrasilia = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const dataHora = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '');
const FILTRO = (): FiltroAuditoria => ({ usuario: '', de: diaBrasilia(new Date(Date.now() - 7 * 86_400_000)), ate: diaBrasilia(new Date()), acao: '', texto: '', objeto: '' });

async function lerAuditoria(f: FiltroAuditoria) {
  const s = await getDocsFromServer(query(collection(db, 'erp-historico'),
    ...(f.de ? [where('quando', '>=', Timestamp.fromDate(new Date(`${f.de}T00:00:00-03:00`)))] : []),
    ...(f.ate ? [where('quando', '<=', Timestamp.fromDate(new Date(`${f.ate}T23:59:59.999-03:00`)))] : []),
    orderBy('quando', 'desc'), limit(LIMITE_BUSCA)));
  const lidos = s.docs.map((d) => ({ ...d.data(), id: d.id, codigo: String(d.get('codigo') ?? ''), quando: (d.get('quando') as Timestamp | null)?.toDate().toISOString() ?? '' }) as RegistroHistorico);
  return { lista: filtrarAuditoria(lidos, f), aviso: avisoCheio(lidos.length >= LIMITE_BUSCA) };
}

function Mudancas({ registro }: { registro: RegistroHistorico }) {
  const [tudo, setTudo] = useState(false);
  const campos = mudancasDoRegistro(registro);
  return (
    <ul className="mudancas">
      {(tudo ? campos : campos.slice(0, 6)).map((m) => (
        <li key={m.campo}><b>{m.campo}</b>: {m.texto ?? <>
          {m.antes !== undefined && <span className="antes">{valor(m.antes)}</span>}{m.antes !== undefined && m.depois !== undefined && ' → '}
          {m.depois !== undefined && <span className="depois">{valor(m.depois)}</span>}
        </>}</li>
      ))}
      {campos.length > 6 && <li><button type="button" className="link-botao" onClick={() => setTudo(!tudo)}>{tudo ? 'mostrar menos' : `+${campos.length - 6} campos`}</button></li>}
    </ul>
  );
}

export default function ErpAuditoriaPage() {
  useTituloPagina('Auditoria');
  const [f, setF] = useState<FiltroAuditoria>(FILTRO);
  const { resultado, carregando, erro, pesquisar } = usePesquisa(lerAuditoria);
  const [pessoas, setPessoas] = useState<Array<{ uid: string; nome: string }>>([]);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(25);
  useEffect(() => { listFuncionariosAtivos().then((l) => setPessoas(l.map((p) => ({ uid: p.uid, nome: p.nome }))), () => undefined); }, []);
  const nomes = useMemo(() => new Map(pessoas.map((p) => [p.uid, p.nome])), [pessoas]);
  const lista = resultado?.lista ?? [];
  const campo = (k: keyof FiltroAuditoria) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) });
  const linha = (rotulo: string, id: string, controle: ReactNode) => (
    <div className="form-linha"><label className="form-rotulo" htmlFor={id}>{rotulo}</label><div className="form-controle">{controle}</div></div>
  );

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">O que foi gravado no ERP pelo painel, por quem e quando. As alterações nos cadastros de apoio (listas como bancos, plano de contas e status) não ficam registradas aqui.</div>
      <form className="auditoria-filtros" onSubmit={(e) => { e.preventDefault(); setPagina(0); pesquisar(f); }}>
        {linha('Usuário:', 'aud-usuario', (
          <select id="aud-usuario" className="campo medio" {...campo('usuario')}>
            <option value="" />
            {pessoas.map((p) => <option key={p.uid} value={p.uid}>{p.nome}</option>)}
          </select>
        ))}
        {linha('Período:', 'aud-de', <><input id="aud-de" type="date" className="campo" {...campo('de')} /> à <input type="date" className="campo" aria-label="Até" {...campo('ate')} /></>)}
        {linha('Ação:', 'aud-acao', (
          <select id="aud-acao" className="campo medio" {...campo('acao')}>
            <option value="">Todas</option>
            {Object.entries(ACAO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        ))}
        {linha('Texto:', 'aud-texto', <input id="aud-texto" className="campo medio" placeholder="campo, valor ou código do registro" {...campo('texto')} />)}
        {linha('Objeto:', 'aud-objeto', (
          <select id="aud-objeto" className="campo cheio" {...campo('objeto')}>
            <option value="" />
            {Object.entries(OBJETO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        ))}
        <div className="botoes">
          <button className="btn primario" type="submit" disabled={carregando}><SearchIcon /> {carregando ? 'Pesquisando…' : 'Pesquisar'}</button>
          <button className="btn" type="button" onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
        </div>
      </form>
      {erro && <div className="mensagem erro">{erro}</div>}
      {resultado?.aviso && <div className="mensagem">{resultado.aviso}</div>}

      <table className="grade compacta">
        <thead><tr><th>Quando</th><th>Usuário</th><th>Objeto</th><th className="num">Registro</th><th>Ação</th><th>O que mudou</th></tr></thead>
        <tbody>
          {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((h) => (
            <tr key={h.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{dataHora(h.quando)}</td>
              <td>{nomes.get(h.uid) ?? <span className="muted">fora da lista de ativos</span>}</td>
              <td>{OBJETO[h.colecao] ?? h.colecao}</td>
              <td className="num">{h.codigo}</td>
              <td><span className={`etiqueta ${h.acao}`}>{ACAO[h.acao] ?? h.acao}</span></td>
              <td><Mudancas registro={h} /></td>
            </tr>
          ))}
          {!lista.length && <tr><td colSpan={6} className="vazio">{resultado ? 'Nenhuma gravação no filtro.' : 'Clique em Pesquisar.'}</td></tr>}
        </tbody>
      </table>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
