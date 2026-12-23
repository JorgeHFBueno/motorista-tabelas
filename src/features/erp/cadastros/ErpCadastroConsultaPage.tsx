import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { filtrarCadastro, filtroInicial, SITUACOES_CADASTRO, type DefCadastro, type FiltroAplicado } from './cadastroSimples';
import { useCadastro } from './catalogosErp';
import { cadastroSimples } from './definicoesCadastros';

// /erp/cad/:cadastro: a consulta de um cadastro simples (cadastroSimples.ts), como a ConsultaCadastro do ERP do Samuel: Pesquisa,
// Cod, filtros dos campos e Situação, conforme a definição; Pesquisar e Novo ao lado (ou embaixo, nos filtros em linha); a grade
// com as colunas da definição, e as marcadas abrem o cadastro. Cadastro com `real` lê o catálogo do Firestore (catalogosErp.ts). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

function Consulta({ def, carregando, erro }: { def: DefCadastro; carregando: boolean; erro: string }) {
  useTituloPagina(def.titulo);
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroAplicado>(() => filtroInicial(def));
  const [aplicado, setAplicado] = useState<FiltroAplicado>(f);
  const lista = useMemo(() => filtrarCadastro(def, aplicado), [def, aplicado]);
  const campo = (nome: string, v: string, na = false) => {
    setF((x) => ({ ...x, campos: { ...x.campos, [nome]: v } }));
    if (na) setAplicado((x) => ({ ...x, campos: { ...x.campos, [nome]: v } }));
  };
  const ajuda = def.ajuda && <span className="fc-ajuda" title={def.ajuda}><HelpOutlineIcon /></span>;
  const botoes = (
    <div className="cc-botoes">
      {(def.pesquisa || def.filtroCodigo || def.filtros?.length) && <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>}
      {!def.real?.soConsulta && <button data-grava className="btn" type="button" onClick={() => navigate(`/erp/cad/${def.id}/novo`)}><AddCircleOutlineIcon /> Novo</button>}
    </div>
  );
  const filtro = (fl: NonNullable<DefCadastro['filtros']>[number]) => {
    const v = f.campos[fl.campo] ?? '';
    if (fl.tipo === 'radio') return <Opcoes nome={`filtro-${fl.campo}`} valor={v} opcoes={fl.opcoes ?? []} onChange={(x) => campo(fl.campo, x, true)} />;
    if (fl.tipo === 'opcoes') {
      return (
        <select className="campo" style={{ width: fl.largura ?? 200, maxWidth: '100%', flex: 'none' }} aria-label={fl.rotulo} value={v} onChange={(e) => campo(fl.campo, e.target.value)}>
          <option value="" />{fl.opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
        </select>
      );
    }
    return <input className="campo" style={{ width: fl.largura ?? 200, maxWidth: '100%', flex: 'none' }} aria-label={fl.rotulo} value={v} onChange={(e) => campo(fl.campo, e.target.value)} />;
  };
  const linhas: Array<[string, ReactNode]> = [];
  if (def.pesquisa) {
    linhas.push([def.pesquisa.rotulo, <input className="campo" style={{ width: def.pesquisa.largura ?? 300, maxWidth: '100%', flex: 'none' }} aria-label="Pesquisa"
      value={f.texto} onChange={(e) => setF((x) => ({ ...x, texto: e.target.value }))} autoFocus />]);
  }
  if (def.filtroCodigo) {
    linhas.push(['Cod:', <input className="campo" style={{ width: 80, flex: 'none' }} inputMode="numeric" aria-label="Cod" value={f.codigo} onChange={(e) => setF((x) => ({ ...x, codigo: e.target.value }))} />]);
  }
  for (const fl of def.filtros ?? []) linhas.push([`${fl.rotulo}:`, filtro(fl)]);
  if (def.situacao) {
    linhas.push(['Situação:', <Opcoes nome="situacao-cadastro" valor={f.situacao} opcoes={SITUACOES_CADASTRO}
      onChange={(x) => { setF((y) => ({ ...y, situacao: x })); setAplicado((y) => ({ ...y, situacao: x })); }} />]);
  }

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{def.aviso}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); }}>
          {def.emLinha && linhas.length ? (
            <>
              <span className="cc-rotulo">{linhas[0][0]}</span>
              <div className="cc-controle">
                {linhas[0][1]}
                {linhas.slice(1).map(([r, n]) => <span key={r} className="cc-em-linha"><span className="cc-rotulo">{r}</span>{n}</span>)}
                {ajuda}
              </div>
              <div /><div />{botoes}<div />
            </>
          ) : linhas.length ? linhas.map(([r, n], i) => (
            <span key={r} style={{ display: 'contents' }}>
              <span className="cc-rotulo">{r}</span>
              <div className="cc-controle">{n}{i === 0 && ajuda}</div>
              {i === 0 ? botoes : <div />}
            </span>
          )) : <><div />{botoes}<div /></>}
        </form>
        <table className="grade compacta">
          <thead><tr>{def.colunas.map((c) => <th key={c.rotulo} className={c.num ? 'num' : undefined}>{c.rotulo}</th>)}</tr></thead>
          <tbody>
            {lista.map((r) => (
              <tr key={r.id}>
                {def.colunas.map((c) => {
                  const texto = c.negrito ? <b>{c.valor(r)}</b> : c.valor(r);
                  return (
                    <td key={c.rotulo} className={c.num ? 'num' : undefined}>
                      {c.link ? <Link className="linha-link" to={`/erp/cad/${def.id}/${encodeURIComponent(String(r.id))}`}>{texto}</Link> : texto}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={def.colunas.length} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ErpCadastroConsultaPage() {
  const { cadastro = '' } = useParams();
  const estado = useCadastro(cadastroSimples(cadastro));
  // Cadastro com consulta própria (as Projeções) não tem consulta aqui.
  if (!estado || estado.def.consulta) return <div className="erp-elevor"><div className="mensagem">Cadastro não encontrado.</div></div>;
  // key: trocar de cadastro recomeça os filtros.
  return <Consulta key={estado.def.id} def={estado.def} carregando={estado.carregando} erro={estado.erro} />;
}
