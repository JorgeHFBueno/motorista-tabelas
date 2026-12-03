import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import FilterListRounded from "@mui/icons-material/FilterListRounded";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import SearchRounded from "@mui/icons-material/SearchRounded";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import Alert from "@mui/material/Alert";
import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CabecalhoCalendario, useCalendario, type Geometria, type ZoomCalendario } from "../cronograma-obras/quadro/calendario";
import { inclusiveCivilDays, todayCivil } from "../cronograma-obras/domain/temporal";
import { claroEscuro, fundoSuave } from "../../theme/cores";
import { statusExibido, type EtiquetaStatus } from "../cronograma-logistica/domain/status";
import {
  CORES_SITUACAO, FILTROS_VAZIOS, ROTULO_SITUACAO, SITUACOES, STATUS_CONCLUIDO, TEXTO_NA_BARRA, alertasEtapa, chavePessoa, contarSituacoes, diasEtapa,
  ehData, filtrarProjetos, intervaloCalendario, nomesDe, objetivosDe, periodoProjeto, responsaveis, situacaoEtapa, situacaoProjeto, textoData,
  type Etapa, type Filtros, type Objetivo, type Pessoa, type Projeto, type Situacao,
} from "./projetosDominio";
import { EdicaoProjetos } from "./EdicaoProjetos";
import { SumarioObjetivos } from "./SumarioObjetivos";
import { useProjetos } from "./useProjetos";
import "../cronograma-obras/styles/cronograma-obras.css";
import "../cronograma-obras/styles/tema.css";
import "../cronograma-obras/quadro/quadro.css";
import "./gestao-projetos.css";

/**
 * /gestao/projetos (2026-12-02): o Plano de Ação dos Projetos e Ações Estratégicas na linguagem do CronoObra.
 * Objetivo → Projeto → Etapa no lugar de Contrato → LOTE. Abas Cronograma (uma tabela com calendário por Objetivo) e
 * Lista (o plano em texto, como o PDF), só leitura, e Edição (o quadro editável do CronoLog, EdicaoProjetos.tsx; pedido do
 * responsável, 2026-12-03, a mescla com o /gestao/projetos2, que foi apagado), só para quem edita a área gestao. Lê
 * gestao-projetos (useProjetos).
 */
type Aba = "cronograma" | "lista" | "edicao";
/** O id da seção de cada Objetivo, por aba (o sumário leva até ela). */
const PREFIXO_OBJETIVO: Record<Aba, string> = { cronograma: "gp-objetivo-", lista: "gp-lista-", edicao: "gp2-objetivo-" };
type ProjetoFiltrado = Projeto & { indices: number[] };
type Coluna = { id: "projeto" | "responsavel" | "situacao" | "inicio" | "prazo" | "dias"; rotulo: string; largura: number; complementar?: boolean };
const COLUNAS: readonly Coluna[] = [
  { id: "projeto", rotulo: "Projeto / Etapa", largura: 360 },
  { id: "responsavel", rotulo: "Responsável", largura: 160, complementar: true },
  { id: "situacao", rotulo: "Situação", largura: 128 },
  { id: "inicio", rotulo: "Início", largura: 84, complementar: true },
  { id: "prazo", rotulo: "Prazo", largura: 84, complementar: true },
  { id: "dias", rotulo: "Dias", largura: 58, complementar: true },
];
const ZOOMS: ReadonlyArray<[ZoomCalendario, string]> = [["day", "Dias"], ["week", "Semanas"], ["month", "Meses"]];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** Filtros em uso (para o número no botão Filtros). */
const filtrosEmUso = (f: Filtros) => (f.busca.trim() ? 1 : 0) + (f.objetivo !== null ? 1 : 0) + (f.responsavel ? 1 : 0) + (f.situacoes.length ? 1 : 0);

function Etiqueta({ situacao }: { situacao: Situacao }) {
  const cor = CORES_SITUACAO[situacao];
  return <span className="qp-etiqueta" style={{ background: fundoSuave(cor.fundo, cor.forte, 24), color: claroEscuro(cor.texto, `color-mix(in srgb, ${cor.forte} 30%, #e6ecf1)`) }}>{ROTULO_SITUACAO[situacao]}</span>;
}

/** Barra de uma etapa no calendário: do início ao prazo; só com o prazo, um marco de 1 dia no prazo. */
function BarraEtapa({ etapa, geo, hoje, rotulo, topo, dica }: { etapa: Etapa; geo: Geometria; hoje: string; rotulo: string; topo?: number; dica: string }) {
  if (!ehData(etapa.prazo) || (ehData(etapa.inicio) && etapa.prazo < etapa.inicio)) return null;
  const marco = !ehData(etapa.inicio);
  const ini = geo.indice(marco ? etapa.prazo : (etapa.inicio as string));
  const esq = Math.max(0, ini);
  const fim = Math.min(geo.dias.length, geo.indice(etapa.prazo) + 1);
  if (fim <= esq) return null;
  const situacao = situacaoEtapa(etapa, hoje);
  const largura = (fim - esq) * geo.dw;
  return (
    <div className={`qg-barra gp-barra is-${situacao}${marco ? " is-marco" : ""}`} title={dica} style={{ left: esq * geo.dw, width: largura, top: topo, background: CORES_SITUACAO[situacao].forte, color: TEXTO_NA_BARRA[situacao] }}>
      {largura >= 60 && <span className="qg-barra-nome">{rotulo}</span>}
    </div>
  );
}

const dicaEtapa = (projeto: Projeto, etapa: Etapa, hoje: string, etiquetas: readonly EtiquetaStatus[]) =>
  `${projeto.id}. ${projeto.nome}\n${etapa.etapa}\n${textoData(etapa.inicio)} → ${textoData(etapa.prazo)}${diasEtapa(etapa) ? ` · ${diasEtapa(etapa)} dias` : ""}\n${nomesDe(etapa.responsaveis)} · ${statusExibido(etapa.status, etiquetas).nome} (${ROTULO_SITUACAO[situacaoEtapa(etapa, hoje)]})${etapa.comoFazer ? `\n\nComo fazer: ${etapa.comoFazer}` : ""}`;

/** Cartão de filtros: contadores por situação (clique filtra) e busca, Objetivo, Responsável e Limpar. */
function CartaoFiltros({ filtros, contagem, objetivos, lista, onChange }: { filtros: Filtros; contagem: Record<Situacao, number>; objetivos: readonly Objetivo[]; lista: readonly Pessoa[]; onChange: (f: Filtros) => void }) {
  const alternar = (s: Situacao) => onChange({ ...filtros, situacoes: filtros.situacoes.includes(s) ? filtros.situacoes.filter((x) => x !== s) : [...filtros.situacoes, s] });
  return (
    <div className="qp-filtros gp-filtros" id="gp-filtros" aria-label="Filtros dos projetos">
      <div className="qp-contadores" role="group" aria-label="Etapas por situação (clique para filtrar)">
        {SITUACOES.map((s) => (
          <button key={s} type="button" aria-pressed={filtros.situacoes.includes(s)} className={`qp-contador${filtros.situacoes.includes(s) ? " is-ativo" : ""}${filtros.situacoes.length && !filtros.situacoes.includes(s) ? " is-apagado" : ""}`}
            style={{ "--pz-fundo": CORES_SITUACAO[s].fundo, "--pz-texto": CORES_SITUACAO[s].texto, "--pz-forte": CORES_SITUACAO[s].forte } as CSSProperties} onClick={() => alternar(s)}>
            <strong>{contagem[s]}</strong><span>{ROTULO_SITUACAO[s]}</span>
          </button>
        ))}
      </div>
      <div className="co-filters gp-barra-filtros">
        <label className="co-search"><SearchRounded fontSize="small" /><input value={filtros.busca} onChange={(e) => onChange({ ...filtros, busca: e.target.value })} placeholder="Buscar projeto, etapa ou responsável" /></label>
        <label><span>Objetivo</span>
          <select value={filtros.objetivo ?? ""} onChange={(e) => onChange({ ...filtros, objetivo: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Todos</option>
            {objetivos.map((o) => <option key={o.numero} value={o.numero}>{o.numero}. {o.titulo}</option>)}
          </select>
        </label>
        <label><span>Responsável</span>
          <select value={filtros.responsavel} onChange={(e) => onChange({ ...filtros, responsavel: e.target.value })}>
            <option value="">Todos</option>
            {lista.map((p) => <option key={chavePessoa(p)} value={chavePessoa(p)}>{p.nome}</option>)}
          </select>
        </label>
        <div className="co-filter-actions"><button className="co-button co-button--ghost" type="button" onClick={() => onChange(FILTROS_VAZIOS)}><CloseRounded fontSize="small" />Limpar</button></div>
      </div>
    </div>
  );
}

/** Opções da aba Cronograma, as mesmas para as tabelas de todos os Objetivos. */
type Opcoes = {
  zoom: ZoomCalendario; centro: number; visao: "projetos" | "lista"; fechados: ReadonlySet<number>; alternar: (id: number) => void; completo: boolean; alternarCompleto: () => void;
  /** Os projetos inteiros (os alertas olham a etapa anterior, mesmo fora do filtro) e as etiquetas de status. */
  todos: readonly Projeto[]; etiquetas: readonly EtiquetaStatus[];
};

/** Aba Cronograma: uma tabela (com o seu calendário) por Objetivo; na visão Projetos, cada projeto abre as suas etapas. */
function Cronograma({ projetos, todos, objetivos: todosObjetivos, etiquetas, hoje, intervalo }: {
  projetos: ProjetoFiltrado[]; todos: readonly Projeto[]; objetivos: readonly Objetivo[]; etiquetas: readonly EtiquetaStatus[]; hoje: string; intervalo: { inicio: string; fim: string };
}) {
  const [zoom, setZoom] = useState<ZoomCalendario>("week");
  const [centro, setCentro] = useState(0);
  const [visao, setVisao] = useState<"projetos" | "lista">("projetos");
  const [fechados, setFechados] = useState<ReadonlySet<number>>(() => new Set());
  const [completo, setCompleto] = useState(() => window.innerWidth >= 1600);
  const totalEtapas = projetos.reduce((t, p) => t + p.etapas.length, 0);
  const opcoes: Opcoes = {
    zoom, centro, visao, fechados, completo, todos, etiquetas,
    alternar: (id) => setFechados((atual) => { const novo = new Set(atual); if (novo.has(id)) novo.delete(id); else novo.add(id); return novo; }),
    alternarCompleto: () => setCompleto((a) => !a),
  };
  const objetivos = todosObjetivos.flatMap((objetivo) => { const lista = projetos.filter((p) => p.objetivo === objetivo.numero); return lista.length ? [{ objetivo, lista }] : []; });

  return (
    <div className="co-contract-sections gp-cronograma">
      <header className="co-section-heading gp-controles">
        <h2>Plano de ação ({plural(projetos.length, "projeto", "projetos")} · {plural(totalEtapas, "etapa", "etapas")})</h2>
        {visao === "projetos" && <>
          <button type="button" className="co-button co-button--secondary gp-empurra" onClick={() => setFechados(new Set())}>Abrir todos</button>
          <button type="button" className="co-button co-button--secondary" onClick={() => setFechados(new Set(projetos.map((p) => p.id)))}>Fechar todos</button>
        </>}
        <div className={`co-view-switch ${visao === "lista" ? "gp-empurra" : ""}`} aria-label="Visualização">
          <button type="button" className={visao === "projetos" ? "is-active" : ""} aria-pressed={visao === "projetos"} onClick={() => setVisao("projetos")}>Projetos</button>
          <button type="button" className={visao === "lista" ? "is-active" : ""} aria-pressed={visao === "lista"} onClick={() => setVisao("lista")}>Lista corrida</button>
        </div>
        <button type="button" className="co-button co-button--secondary" onClick={() => setCentro((n) => n + 1)}>Hoje</button>
        <div className="co-view-switch co-zoom-switch" aria-label="Escala do calendário">
          {ZOOMS.map(([valor, rotulo]) => <button key={valor} type="button" className={zoom === valor ? "is-active" : ""} aria-pressed={zoom === valor} onClick={() => setZoom(valor)}>{rotulo}</button>)}
        </div>
      </header>
      {objetivos.length
        ? objetivos.map(({ objetivo, lista }) => <TabelaObjetivo key={objetivo.numero} objetivo={objetivo} projetos={lista} hoje={hoje} intervalo={intervalo} opcoes={opcoes} />)
        : <section><p className="qg-vazio">Nenhuma etapa para os filtros selecionados.</p></section>}
      <Legenda />
    </div>
  );
}

function TabelaObjetivo({ objetivo, projetos, hoje, intervalo, opcoes }: { objetivo: Objetivo; projetos: ProjetoFiltrado[]; hoje: string; intervalo: { inicio: string; fim: string }; opcoes: Opcoes }) {
  const { visao, fechados, completo, etiquetas } = opcoes;
  const cal = useCalendario(opcoes.zoom, opcoes.centro, intervalo);
  const colunas = COLUNAS.filter((c) => completo || !c.complementar);
  const larguraEsq = colunas.reduce((t, c) => t + c.largura, 0);
  const estilo = { "--qg-esq": `${larguraEsq}px`, "--qg-esq-colunas": colunas.map((c) => `${c.largura}px`).join(" "), "--qg-total": `${larguraEsq + cal.largura}px` } as CSSProperties;
  const trilho = (altura: number, conteudo: ReactNode) => <div className="qg-trilho" style={{ width: cal.largura, ...cal.fundo, minHeight: altura }}>{conteudo}</div>;
  const totalEtapas = projetos.reduce((t, p) => t + p.etapas.length, 0);

  const linhaProjeto = (projeto: ProjetoFiltrado) => {
    const aberto = !fechados.has(projeto.id);
    const periodo = periodoProjeto(projeto);
    const situacao = situacaoProjeto(projeto, hoje);
    const concluidas = projeto.etapas.filter((e) => e.status === STATUS_CONCLUIDO).length;
    const nomes = [...new Set(projeto.etapas.flatMap((e) => e.responsaveis.map((r) => r.nome)))];
    const dias = inclusiveCivilDays(periodo.inicio, periodo.fim);
    const celula = (c: Coluna) => {
      switch (c.id) {
        case "projeto": return (
          <div key="projeto" className="qg-obra">
            <ExpandMoreRounded className={`qg-seta ${aberto ? "" : "is-fechada"}`} fontSize="small" />
            <div className="qg-obra-textos">
              <span className="qg-contrato qg-contrato--titulo gp-titulo" title={`${projeto.id}. ${projeto.nome}`}>{projeto.id}. {projeto.nome}</span>
              <span className="qg-lote">{plural(projeto.etapas.length, "etapa", "etapas")} · {plural(concluidas, "concluída", "concluídas")}</span>
            </div>
          </div>
        );
        case "responsavel": return <span key={c.id} className="qg-texto" title={nomes.join(", ")}>{nomes.join(", ")}</span>;
        case "situacao": return <span key={c.id} className="qg-status"><Etiqueta situacao={situacao} /></span>;
        case "inicio": return <span key={c.id} className="qg-numero">{textoData(periodo.inicio)}</span>;
        case "prazo": return <span key={c.id} className="qg-numero">{textoData(periodo.fim)}</span>;
        case "dias": return <span key={c.id} className="qg-numero">{dias ?? "—"}</span>;
      }
    };
    const ini = periodo.inicio ? Math.max(0, cal.geo.indice(periodo.inicio)) : 0;
    const fim = periodo.fim ? Math.min(cal.dias.length, cal.geo.indice(periodo.fim) + 1) : 0;
    return (
      <div key={`p${projeto.id}`} className="qg-linha qg-linha--contrato" style={{ "--qg-altura": "46px" } as CSSProperties} onClick={() => opcoes.alternar(projeto.id)} role="button" aria-expanded={aberto}>
        <div className="qg-esq">{colunas.map(celula)}</div>
        {trilho(46, <>
          {fim > ini && <span className="qg-periodo-contrato" style={{ left: ini * cal.dw, width: (fim - ini) * cal.dw }} />}
          {projeto.etapas.map((etapa, i) => <BarraEtapa key={i} etapa={etapa} geo={cal.geo} hoje={hoje} rotulo="" topo={14} dica={dicaEtapa(projeto, etapa, hoje, etiquetas)} />)}
        </>)}
      </div>
    );
  };

  const linhaEtapa = (projeto: ProjetoFiltrado, etapa: Etapa, posicao: number) => {
    const indice = projeto.indices[posicao];
    const alertas = alertasEtapa(opcoes.todos.find((p) => p.docId === projeto.docId) ?? projeto, indice);
    const situacao = situacaoEtapa(etapa, hoje);
    const celula = (c: Coluna) => {
      switch (c.id) {
        case "projeto": return (
          <div key="projeto" className="qg-obra" title={dicaEtapa(projeto, etapa, hoje, etiquetas)}>
            <span className="qp-posicao">{visao === "lista" ? projeto.id : `${projeto.id}.${indice + 1}`}</span>
            <div className="qg-obra-textos">
              <span className="qg-lote">{etapa.etapa}</span>
              <span className="qg-contrato gp-sub">{visao === "lista" ? projeto.nome : etapa.comoFazer}</span>
            </div>
            {alertas.length > 0 && <WarningAmberRounded className="qp-alerta" titleAccess={`Datas a conferir: ${alertas.join(" ")}`} />}
          </div>
        );
        case "responsavel": return <span key={c.id} className="qg-texto" title={nomesDe(etapa.responsaveis)}>{nomesDe(etapa.responsaveis)}</span>;
        case "situacao": return <span key={c.id} className="qg-status" title={`Status: ${statusExibido(etapa.status, etiquetas).nome}`}><Etiqueta situacao={situacao} /></span>;
        case "inicio": return <span key={c.id} className="qg-numero">{textoData(etapa.inicio)}</span>;
        case "prazo": return <span key={c.id} className={`qg-numero ${situacao === "atrasada" ? "qp-negativo" : ""}`}>{textoData(etapa.prazo)}</span>;
        case "dias": return <span key={c.id} className="qg-numero">{diasEtapa(etapa) ?? "—"}</span>;
      }
    };
    return (
      <div key={`e${projeto.id}-${indice}`} className={`qg-linha ${visao === "projetos" ? "qg-linha--filho" : ""}`} style={{ "--qg-altura": "44px" } as CSSProperties}>
        <div className="qg-esq gp-esq-etapa">{colunas.map(celula)}</div>
        {trilho(44, <BarraEtapa etapa={etapa} geo={cal.geo} hoje={hoje} rotulo={etapa.etapa} topo={12} dica={dicaEtapa(projeto, etapa, hoje, etiquetas)} />)}
      </div>
    );
  };

  const linhas: ReactNode[] = [];
  projetos.forEach((projeto) => {
    if (visao === "projetos") linhas.push(linhaProjeto(projeto));
    if (visao === "lista" || !fechados.has(projeto.id)) projeto.etapas.forEach((etapa, i) => linhas.push(linhaEtapa(projeto, etapa, i)));
  });

  return (
    <section className="gp-objetivo" id={`gp-objetivo-${objetivo.numero}`}>
      <header className="co-section-heading">
        <h2><span className="gp-objetivo-numero">Objetivo {objetivo.numero}</span>{objetivo.titulo}</h2>
        <span className="gp-objetivo-total">{plural(projetos.length, "projeto", "projetos")} · {plural(totalEtapas, "etapa", "etapas")}</span>
      </header>
      <section className={`qg qg--${cal.zoom} gp-grade`} aria-label={`Cronograma do Objetivo ${objetivo.numero}`} style={estilo}>
        <div className="qg-rolagem" ref={cal.rolagem}>
          <div className="qg-cab">
            <div className="qg-esq qg-esq--cab">
              {colunas.map((c) => <span key={c.id} className="qg-cab-coluna qp-cab-coluna">{c.rotulo}</span>)}
              <button type="button" className="qg-encolher" title={completo ? "Ocultar Responsável, Início, Prazo e Dias" : "Mostrar todas as colunas"} aria-label={completo ? "Ocultar colunas complementares" : "Mostrar colunas complementares"} onClick={opcoes.alternarCompleto}>
                {completo ? <ChevronLeftRounded fontSize="inherit" /> : <ChevronRightRounded fontSize="inherit" />}
              </button>
            </div>
            <CabecalhoCalendario geo={cal.geo} zoom={cal.zoom} hoje={cal.hoje} />
          </div>
          {linhas}
        </div>
      </section>
    </section>
  );
}

function Legenda() {
  return (
    <footer className="qp-legenda">
      {SITUACOES.map((s) => <span key={s}><i style={{ background: CORES_SITUACAO[s].forte }} />{ROTULO_SITUACAO[s]}</span>)}
      <span><i className="gp-legenda-marco" />Só com prazo (marco)</span>
      <span><WarningAmberRounded fontSize="inherit" className="gp-legenda-alerta" />Datas a conferir</span>
    </footer>
  );
}

/** Aba Lista: o plano em texto, como o PDF (uma tabela por Objetivo, o projeto ocupando as linhas das suas etapas); sem calendário. */
function Lista({ projetos, objetivos: todosObjetivos, etiquetas }: { projetos: ProjetoFiltrado[]; objetivos: readonly Objetivo[]; etiquetas: readonly EtiquetaStatus[] }) {
  const objetivos = todosObjetivos.flatMap((objetivo) => { const lista = projetos.filter((p) => p.objetivo === objetivo.numero); return lista.length ? [{ objetivo, lista }] : []; });
  if (!objetivos.length) return <div className="gp-lista"><p className="qg-vazio">Nenhuma etapa para os filtros selecionados.</p></div>;
  return (
    <div className="gp-lista">
      {objetivos.map(({ objetivo, lista }) => (
        <section key={objetivo.numero} className="gp-lista-objetivo" id={`gp-lista-${objetivo.numero}`}>
          <h2><span className="gp-objetivo-numero">Objetivo {objetivo.numero}</span>{objetivo.titulo}</h2>
          <div className="gp-tabela-rolagem">
            <table className="gp-tabela">
              <colgroup><col style={{ width: 44 }} /><col style={{ width: "17%" }} /><col style={{ width: "19%" }} /><col /><col style={{ width: 150 }} /><col style={{ width: 84 }} /><col style={{ width: 84 }} /><col style={{ width: 110 }} /></colgroup>
              <thead><tr><th>ID</th><th>Projeto/ação estratégica</th><th>Etapa</th><th>Como fazer</th><th>Responsável</th><th>Início</th><th>Prazo</th><th>Status</th></tr></thead>
              <tbody>
                {lista.map((projeto) => (
                  <Fragment key={projeto.docId}>
                    {projeto.etapas.map((etapa, i) => (
                      <tr key={projeto.indices[i]} className={i === 0 ? "is-primeira" : ""}>
                        {i === 0 && <td rowSpan={projeto.etapas.length} className="gp-tabela-id">{projeto.id}</td>}
                        {i === 0 && <td rowSpan={projeto.etapas.length} className="gp-tabela-projeto">{projeto.nome}</td>}
                        <td>{etapa.etapa}</td>
                        <td className="gp-tabela-como">{etapa.comoFazer}</td>
                        <td>{nomesDe(etapa.responsaveis)}</td>
                        <td className="gp-tabela-data">{textoData(etapa.inicio)}</td>
                        <td className="gp-tabela-data">{textoData(etapa.prazo)}</td>
                        <td>{statusExibido(etapa.status, etiquetas).nome}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

export default function GestaoProjetosPage() {
  const { projetos: lidos, etiquetas, pessoas, autor, podeEditar, participante, erro, setErro } = useProjetos();
  const todos = useMemo(() => lidos ?? [], [lidos]);
  const [aba, setAba] = useState<Aba>("cronograma");
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  // Os filtros começam recolhidos (pedido do responsável, 2026-12-02).
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const hoje = todayCivil();
  const nomes = useMemo(() => responsaveis(todos), [todos]);
  const objetivos = useMemo(() => objetivosDe(todos), [todos]);
  const intervalo = useMemo(() => intervaloCalendario(todos, hoje), [todos, hoje]);
  // The counters count the stages of the other filters (search, Objetivo, Responsável), not of the chosen situations.
  const semSituacao = useMemo(() => filtrarProjetos(todos, { ...filtros, situacoes: [] }, hoje), [todos, filtros, hoje]);
  const contagem = useMemo(() => contarSituacoes(semSituacao, hoje), [semSituacao, hoje]);
  const projetos = useMemo(() => filtrarProjetos(todos, filtros, hoje), [todos, filtros, hoje]);
  const conferir = useMemo(() => todos.flatMap((p) => p.etapas.flatMap((e, i) => alertasEtapa(p, i).map((alerta) => ({ chave: `${p.id}.${i + 1}`, texto: `${p.id}.${i + 1} ${e.etapa}: ${alerta}` })))), [todos]);
  const emUso = filtrosEmUso(filtros);
  // Sumário: só os Objetivos que têm etapa nos filtros.
  const objetivosNaTela = useMemo(() => objetivos.filter((o) => projetos.some((p) => p.objetivo === o.numero)), [objetivos, projetos]);

  return (
    <main className="co-page co-tema-mkii gp">
      <nav className="co-abas gp-abas" aria-label="Seções de Projetos">
        {([["cronograma", "Cronograma"], ["lista", "Lista"], ...(podeEditar ? [["edicao", "Edição"]] as const : [])] as const).map(([valor, rotulo]) => (
          <button key={valor} type="button" className={aba === valor ? "is-active" : ""} aria-pressed={aba === valor} onClick={() => setAba(valor)}>{rotulo}</button>
        ))}
        <button type="button" className={`gp-botao-filtros${mostrarFiltros ? " is-aberto" : ""}`} aria-expanded={mostrarFiltros} aria-controls="gp-filtros" onClick={() => setMostrarFiltros((a) => !a)}>
          <FilterListRounded fontSize="small" />Filtros{emUso > 0 && <span className="gp-filtros-numero">{emUso}</span>}
        </button>
      </nav>
      {aba !== "edicao" && (
        <p className="qp-aviso gp-aviso" role="note"><InfoOutlined fontSize="small" />
          <span>{participante ? "Você vê os projetos em que é responsável de alguma etapa, só para leitura." : podeEditar ? <>Só leitura: as etapas se editam na aba <strong>Edição</strong>.</> : "Só leitura."} A situação vem do Status de cada etapa e das datas de hoje.</span>
        </p>
      )}
      {erro && <Alert severity="error" onClose={() => setErro(null)}>{erro}</Alert>}
      {lidos === null && !erro && <p className="qp-aviso" role="status">Carregando os projetos…</p>}
      {participante && lidos?.length === 0 && <p className="qp-aviso" role="status">Nenhum projeto designado: você ainda não é responsável de nenhuma etapa.</p>}
      {conferir.length > 0 && (
        <p className="qp-aviso" role="status"><WarningAmberRounded fontSize="small" /><strong>Datas a conferir:</strong> {conferir.map((c, i) => <span key={c.chave + i}>{i > 0 && " · "}{c.texto}</span>)}</p>
      )}
      {mostrarFiltros && <CartaoFiltros filtros={filtros} contagem={contagem} objetivos={objetivos} lista={nomes} onChange={setFiltros} />}
      <SumarioObjetivos objetivos={objetivosNaTela} prefixo={PREFIXO_OBJETIVO[aba]} />
      {aba === "cronograma" && <Cronograma projetos={projetos} todos={todos} objetivos={objetivos} etiquetas={etiquetas} hoje={hoje} intervalo={intervalo} />}
      {aba === "lista" && <Lista projetos={projetos} objetivos={objetivos} etiquetas={etiquetas} />}
      {aba === "edicao" && podeEditar && lidos !== null && (
        <EdicaoProjetos projetos={projetos} todos={todos} objetivos={objetivos} etiquetas={etiquetas} pessoas={pessoas} autor={autor} hoje={hoje} onErro={setErro} />
      )}
    </main>
  );
}
