import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import SearchRounded from "@mui/icons-material/SearchRounded";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CabecalhoCalendario, useCalendario, type Geometria, type ZoomCalendario } from "../cronograma-obras/quadro/calendario";
import { getMestreColor, normalizeMestreKey } from "../cronograma-obras/domain/mestres";
import { inclusiveCivilDays, todayCivil } from "../cronograma-obras/domain/temporal";
import { claroEscuro, fundoSuave } from "../../theme/cores";
import { OBJETIVOS, PROJETOS } from "./planoEstrategico";
import {
  CORES_SITUACAO, FILTROS_VAZIOS, ROTULO_SITUACAO, SITUACOES, TEXTO_NA_BARRA, alertasEtapa, contarSituacoes, diasEtapa, ehData, faixas,
  filtrarProjetos, intervaloCalendario, periodoProjeto, responsaveis, situacaoEtapa, situacaoProjeto, textoData,
  type Etapa, type Filtros, type Projeto, type Situacao,
} from "./projetosDominio";
import "../cronograma-obras/styles/cronograma-obras.css";
import "../cronograma-obras/styles/tema.css";
import "../cronograma-obras/quadro/quadro.css";
import "./gestao-projetos.css";

/**
 * /gestao/projetos (protótipo, 2026-12-02): o Plano de Ação dos Projetos e Ações Estratégicas na linguagem do CronoObra.
 * Objetivo → Projeto → Etapa no lugar de Contrato → LOTE; abas Cronograma | Responsáveis (como Cronograma | Mestres);
 * o mesmo calendário, tema e grades (cronograma-obras/quadro). Demonstração com os dados do Excel: nada é gravado.
 */
type Aba = "cronograma" | "responsaveis";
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

const dicaEtapa = (projeto: Projeto, etapa: Etapa, hoje: string) =>
  `${projeto.id}. ${projeto.nome}\n${etapa.etapa}\n${textoData(etapa.inicio)} → ${textoData(etapa.prazo)}${diasEtapa(etapa) ? ` · ${diasEtapa(etapa)} dias` : ""}\n${etapa.responsaveis.join(" + ")} · ${etapa.status} (${ROTULO_SITUACAO[situacaoEtapa(etapa, hoje)]})${etapa.comoFazer ? `\n\nComo fazer: ${etapa.comoFazer}` : ""}`;

/** Cartão de filtros: contadores por situação (clique filtra) e busca, Objetivo, Responsável e Limpar. */
function CartaoFiltros({ filtros, contagem, lista, onChange }: { filtros: Filtros; contagem: Record<Situacao, number>; lista: string[]; onChange: (f: Filtros) => void }) {
  const alternar = (s: Situacao) => onChange({ ...filtros, situacoes: filtros.situacoes.includes(s) ? filtros.situacoes.filter((x) => x !== s) : [...filtros.situacoes, s] });
  return (
    <div className="qp-filtros gp-filtros" aria-label="Filtros dos projetos">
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
            {OBJETIVOS.map((o) => <option key={o.numero} value={o.numero}>{o.numero}. {o.titulo}</option>)}
          </select>
        </label>
        <label><span>Responsável</span>
          <select value={filtros.responsavel} onChange={(e) => onChange({ ...filtros, responsavel: e.target.value })}>
            <option value="">Todos</option>
            {lista.map((nome) => <option key={nome}>{nome}</option>)}
          </select>
        </label>
        <div className="co-filter-actions"><button className="co-button co-button--ghost" type="button" onClick={() => onChange(FILTROS_VAZIOS)}><CloseRounded fontSize="small" />Limpar</button></div>
      </div>
    </div>
  );
}

function SeletorZoom({ zoom, onZoom, onHoje }: { zoom: ZoomCalendario; onZoom: (z: ZoomCalendario) => void; onHoje: () => void }) {
  return (
    <>
      <button type="button" className="co-button co-button--secondary" onClick={onHoje}>Hoje</button>
      <div className="co-view-switch co-zoom-switch" aria-label="Escala do calendário">
        {ZOOMS.map(([valor, rotulo]) => <button key={valor} type="button" className={zoom === valor ? "is-active" : ""} aria-pressed={zoom === valor} onClick={() => onZoom(valor)}>{rotulo}</button>)}
      </div>
    </>
  );
}

/** Aba Cronograma: grupos por Objetivo; na visão Projetos, cada projeto abre as suas etapas (como o contrato abre os LOTEs). */
function GradeCronograma({ projetos, hoje, intervalo }: { projetos: ProjetoFiltrado[]; hoje: string; intervalo: { inicio: string; fim: string } }) {
  const [zoom, setZoom] = useState<ZoomCalendario>("week");
  const [centro, setCentro] = useState(0);
  const [visao, setVisao] = useState<"projetos" | "lista">("projetos");
  const [fechados, setFechados] = useState<Set<number>>(() => new Set());
  const [completo, setCompleto] = useState(() => window.innerWidth >= 1600);
  const cal = useCalendario(zoom, centro, intervalo);
  const colunas = COLUNAS.filter((c) => completo || !c.complementar);
  const larguraEsq = colunas.reduce((t, c) => t + c.largura, 0);
  const estilo = { "--qg-esq": `${larguraEsq}px`, "--qg-esq-colunas": colunas.map((c) => `${c.largura}px`).join(" "), "--qg-total": `${larguraEsq + cal.largura}px` } as CSSProperties;
  const trilho = (altura: number, conteudo: ReactNode) => <div className="qg-trilho" style={{ width: cal.largura, ...cal.fundo, minHeight: altura }}>{conteudo}</div>;
  const alternar = (id: number) => setFechados((atual) => { const novo = new Set(atual); if (novo.has(id)) novo.delete(id); else novo.add(id); return novo; });
  const totalEtapas = projetos.reduce((t, p) => t + p.etapas.length, 0);

  const linhaProjeto = (projeto: ProjetoFiltrado) => {
    const aberto = !fechados.has(projeto.id);
    const periodo = periodoProjeto(projeto);
    const situacao = situacaoProjeto(projeto, hoje);
    const concluidas = projeto.etapas.filter((e) => e.status === "Concluído").length;
    const nomes = [...new Set(projeto.etapas.flatMap((e) => e.responsaveis))];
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
      <div key={`p${projeto.id}`} className="qg-linha qg-linha--contrato" style={{ "--qg-altura": "46px" } as CSSProperties} onClick={() => alternar(projeto.id)} role="button" aria-expanded={aberto}>
        <div className="qg-esq">{colunas.map(celula)}</div>
        {trilho(46, <>
          {fim > ini && <span className="qg-periodo-contrato" style={{ left: ini * cal.dw, width: (fim - ini) * cal.dw }} />}
          {projeto.etapas.map((etapa, i) => <BarraEtapa key={i} etapa={etapa} geo={cal.geo} hoje={hoje} rotulo="" topo={14} dica={dicaEtapa(projeto, etapa, hoje)} />)}
        </>)}
      </div>
    );
  };

  const linhaEtapa = (projeto: ProjetoFiltrado, etapa: Etapa, posicao: number) => {
    const indice = projeto.indices[posicao];
    const alertas = alertasEtapa(PROJETOS.find((p) => p.id === projeto.id) ?? projeto, indice);
    const situacao = situacaoEtapa(etapa, hoje);
    const celula = (c: Coluna) => {
      switch (c.id) {
        case "projeto": return (
          <div key="projeto" className="qg-obra" title={dicaEtapa(projeto, etapa, hoje)}>
            <span className="qp-posicao">{visao === "lista" ? projeto.id : `${projeto.id}.${indice + 1}`}</span>
            <div className="qg-obra-textos">
              <span className="qg-lote">{etapa.etapa}</span>
              <span className="qg-contrato gp-sub">{visao === "lista" ? projeto.nome : etapa.comoFazer}</span>
            </div>
            {alertas.length > 0 && <WarningAmberRounded className="qp-alerta" titleAccess={`Datas a conferir no Excel: ${alertas.join(" ")}`} />}
          </div>
        );
        case "responsavel": return <span key={c.id} className="qg-texto" title={etapa.responsaveis.join(" + ")}>{etapa.responsaveis.join(" + ")}</span>;
        case "situacao": return <span key={c.id} className="qg-status" title={`Status no Excel: ${etapa.status}`}><Etiqueta situacao={situacao} /></span>;
        case "inicio": return <span key={c.id} className="qg-numero">{textoData(etapa.inicio)}</span>;
        case "prazo": return <span key={c.id} className={`qg-numero ${situacao === "atrasada" ? "qp-negativo" : ""}`}>{textoData(etapa.prazo)}</span>;
        case "dias": return <span key={c.id} className="qg-numero">{diasEtapa(etapa) ?? "—"}</span>;
      }
    };
    return (
      <div key={`e${projeto.id}-${indice}`} className={`qg-linha ${visao === "projetos" ? "qg-linha--filho" : ""}`} style={{ "--qg-altura": "44px" } as CSSProperties}>
        <div className="qg-esq gp-esq-etapa">{colunas.map(celula)}</div>
        {trilho(44, <BarraEtapa etapa={etapa} geo={cal.geo} hoje={hoje} rotulo={etapa.etapa} topo={12} dica={dicaEtapa(projeto, etapa, hoje)} />)}
      </div>
    );
  };

  const linhas: ReactNode[] = [];
  OBJETIVOS.forEach((objetivo) => {
    const doObjetivo = projetos.filter((p) => p.objetivo === objetivo.numero);
    if (!doObjetivo.length) return;
    linhas.push(<div key={`o${objetivo.numero}`} className="qg-grupo qg-grupo--etapa"><span>Objetivo {objetivo.numero} · {objetivo.titulo}</span></div>);
    doObjetivo.forEach((projeto) => {
      if (visao === "projetos") linhas.push(linhaProjeto(projeto));
      if (visao === "lista" || !fechados.has(projeto.id)) projeto.etapas.forEach((etapa, i) => linhas.push(linhaEtapa(projeto, etapa, i)));
    });
  });

  return (
    <div className="co-contract-sections">
      <section>
        <header className="co-section-heading">
          <h2>Plano de ação ({plural(projetos.length, "projeto", "projetos")} · {plural(totalEtapas, "etapa", "etapas")})</h2>
          {visao === "projetos" && <>
            <button type="button" className="co-button co-button--secondary gp-empurra" onClick={() => setFechados(new Set())}>Abrir todos</button>
            <button type="button" className="co-button co-button--secondary" onClick={() => setFechados(new Set(projetos.map((p) => p.id)))}>Fechar todos</button>
          </>}
          <div className={`co-view-switch ${visao === "lista" ? "gp-empurra" : ""}`} aria-label="Visualização">
            <button type="button" className={visao === "projetos" ? "is-active" : ""} aria-pressed={visao === "projetos"} onClick={() => setVisao("projetos")}>Projetos</button>
            <button type="button" className={visao === "lista" ? "is-active" : ""} aria-pressed={visao === "lista"} onClick={() => setVisao("lista")}>Lista corrida</button>
          </div>
          <SeletorZoom zoom={cal.zoom} onZoom={setZoom} onHoje={() => setCentro((n) => n + 1)} />
        </header>
        <section className={`qg qg--${cal.zoom} gp-grade`} aria-label="Cronograma dos projetos" style={estilo}>
          <div className="qg-rolagem" ref={cal.rolagem}>
            <div className="qg-cab">
              <div className="qg-esq qg-esq--cab">
                {colunas.map((c) => <span key={c.id} className="qg-cab-coluna qp-cab-coluna">{c.rotulo}</span>)}
                <button type="button" className="qg-encolher" title={completo ? "Ocultar Responsável, Início, Prazo e Dias" : "Mostrar todas as colunas"} aria-label={completo ? "Ocultar colunas complementares" : "Mostrar colunas complementares"} onClick={() => setCompleto((a) => !a)}>
                  {completo ? <ChevronLeftRounded fontSize="inherit" /> : <ChevronRightRounded fontSize="inherit" />}
                </button>
              </div>
              <CabecalhoCalendario geo={cal.geo} zoom={cal.zoom} hoje={cal.hoje} />
            </div>
            {linhas.length ? linhas : <p className="qg-vazio">Nenhuma etapa para os filtros selecionados.</p>}
          </div>
        </section>
        <Legenda />
      </section>
    </div>
  );
}

function Legenda() {
  return (
    <footer className="qp-legenda">
      {SITUACOES.map((s) => <span key={s}><i style={{ background: CORES_SITUACAO[s].forte }} />{ROTULO_SITUACAO[s]}</span>)}
      <span><i className="gp-legenda-marco" />Só com prazo (marco)</span>
      <span><WarningAmberRounded fontSize="inherit" className="gp-legenda-alerta" />Datas a conferir no Excel</span>
    </footer>
  );
}

/** Aba Responsáveis (como a aba Mestres): uma linha por pessoa, com as etapas dela em faixas quando se sobrepõem. */
function GradeResponsaveis({ projetos, hoje, intervalo, nomes }: { projetos: ProjetoFiltrado[]; hoje: string; intervalo: { inicio: string; fim: string }; nomes: string[] }) {
  const [zoom, setZoom] = useState<ZoomCalendario>("week");
  const [centro, setCentro] = useState(0);
  const cal = useCalendario(zoom, centro, intervalo);
  const colunas = [{ id: "nome", rotulo: "Responsável", largura: 170 }, { id: "etapas", rotulo: "Etapas", largura: 70 }, { id: "andamento", rotulo: "Em andamento", largura: 104 }, { id: "vencidas", rotulo: "Prazo vencido", largura: 104 }];
  const larguraEsq = colunas.reduce((t, c) => t + c.largura, 0);
  const estilo = { "--qg-esq": `${larguraEsq}px`, "--qg-esq-colunas": colunas.map((c) => `${c.largura}px`).join(" "), "--qg-total": `${larguraEsq + cal.largura}px` } as CSSProperties;
  const chaves = nomes.map(normalizeMestreKey);
  const pessoas = nomes.flatMap((nome) => {
    const etapas = projetos.flatMap((projeto) => projeto.etapas.filter((e) => e.responsaveis.includes(nome)).map((etapa) => ({ projeto, etapa })));
    if (!etapas.length) return [];
    const comData = etapas.flatMap(({ projeto, etapa }) => (ehData(etapa.prazo) && (!ehData(etapa.inicio) || etapa.inicio <= etapa.prazo) ? [{ projeto, etapa, inicio: ehData(etapa.inicio) ? etapa.inicio : etapa.prazo, fim: etapa.prazo }] : []));
    const situacoes = etapas.map(({ etapa }) => situacaoEtapa(etapa, hoje));
    return [{ nome, etapas, barras: faixas(comData), andamento: situacoes.filter((s) => s === "andamento").length, vencidas: situacoes.filter((s) => s === "atrasada").length }];
  });

  return (
    <div className="co-contract-sections">
      <section>
        <header className="co-section-heading">
          <h2>Responsáveis ({pessoas.length})</h2>
          <span className="gp-empurra" />
          <SeletorZoom zoom={cal.zoom} onZoom={setZoom} onHoje={() => setCentro((n) => n + 1)} />
        </header>
        <section className={`qg qg--${cal.zoom} qm gp-grade`} aria-label="Etapas por responsável" style={estilo}>
          <div className="qg-rolagem" ref={cal.rolagem}>
            <div className="qg-cab">
              <div className="qg-esq qg-esq--cab">{colunas.map((c) => <span key={c.id} className="qg-cab-coluna qp-cab-coluna">{c.rotulo}</span>)}</div>
              <CabecalhoCalendario geo={cal.geo} zoom={cal.zoom} hoje={cal.hoje} />
            </div>
            {pessoas.length ? pessoas.map((pessoa) => {
              const altura = Math.max(44, (Math.max(0, ...pessoa.barras.map((b) => b.faixa)) + 1) * 26 + 12);
              const cor = getMestreColor(normalizeMestreKey(pessoa.nome), chaves);
              return (
                <div key={pessoa.nome} className="qg-linha" style={{ "--qg-altura": `${altura}px` } as CSSProperties}>
                  <div className="qg-esq">
                    <span className="qm-nome"><i style={{ background: cor.background }} />{pessoa.nome}</span>
                    <span className="qg-numero">{pessoa.etapas.length}</span>
                    <span className="qg-numero">{pessoa.andamento}</span>
                    <span className={`qg-numero ${pessoa.vencidas ? "qm-conflito-total" : ""}`}>{pessoa.vencidas}</span>
                  </div>
                  <div className="qg-trilho" style={{ width: cal.largura, ...cal.fundo, minHeight: altura }}>
                    {pessoa.barras.map((b) => <BarraEtapa key={`${b.projeto.id}-${b.etapa.etapa}`} etapa={b.etapa} geo={cal.geo} hoje={hoje} rotulo={`${b.projeto.id}. ${b.etapa.etapa}`} topo={6 + b.faixa * 26} dica={dicaEtapa(b.projeto, b.etapa, hoje)} />)}
                  </div>
                </div>
              );
            }) : <p className="qg-vazio">Nenhum responsável para os filtros selecionados.</p>}
          </div>
        </section>
        <Legenda />
      </section>
    </div>
  );
}

export default function GestaoProjetosPage() {
  const [aba, setAba] = useState<Aba>("cronograma");
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const hoje = todayCivil();
  const nomes = useMemo(() => responsaveis(PROJETOS), []);
  const intervalo = useMemo(() => intervaloCalendario(PROJETOS, hoje), [hoje]);
  // The counters count the stages of the other filters (search, Objetivo, Responsável), not of the chosen situations.
  const semSituacao = useMemo(() => filtrarProjetos(PROJETOS, { ...filtros, situacoes: [] }, hoje), [filtros, hoje]);
  const contagem = useMemo(() => contarSituacoes(semSituacao, hoje), [semSituacao, hoje]);
  const projetos = useMemo(() => filtrarProjetos(PROJETOS, filtros, hoje), [filtros, hoje]);
  const conferir = useMemo(() => PROJETOS.flatMap((p) => p.etapas.flatMap((e, i) => alertasEtapa(p, i).map((alerta) => ({ chave: `${p.id}.${i + 1}`, texto: `${p.id}.${i + 1} ${e.etapa}: ${alerta}` })))), []);

  return (
    <main className="co-page co-tema-mkii gp">
      <nav className="co-abas" aria-label="Seções de Projetos">
        {([["cronograma", "Cronograma"], ["responsaveis", "Responsáveis"]] as const).map(([valor, rotulo]) => (
          <button key={valor} type="button" className={aba === valor ? "is-active" : ""} aria-pressed={aba === valor} onClick={() => setAba(valor)}>{rotulo}</button>
        ))}
      </nav>
      <p className="qp-aviso gp-aviso" role="note"><InfoOutlined fontSize="small" /><span>Protótipo com o Plano de Ação do Excel <strong>Projetos e Ações Estratégicas (Desdobramento 23/11)</strong>: nada é gravado. A situação vem do Status do Excel e das datas de hoje.</span></p>
      {conferir.length > 0 && (
        <p className="qp-aviso" role="status"><WarningAmberRounded fontSize="small" /><strong>Datas a conferir no Excel:</strong> {conferir.map((c, i) => <span key={c.chave + i}>{i > 0 && " · "}{c.texto}</span>)}</p>
      )}
      <CartaoFiltros filtros={filtros} contagem={contagem} lista={nomes} onChange={setFiltros} />
      {aba === "cronograma"
        ? <GradeCronograma projetos={projetos} hoje={hoje} intervalo={intervalo} />
        : <GradeResponsaveis projetos={projetos} hoje={hoje} intervalo={intervalo} nomes={filtros.responsavel ? [filtros.responsavel] : nomes} />}
    </main>
  );
}
