import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import ViewListRounded from "@mui/icons-material/ViewListRounded";
import { Profiler, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  CalendarToggles,
  ToggleRow,
  type CalendarDisplayOptions,
} from "./components/CalendarToggles";
import { FiltersBar } from "./components/FiltersBar";
import { GanttGrid, type GanttGridProps, type SelecaoCalendario } from "./components/GanttGrid";
import { ContractTextTable, type ContractTextTableProps } from "./components/ContractTextTable";
import { ContractDetailsDrawer } from "./components/ContractDetailsDrawer";
import { MasterPalette } from "./components/MasterPalette";
import { PainelObra, type AbaPainelObra, type PainelObraEstado } from "./components/PainelObra";
import type { UltimaAlteracao } from "./domain/ultimaAlteracao";
import { WorkloadPanel } from "./components/WorkloadPanel";
import type { AlocacaoFirestore } from "./data/cronogramaFirestore";
import {
  nextMestreColor,
  type MestreFirestore,
} from "./data/mestresFirestore";
import { applyContratosChanges } from "./data/source/obrasV2CronogramaDataSource";
import {
  allMasters,
  buildWorkloads,
  calculateIndicators,
  filterObras,
} from "./domain/cronograma";
import { getDirectMasterDropInterval } from "./domain/dropPlanning";
import { planPrioridadeMove } from "./domain/prioridade";
import {
  desmarcarNaoTrabalhado,
  normalizarNaoTrabalhados,
  juntarSeguidos,
  NT_ARRASTE,
  planoMarcarNT,
  type NaoTrabalhado,
  type PlanoNT,
} from "./domain/naoTrabalhados";
import { FONTES_FIRESTORE } from "./data/fontesFirestore";
import { apoiosPorOrigem } from "./domain/apoio";
import { GravarStatusLoteContext, type FontesCronograma } from "./data/fontesCronograma";
import {
  dropUndoFor,
  isEditableTarget,
  planUndoAll,
  pushUndo,
  type AlocacaoUndoSnapshot,
  type UndoEntry,
} from "./domain/undoStack";
import { DEFAULT_CALENDAR_DISPLAY } from "./domain/calendarDisplay";
import { planningYears } from "./domain/calendarYears";
import { normalizeMestreKey, setPersistedMestreColors } from "./domain/mestres";
import {
  DEFAULT_WORK_SECTION_VIEWS,
  loadWorkSectionViews,
  persistWorkSectionViews,
  type WorkSectionViews,
} from "./domain/sectionViews";
import { loadTimelineZoom, persistTimelineZoom } from "./domain/zoomPreferences";
import type {
  CivilDate,
  ContratoCronograma,
  CronogramaFilters,
  ObraCronograma,
  ZoomCronograma,
} from "./domain/models";
import { contractPlanningRowFor } from "./data/source/obrasV2CronogramaAdapter";
import {
  sameObraExceptMasters,
  updateObraStatusByLoteId,
} from "./application/localPlanner";
import { calculatedEnd, janelaCalendario, todayCivil } from "./domain/temporal";
import { separarObrasPorSituacao } from "./domain/contractStatus";
import { useAuth } from "../../contexts/AuthContext";
import { editaArea, temCredencial } from "../../services/credenciais";
import { entraNoFriday } from "../friday-gestao-interna/acesso";
import {
  beginCronogramaPerf,
  collectCronogramaDom,
  countCronogramaRender,
  finishCronogramaPerf,
  markCronogramaPerf,
  measureCronogramaCompute,
  recordCronogramaProfiler,
  type CronogramaPerfMode,
} from "./debug/cronogramaPerf";
import "./styles/cronograma-obras.css";
import "./styles/tema.css";
import "./quadro/quadro.css";
import { carregarPrazos } from "../prazos-contratuais/data/prazosDataSource";
import { ligarBonequinho } from "./quadro/bonequinho";
import { QuadroGantt } from "./quadro/QuadroGantt";
import { QuadroLista } from "./quadro/QuadroLista";
import { QuadroMestres } from "./quadro/QuadroMestres";
import { QuadroPrazos } from "./quadro/QuadroPrazos";
import { SeletorColunas } from "./quadro/SeletorColunas";

const INITIAL_FILTERS: CronogramaFilters = {
  search: "",
  status: [],
  empresa: "",
  mestre: "",
};
type CronogramaViewTransition =
  | "obras"
  | "mestres"
  | "contratos"
  | "lista"
  | "dias"
  | "semanas"
  | null;

type VisualizationPopoverPosition = {
  top: number;
  left?: number;
  right?: number;
};

const VIEW_TRANSITION_MESSAGES: Record<
  Exclude<CronogramaViewTransition, null>,
  string
> = {
  obras: "Carregando visão de Obras…",
  mestres: "Carregando visão de Mestres…",
  contratos: "Organizando por contratos…",
  lista: "Preparando lista corrida…",
  dias: "Preparando calendário diário…",
  semanas: "Preparando calendário semanal…",
};
function CronogramaProfiler({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  if (!import.meta.env.DEV) return children;
  return (
    <Profiler
      id={id}
      onRender={(profilerId, phase, actualDuration, baseDuration, startTime, commitTime) =>
        recordCronogramaProfiler(
          profilerId,
          phase,
          actualDuration,
          baseDuration,
          startTime,
          commitTime,
        )
      }
    >
      {children}
    </Profiler>
  );
}
let lastHydratedObras: ObraCronograma[] = [];

function sameMasters(
  left: readonly ObraCronograma["mestresPlanejados"][number][],
  right: readonly ObraCronograma["mestresPlanejados"][number][],
) {
  return (
    left.length === right.length &&
    left.every(
      (item, index) =>
        item.localId === right[index].localId &&
        item.mestreId === right[index].mestreId &&
        item.mestreKey === right[index].mestreKey &&
        item.nome === right[index].nome &&
        item.inicio === right[index].inicio &&
        item.tempoPlanejado === right[index].tempoPlanejado &&
        JSON.stringify(item.naoTrabalhados ?? null) ===
          JSON.stringify(right[index].naoTrabalhados ?? null),
    )
  );
}

function hydrateFirestoreAlocacoes(
  contratos: readonly ContratoCronograma[],
  mestres: readonly MestreFirestore[],
  alocacoes: readonly AlocacaoFirestore[],
  previous: readonly ObraCronograma[] = lastHydratedObras,
): ObraCronograma[] {
  const mestreById = new Map(mestres.map((mestre) => [mestre.id, mestre]));
  const eligible = new Set(contratos.map((contrato) => contrato.id));
  const visible = alocacoes.filter((alocacao) =>
    eligible.has(alocacao.contratoId),
  );
  const directContracts = new Set(
    visible
      .filter((alocacao) => !alocacao.obraId)
      .map((alocacao) => alocacao.contratoId),
  );
  const obras = contratos.flatMap((contrato) =>
    contrato.obras.some((obra) => obra.targetType === "contrato") ||
    !directContracts.has(contrato.id)
      ? contrato.obras
      : [...contrato.obras, contractPlanningRowFor(contrato)],
  );
  const byTarget = new Map<string, AlocacaoFirestore[]>();
  visible.forEach((alocacao) => {
    const target = alocacao.obraId ?? `contrato:${alocacao.contratoId}`;
    byTarget.set(target, [...(byTarget.get(target) ?? []), alocacao]);
  });
  const previousById = new Map(previous.map((obra) => [obra.id, obra]));
  const hydrated = obras.map((obra) => {
    const mestresPlanejados = (byTarget.get(obra.id) ?? []).flatMap(
      (alocacao) => {
        const mestre = mestreById.get(alocacao.mestreId);
        return mestre
          ? [
              {
                localId: alocacao.id,
                mestreId: alocacao.mestreId,
                mestreKey: normalizeMestreKey(mestre.nome),
                nome: mestre.nome,
                inicio: alocacao.inicio,
                tempoPlanejado: alocacao.tempoPlanejado,
                ...(alocacao.naoTrabalhados
                  ? { naoTrabalhados: alocacao.naoTrabalhados }
                  : {}),
                ...(alocacao.apoio ? { apoio: alocacao.apoio } : {}),
              },
            ]
          : [];
      },
    );
    const prior = previousById.get(obra.id);
    // Reuse only when the obras-v2 data of the LOTE did not change either.
    return prior &&
      sameObraExceptMasters(prior, obra) &&
      sameMasters(prior.mestresPlanejados, mestresPlanejados)
      ? prior
      : { ...obra, mestresPlanejados };
  });
  lastHydratedObras = hydrated;
  return hydrated;
}

function withResizeDrafts(
  obras: readonly ObraCronograma[],
  drafts: Map<
    string,
    Pick<
      ObraCronograma["mestresPlanejados"][number],
      "inicio" | "tempoPlanejado" | "naoTrabalhados"
    >
  >,
): ObraCronograma[] {
  return obras.map((obra) => {
    let changed = false;
    const mestresPlanejados = obra.mestresPlanejados.map((mestre) => {
      const draft = drafts.get(mestre.localId);
      if (!draft) return mestre;
      if (
        draft.inicio === mestre.inicio &&
        draft.tempoPlanejado === mestre.tempoPlanejado &&
        JSON.stringify(draft.naoTrabalhados ?? null) ===
          JSON.stringify(mestre.naoTrabalhados ?? null)
      ) {
        drafts.delete(mestre.localId);
        return mestre;
      }
      changed = true;
      return { ...mestre, ...draft };
    });
    return changed ? { ...obra, mestresPlanejados } : obra;
  });
}

function undoSnapshot(alocacao: AlocacaoFirestore): AlocacaoUndoSnapshot {
  return {
    id: alocacao.id,
    ...(alocacao.obraId ? { obraId: alocacao.obraId } : {}),
    contratoId: alocacao.contratoId,
    mestreId: alocacao.mestreId,
    inicio: alocacao.inicio,
    tempoPlanejado: alocacao.tempoPlanejado,
    ...(alocacao.naoTrabalhados
      ? { naoTrabalhados: alocacao.naoTrabalhados }
      : {}),
    ...(alocacao.apoio ? { apoio: alocacao.apoio } : {}),
  };
}

const mesmoNT = (
  a: readonly NaoTrabalhado[] | undefined,
  b: readonly NaoTrabalhado[] | undefined,
) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function withOptimisticAlocacao(
  obras: readonly ObraCronograma[],
  alocacao: AlocacaoFirestore,
  mestre: MestreFirestore,
): ObraCronograma[] {
  const targetId = alocacao.obraId ?? `contrato:${alocacao.contratoId}`;
  return obras.map((obra) => {
    if (
      obra.id !== targetId ||
      obra.mestresPlanejados.some((item) => item.localId === alocacao.id)
    )
      return obra;
    return {
      ...obra,
      mestresPlanejados: [
        ...obra.mestresPlanejados,
        {
          localId: alocacao.id,
          mestreId: alocacao.mestreId,
          mestreKey: normalizeMestreKey(mestre.nome),
          nome: mestre.nome,
          inicio: alocacao.inicio,
          tempoPlanejado: alocacao.tempoPlanejado,
          ...(alocacao.naoTrabalhados ? { naoTrabalhados: alocacao.naoTrabalhados } : {}),
          ...(alocacao.apoio ? { apoio: alocacao.apoio } : {}),
        },
      ],
    };
  });
}

type CronogramaObrasViewProps = {
  /** De onde lê e para onde grava; padrão: o Firestore de produção. */
  fontes?: FontesCronograma;
  /** Dados fictícios (/testes): qualquer um que entra pode editar, porque nada é salvo. */
  edicaoLiberada?: boolean;
  /** Identidade visual: "mkii" na produção (styles/tema.css); "mki" no /testes/mki. */
  tema?: "mki" | "mkii";
  /** Grade de "Obra iniciada": QuadroGantt na produção; padrão (layout anterior, /testes/mki): GanttGrid. */
  gradeIniciadas?: ComponentType<GanttGridProps>;
  /** Listas de "Obra não iniciada" e "Obra finalizada": QuadroLista na produção; padrão: ContractTextTable. */
  tabelaSecoes?: ComponentType<ContractTextTableProps>;
  /** Grade da visão Mestres: QuadroMestres na produção; padrão: GanttGrid. */
  gradeMestres?: ComponentType<GanttGridProps>;
  /**
   * Layout em abas (produção): Cronograma | Mestres | Prazos Contratuais no topo, no lugar da barra de
   * indicadores; Visualização ao lado de Dias/Semanas, com "Nome do mestre" dentro. `prazos` é o conteúdo da aba.
   * Na aba Mestres não há filtro de Status, paleta de mestres nem a tabela "Carga dos Mestres", e a carga dos mestres
   * ignora o Status. `filtrosCronograma` entra no cartão de filtros da aba Cronograma (ex.: "Colunas").
   */
  abas?: { prazos: ReactNode; filtrosCronograma?: ReactNode };
};

export function CronogramaObrasView({
  fontes = FONTES_FIRESTORE,
  edicaoLiberada = false,
  tema,
  gradeIniciadas: GradeIniciadas = GanttGrid,
  tabelaSecoes: TabelaSecoes = ContractTextTable,
  gradeMestres: GradeMestres = GanttGrid,
  abas,
}: CronogramaObrasViewProps) {
  countCronogramaRender("CronogramaObrasPage");
  const {
    contratos: source,
    mestres: mestresSource,
    alocacoes: alocacoesSource,
    gravarPrioridadeLote,
  } = fontes;
  const { currentUser, authorizationLoading, authorizationProfile } = useAuth();
  // Área Engenharia em "ver": o cronograma só mostra (sem arrastar, redimensionar, priorizar, criar mestre nem editar).
  const podeEditar =
    edicaoLiberada || editaArea(authorizationProfile, "engenharia");
  const [view, setView] = useState<"obras" | "mestres" | "prazos">("obras");
  const [sectionViews, setSectionViews] = useState<WorkSectionViews>(
    DEFAULT_WORK_SECTION_VIEWS,
  );
  const [sectionViewsOpen, setSectionViewsOpen] = useState(false);
  const visualizationTriggerRef = useRef<HTMLButtonElement>(null);
  const visualizationPopoverRef = useRef<HTMLDivElement>(null);
  const [visualizationPopoverPosition, setVisualizationPopoverPosition] =
    useState<VisualizationPopoverPosition | null>(null);
  const [sectionViewsUid, setSectionViewsUid] = useState<string | null>(null);
  const [zoomUid, setZoomUid] = useState<string | null>(null);
  const [sectionTransitionLabel, setSectionTransitionLabel] = useState<string | null>(null);
  const [textSectionsExpanded, setTextSectionsExpanded] = useState({
    notStarted: true,
    finished: true,
  });
  const [zoom, setZoomState] = useState<ZoomCronograma>("week");
  const [viewTransition, setViewTransition] =
    useState<CronogramaViewTransition>(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [display, setDisplay] = useState<CalendarDisplayOptions>(
    DEFAULT_CALENDAR_DISPLAY,
  );
  const [centerRequest, setCenterRequest] = useState(1);
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const [obras, setObras] = useState<ObraCronograma[]>([]);
  const [contratos, setContratos] = useState<ContratoCronograma[]>([]);
  const [contractDetails, setContractDetails] =
    useState<ContratoCronograma | null>(null);
  const confirmedObras = useRef<ObraCronograma[]>([]);
  const contratosRef = useRef<ContratoCronograma[]>([]);
  const contratosPorId = useRef(new Map<string, ContratoCronograma>());
  // Kept only until the obras-v2 snapshot shows the status the Function confirmed (key: contrato/LOTE).
  const pendingLoteStatuses = useRef(new Map<string, { contratoId: string; loteId: string; status: string }>());
  const mestresRef = useRef<MestreFirestore[]>([]);
  const alocacoesRef = useRef<AlocacaoFirestore[]>([]);
  // Last editor of each allocation (2026-12-07), shown on the periods of the LOTE panel.
  const [ultimasAlteracoes, setUltimasAlteracoes] = useState<ReadonlyMap<string, UltimaAlteracao>>(new Map());
  const resizeDrafts = useRef(
    new Map<
      string,
      { inicio: string; tempoPlanejado: number; naoTrabalhados?: NaoTrabalhado[] }
    >(),
  );
  // Ctrl+Z: only this tab's own calendar actions; a reload clears it.
  const undoStack = useRef<UndoEntry[]>([]);
  const viewTransitionRef = useRef<CronogramaViewTransition>(null);
  const transitionAppliedRef = useRef(false);
  const scheduleContentRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [mestres, setMestres] = useState<MestreFirestore[]>([]);
  // The LOTE panel (tabs Obra | Planejamento | Mestres); on Mestres, localId is the clicked period, the one Del removes.
  const [painel, setPainel] = useState<PainelObraEstado | null>(null);
  const abrirPainel = (obraId: string, aba: AbaPainelObra) => setPainel({ obraId, aba, mestreKey: null, localId: null });
  const selectedId = painel?.obraId ?? null;
  const [draggingMaster, setDraggingMaster] = useState<string | null>(null);
  const [addingMaster, setMasterDialog] = useState(false);
  const [newMasterName, setNewMasterName] = useState("");
  const [newMasterError, setNewMasterError] = useState<string | null>(null);
  const [savingMaster, setSavingMaster] = useState(false);
  useEffect(() => {
    if (!currentUser?.uid || typeof window === "undefined") {
      setSectionViewsUid(null);
      setSectionViews(DEFAULT_WORK_SECTION_VIEWS);
      return;
    }
    setSectionViews(loadWorkSectionViews(currentUser.uid, window.localStorage));
    setSectionViewsUid(currentUser.uid);
  }, [currentUser?.uid]);
  useEffect(() => {
    if (
      !currentUser?.uid ||
      sectionViewsUid !== currentUser.uid ||
      typeof window === "undefined"
    )
      return;
    persistWorkSectionViews(currentUser.uid, sectionViews, window.localStorage);
  }, [currentUser?.uid, sectionViews, sectionViewsUid]);
  useEffect(() => {
    if (!currentUser?.uid || typeof window === "undefined") {
      setZoomUid(null);
      return;
    }
    setZoomState(loadTimelineZoom(currentUser.uid, window.localStorage, "week"));
    setZoomUid(currentUser.uid);
  }, [currentUser?.uid]);
  useEffect(() => {
    if (!sectionViewsOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      const clickedTrigger = visualizationTriggerRef.current?.contains(target);
      const clickedPopover = visualizationPopoverRef.current?.contains(target);
      if (!clickedTrigger && !clickedPopover)
        setSectionViewsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSectionViewsOpen(false);
    };
    window.addEventListener("pointerdown", closeOnOutsidePointer);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutsidePointer);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [sectionViewsOpen]);
  useEffect(() => {
    if (!sectionViewsOpen) {
      setVisualizationPopoverPosition(null);
      return;
    }
    const updatePosition = () => {
      const trigger = visualizationTriggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const alignRight = rect.left + 430 > window.innerWidth - 8;
      setVisualizationPopoverPosition(
        alignRight
          ? { top: rect.bottom + 7, right: Math.max(8, window.innerWidth - rect.right) }
          : { top: rect.bottom + 7, left: Math.max(8, rect.left) },
      );
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [sectionViewsOpen]);
  useEffect(() => {
    let alive = true;
    let receivedInitialSnapshot = false;
    const refreshObras = () => {
      confirmedObras.current = hydrateFirestoreAlocacoes(
        contratosRef.current,
        mestresRef.current,
        alocacoesRef.current,
      );
      setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
    };
    const unsubscribeObras = source.subscribe(
      (changes) => {
        if (!alive) return;
        const diagnostics = changes.flatMap((change) => change.diagnostics);
        const guarded = changes.map((change) => {
          if (!change.contrato) return change;
          let contrato = change.contrato;
          pendingLoteStatuses.current.forEach(({ contratoId, loteId, status }, key) => {
            if (contratoId !== contrato.id) return;
            const projected = contrato.obras.find(
              (obra) => obra.loteId === loteId,
            );
            if (!projected) return;
            if (projected.status === status)
              pendingLoteStatuses.current.delete(key);
            else
              contrato = {
                ...contrato,
                obras: updateObraStatusByLoteId(
                  contrato.obras,
                  contratoId,
                  loteId,
                  status,
                ),
              };
          });
          return { ...change, contrato };
        });
        contratosPorId.current = applyContratosChanges(
          contratosPorId.current,
          guarded,
        );
        const nextContracts = [...contratosPorId.current.values()].sort(
          (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
        );
        contratosRef.current = nextContracts;
        setContratos(nextContracts);
        refreshObras();
        setError(diagnostics.join(" ") || null);
        if (!receivedInitialSnapshot) {
          receivedInitialSnapshot = true;
          setLoading(false);
        }
      },
      (cause) => {
        if (!alive) return;
        console.error("CronoObra realtime listener unavailable.", cause);
        setWriteError(
          "A atualização em tempo real está indisponível; recarregue a página.",
        );
        if (!receivedInitialSnapshot) setLoading(false);
      },
    );
    const unsubscribeAlocacoes = alocacoesSource.subscribeAlocacoes(
      (alocacoes) => {
        if (!alive) return;
        alocacoesRef.current = alocacoes;
        setUltimasAlteracoes(new Map(alocacoes.map((alocacao) => [alocacao.id, { nome: alocacao.atualizadoPorNome ?? null, em: alocacao.atualizadoEm ?? null }])));
        refreshObras();
      },
      (cause) => {
        if (alive)
          setWriteError(
            `Falha ao acompanhar alocações no Firestore: ${cause.message}`,
          );
      },
    );
    void mestresSource
      .carregar()
      .then((catalogo) => {
        if (!alive) return;
        mestresRef.current = catalogo.mestres;
        setMestres(catalogo.mestres);
        setPersistedMestreColors(catalogo.mestres);
        refreshObras();
      })
      .catch((cause: unknown) => {
        if (alive)
          setError(
            `Falha ao ler mestres homologados: ${cause instanceof Error ? cause.message : String(cause)}`,
          );
      });
    return () => {
      alive = false;
      unsubscribeObras();
      unsubscribeAlocacoes();
    };
  }, [source, mestresSource, alocacoesSource]);
  // Who is editing: every allocation created or changed records them as the last editor.
  useEffect(() => {
    const valido = currentUser && authorizationProfile?.exists && authorizationProfile.id === currentUser.uid;
    alocacoesSource.definirEditor?.(valido ? { uid: currentUser.uid, nome: authorizationProfile.nome ?? currentUser.displayName ?? currentUser.email ?? "" } : null);
  }, [alocacoesSource, currentUser, authorizationProfile]);
  const contractMap = useMemo(
    () => new Map(contratos.map((contrato) => [contrato.id, contrato])),
    [contratos],
  );
  const masters = useMemo(
    () =>
      allMasters(
        obras,
        mestres.map((mestre) => mestre.nome),
      ),
    [obras, mestres],
  );
  // The calendar (from Oct/26 to 2 months ahead, 2026-11-30): the grids, the Mestres load and the indicators use it.
  const janela = useMemo(() => janelaCalendario(), []);
  const filtered = useMemo(() => filterObras(obras, filters, janela), [obras, filters, janela]);
  // The administrative index must not hide a contract merely because it has no
  // valid period yet (the synthetic "Analisar Contrato" row is still useful), nor
  // a work planned before the calendar: the section lists ignore the period.
  const obrasDasSecoes = useMemo(
    () =>
      filters.search ||
      filters.status.length ||
      filters.empresa ||
      filters.mestre
        ? filterObras(obras, filters, null)
        : obras,
    [filters, obras],
  );
  const obrasPorSituacao = useMemo(
    () => measureCronogramaCompute("separarObrasPorSituacao", () => separarObrasPorSituacao(obrasDasSecoes)),
    [obrasDasSecoes],
  );
  const contratosPorSituacao = useMemo(
    () => ({
      iniciada: new Set(
        obrasPorSituacao.iniciada.map((obra) => obra.contratoId),
      ).size,
      "nao-iniciada": new Set(
        obrasPorSituacao["nao-iniciada"].map((obra) => obra.contratoId),
      ).size,
      finalizada: new Set(
        obrasPorSituacao.finalizada.map((obra) => obra.contratoId),
      ).size,
    }),
    [obrasPorSituacao],
  );
  // Tabs layout (/testes): the Mestres tab has no Status filter, so its load ignores the Status chosen in Cronograma.
  const obrasMestres = useMemo(() => (abas ? filterObras(obras, { ...filters, status: [] }, janela) : filtered), [abas, obras, filters, filtered, janela]);
  // The /testes/mki grid (no tabs) still draws the load of 2026, day by day.
  const workloads = useMemo(() => measureCronogramaCompute("buildWorkloads", () => buildWorkloads(obrasMestres, abas ? janela : undefined)), [obrasMestres, abas, janela]);
  const indicators = useMemo(() => calculateIndicators(filtered, abas ? janela : undefined), [filtered, abas, janela]);
  const timelineYears = useRef<number[]>([]);
  const years = useMemo(() => {
    const next = measureCronogramaCompute("planningYears", () => planningYears(obras, Number(todayCivil().slice(0, 4))));
    if (
      timelineYears.current.length === next.length &&
      timelineYears.current.every((year, index) => year === next[index])
    )
      return timelineYears.current;
    timelineYears.current = next;
    return next;
  }, [obras]);

  const isViewTransitioning = viewTransition !== null;
  useEffect(() => {
    if (transitionAppliedRef.current) markCronogramaPerf("reactCommit");
  }, [view, sectionViews, zoom]);
  const runViewTransition = (
    kind: Exclude<CronogramaViewTransition, null>,
    from: CronogramaPerfMode,
    apply: () => void,
  ) => {
    if (viewTransitionRef.current) return;
    beginCronogramaPerf(from, kind);
    viewTransitionRef.current = kind;
    setViewTransition(kind);
    markCronogramaPerf("overlayRequested");
    requestAnimationFrame(() => {
      markCronogramaPerf("overlayFrame1");
      requestAnimationFrame(() => {
        markCronogramaPerf("overlayFrame2");
        transitionAppliedRef.current = true;
        apply();
        markCronogramaPerf("stateApplied");
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            markCronogramaPerf("nextPaint");
            collectCronogramaDom(scheduleContentRef.current);
            viewTransitionRef.current = null;
            transitionAppliedRef.current = false;
            setSectionTransitionLabel(null);
            setViewTransition(null);
            finishCronogramaPerf();
          });
        });
      });
    });
  };
  const changeZoom = (next: ZoomCronograma) => {
    if (next === zoom) {
      setCenterRequest((request) => request + 1);
      return;
    }
    runViewTransition(next === "day" ? "dias" : "semanas", zoom === "day" ? "dias" : "semanas", () => {
      setZoomState(next);
      setCenterRequest((request) => request + 1);
      if (currentUser?.uid && zoomUid === currentUser.uid && typeof window !== "undefined")
        persistTimelineZoom(currentUser.uid, next, window.localStorage);
    });
  };
  const changeView = (next: "obras" | "mestres" | "prazos") => {
    if (next === view) return;
    // Prazos Contratuais (tab, /testes) has no loading transition of its own.
    if (next === "prazos" || view === "prazos") {
      setView(next);
      return;
    }
    runViewTransition(next, view, () => setView(next));
  };
  const changeSectionView = (
    section: keyof WorkSectionViews,
    next: WorkSectionViews[keyof WorkSectionViews],
  ) => {
    if (isViewTransitioning || next === sectionViews[section]) return;
    const labels = {
      started: "Obra iniciada",
      notStarted: "Obra não iniciada",
      finished: "Obra finalizada",
    } as const;
    const from = sectionViews[section] === "contracts" ? "contratos" : "lista";
    const to = next === "contracts" ? "contratos" : "lista";
    setSectionTransitionLabel(`Atualizando ${labels[section]}…`);
    runViewTransition(to, from, () =>
      setSectionViews((current) => ({ ...current, [section]: next })),
    );
  };
  const mestreIdFor = (nome: string) =>
    mestres.find((mestre) => mestre.nome === nome)?.id;
  const criadorAtual = () => {
    if (authorizationLoading)
      throw new Error(
        "A identidade do funcionário autenticado ainda está sendo verificada.",
      );
    if (
      !currentUser ||
      !authorizationProfile?.exists ||
      authorizationProfile.id !== currentUser.uid
    )
      throw new Error(
        "Não foi possível identificar um funcionário válido para registrar a autoria da alocação.",
      );
    return authorizationProfile.id;
  };
  const persistObra = async (next: ObraCronograma) => {
    const current = obras.find((obra) => obra.id === next.id);
    if (!current || !next.contratoId) return;
    setWriteError(null);
    try {
      const existing = new Map(
        current.mestresPlanejados.map((item) => [item.localId, item]),
      );
      const nextIds = new Set(
        next.mestresPlanejados.map((item) => item.localId),
      );
      await Promise.all(
        [...existing.keys()]
          .filter((id) => !nextIds.has(id))
          .map((id) => alocacoesSource.deleteAlocacao(id)),
      );
      for (const item of next.mestresPlanejados) {
        const previous = existing.get(item.localId);
        const mestreId = item.mestreId ?? mestreIdFor(item.nome);
        if (!mestreId)
          throw new Error(`Mestre inválido: ${item.nome || "não informado"}.`);
        if (!previous) {
          await alocacoesSource.createAlocacao({
            ...(next.targetType === "obra" ? { obraId: next.id } : {}),
            contratoId: next.contratoId,
            mestreId,
            inicio: item.inicio,
            tempoPlanejado: item.tempoPlanejado,
            criadoPorFuncionarioId: criadorAtual(),
          });
          continue;
        }
        const patch: {
          mestreId?: string;
          inicio?: string;
          tempoPlanejado?: number;
        } = {};
        if (mestreId !== previous.mestreId) patch.mestreId = mestreId;
        if (item.inicio !== previous.inicio) patch.inicio = item.inicio;
        if (item.tempoPlanejado !== previous.tempoPlanejado)
          patch.tempoPlanejado = item.tempoPlanejado;
        if (Object.keys(patch).length)
          await alocacoesSource.updateAlocacao(previous.localId, patch);
      }
    } catch (cause) {
      setWriteError(
        `A alteração não foi salva: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  };
  const save = (next: ObraCronograma) => {
    void persistObra(next);
  };
  const dropMaster = (
    obra: ObraCronograma,
    mestre: string,
    target: string,
    localId?: string,
  ) => {
    if (mestre === NT_ARRASTE) {
      setDraggingMaster(null);
      // NT marks one day on the mestre's bar under the pointer (or the only one covering that day).
      const noDia = obra.mestresPlanejados.filter(
        (item) =>
          !item.apoio &&
          target >= item.inicio &&
          target <= calculatedEnd(item.inicio, item.tempoPlanejado),
      );
      const alvo =
        noDia.find((item) => item.localId === localId) ??
        (noDia.length === 1 ? noDia[0] : null);
      if (!alvo) {
        setWriteError(
          noDia.length
            ? "Há mais de um mestre nesse dia: solte o NT sobre a barra do mestre."
            : "Solte o NT num dia dentro do período de um mestre.",
        );
        return;
      }
      aplicarPlanoNT(alvo.localId, planoMarcarNT(alvo, target));
      return;
    }
    if (zoom !== "year") {
      const interval = getDirectMasterDropInterval({
        obra,
        targetDate: target as CivilDate,
        hoje: todayCivil(),
      });
      const mestreRegistro = mestres.find((item) => item.nome === mestre);
      if (!obra.allocationAllowed) {
        setWriteError(
          "Este contrato não possui raw.inicio válido para criar uma alocação temporal.",
        );
        setDraggingMaster(null);
        return;
      }
      if (!interval || !mestreRegistro || !obra.contratoId) {
        setWriteError(
          "Não foi possível determinar o mestre, contrato ou período da alocação.",
        );
        setDraggingMaster(null);
        return;
      }
      try {
        const reference = alocacoesSource.createAlocacaoReference();
        const optimistic: AlocacaoFirestore = {
          id: reference.id,
          ...(obra.targetType === "obra" ? { obraId: obra.id } : {}),
          contratoId: obra.contratoId,
          mestreId: mestreRegistro.id,
          inicio: interval.inicio,
          tempoPlanejado: interval.tempoPlanejado,
          criadoPorFuncionarioId: criadorAtual(),
        };
        confirmedObras.current = withOptimisticAlocacao(
          confirmedObras.current,
          optimistic,
          mestreRegistro,
        );
        lastHydratedObras = confirmedObras.current;
        setObras(
          withResizeDrafts(confirmedObras.current, resizeDrafts.current),
        );
        setDraggingMaster(null);
        undoStack.current = pushUndo(undoStack.current, {
          kind: "create",
          mestreNome: mestreRegistro.nome,
          alocacao: undoSnapshot(optimistic),
        });
        void alocacoesSource
          .createAlocacao(optimistic, reference)
          .catch((cause: unknown) => {
            undoStack.current = dropUndoFor(undoStack.current, optimistic.id);
            confirmedObras.current = confirmedObras.current.map((item) =>
              item.mestresPlanejados.some(
                (master) => master.localId === optimistic.id,
              )
                ? {
                    ...item,
                    mestresPlanejados: item.mestresPlanejados.filter(
                      (master) => master.localId !== optimistic.id,
                    ),
                  }
                : item,
            );
            lastHydratedObras = confirmedObras.current;
            setObras(
              withResizeDrafts(confirmedObras.current, resizeDrafts.current),
            );
            setWriteError(
              `A alocação não foi salva: ${cause instanceof Error ? cause.message : String(cause)}`,
            );
          });
        return;
      } catch (cause) {
        setWriteError(cause instanceof Error ? cause.message : String(cause));
        setDraggingMaster(null);
        return;
      }
    }
    if (zoom === "year") return;
    const interval = getDirectMasterDropInterval({
      obra,
      targetDate: target as CivilDate,
      hoje: todayCivil(),
    });
    if (!obra.allocationAllowed) {
      setWriteError(
        "Este contrato não possui raw.inicio válido para criar uma alocação temporal.",
      );
    } else if (interval) {
      const mestreId = mestreIdFor(mestre);
      if (!mestreId || !obra.contratoId)
        setWriteError(
          "Não foi possível determinar o mestre ou contrato da alocação.",
        );
      else {
        try {
          void alocacoesSource
            .createAlocacao({
              ...(obra.targetType === "obra" ? { obraId: obra.id } : {}),
              contratoId: obra.contratoId,
              mestreId,
              inicio: interval.inicio,
              tempoPlanejado: interval.tempoPlanejado,
              criadoPorFuncionarioId: criadorAtual(),
            })
            .catch((cause: unknown) =>
              setWriteError(
                `A alocação não foi salva: ${cause instanceof Error ? cause.message : String(cause)}`,
              ),
            );
        } catch (cause) {
          setWriteError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    }
    setDraggingMaster(null);
  };
  const resizeMasterPreview = (next: {
    localId: string;
    inicio: string;
    tempoPlanejado: number;
    naoTrabalhados?: NaoTrabalhado[];
  }) => {
    resizeDrafts.current.set(next.localId, {
      inicio: next.inicio,
      tempoPlanejado: next.tempoPlanejado,
      naoTrabalhados: next.naoTrabalhados,
    });
    setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
  };
  const cancelResizeMaster = (id: string) => {
    resizeDrafts.current.delete(id);
    setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
  };
  const resizeMaster = (
    obraId: string,
    next: {
      localId: string;
      inicio: string;
      tempoPlanejado: number;
      naoTrabalhados?: NaoTrabalhado[];
    },
  ) => {
    {
      const confirmed = confirmedObras.current
        .find((obra) => obra.id === obraId)
        ?.mestresPlanejados.find((item) => item.localId === next.localId);
      if (!confirmed) return;
      const patch: {
        inicio?: string;
        tempoPlanejado?: number;
        naoTrabalhados?: NaoTrabalhado[];
      } = {};
      if (next.inicio !== confirmed.inicio) patch.inicio = next.inicio;
      if (next.tempoPlanejado !== confirmed.tempoPlanejado)
        patch.tempoPlanejado = next.tempoPlanejado;
      // NT stays on its dates: what falls outside the new period is dropped.
      // The bar keeps its NT on the same dates; an NT edge drag brings its new NT. Outside the period it is dropped.
      const ntDepois = normalizarNaoTrabalhados({
        inicio: next.inicio,
        tempoPlanejado: next.tempoPlanejado,
        naoTrabalhados: next.naoTrabalhados,
      });
      if (!mesmoNT(ntDepois, confirmed.naoTrabalhados))
        patch.naoTrabalhados = ntDepois;
      if (!Object.keys(patch).length) {
        cancelResizeMaster(next.localId);
        return;
      }
      setWriteError(null);
      const mestreId = confirmed.mestreId ?? mestreIdFor(confirmed.nome);
      if (mestreId)
        undoStack.current = pushUndo(undoStack.current, {
          kind: "update",
          mestreNome: confirmed.nome,
          id: next.localId,
          mestreId,
          before: {
            inicio: confirmed.inicio,
            tempoPlanejado: confirmed.tempoPlanejado,
            naoTrabalhados: confirmed.naoTrabalhados,
          },
          after: {
            inicio: next.inicio,
            tempoPlanejado: next.tempoPlanejado,
            naoTrabalhados: ntDepois,
          },
        });
      void alocacoesSource
        .updateAlocacao(next.localId, patch)
        .catch((cause: unknown) => {
          undoStack.current = dropUndoFor(undoStack.current, next.localId);
          cancelResizeMaster(next.localId);
          setWriteError(
            `O redimensionamento não foi salvo: ${cause instanceof Error ? cause.message : String(cause)}`,
          );
        });
      return;
    }
    const previous = confirmedObras.current
      .find((obra) => obra.id === obraId)
      ?.mestresPlanejados.find((item) => item.localId === next.localId);
    if (!previous) return;
    const patch: { inicio?: string; tempoPlanejado?: number } = {};
    if (next.inicio !== previous.inicio) patch.inicio = next.inicio;
    if (next.tempoPlanejado !== previous.tempoPlanejado)
      patch.tempoPlanejado = next.tempoPlanejado;
    if (!Object.keys(patch).length) return cancelResizeMaster(next.localId);
    void alocacoesSource
      .updateAlocacao(next.localId, patch)
      .then(() => resizeDrafts.current.delete(next.localId))
      .catch((cause: unknown) => {
        cancelResizeMaster(next.localId);
        setWriteError(
          `O redimensionamento não foi salvo: ${cause instanceof Error ? cause.message : String(cause)}`,
        );
      });
  };
  /**
   * Del on a selection in the /testes grid: whole periods and/or NT stretches, as one action that one Ctrl+Z undoes.
   * An NT of a period that is also being deleted is ignored.
   */
  const apagarSelecao = ({ periodos, nts }: SelecaoCalendario) => {
    const achar = (id: string) => alocacoesRef.current.find((item) => item.id === id);
    const nomeDe = (alocacao: AlocacaoFirestore) =>
      mestres.find((mestre) => mestre.id === alocacao.mestreId)?.nome ?? "mestre";
    const apagar = periodos.map(achar).filter((item): item is AlocacaoFirestore => Boolean(item));
    const apagados = new Set(apagar.map((item) => item.id));
    const ntPorAlocacao = new Map<string, NaoTrabalhado[]>();
    nts.filter((nt) => !apagados.has(nt.localId)).forEach((nt) => ntPorAlocacao.set(nt.localId, [...(ntPorAlocacao.get(nt.localId) ?? []), nt.trecho]));
    const atualizar = [...ntPorAlocacao].flatMap(([id, trechos]) => {
      const alocacao = achar(id);
      if (!alocacao) return [];
      const depois = trechos.reduce<NaoTrabalhado[] | undefined>((lista, trecho) => desmarcarNaoTrabalhado({ ...alocacao, naoTrabalhados: lista }, trecho), alocacao.naoTrabalhados);
      return mesmoNT(depois, alocacao.naoTrabalhados) ? [] : [{ alocacao, depois }];
    });
    const entries = [
      ...atualizar.map(({ alocacao, depois }) => ({
        kind: "update" as const,
        mestreNome: nomeDe(alocacao),
        id: alocacao.id,
        mestreId: alocacao.mestreId,
        before: { inicio: alocacao.inicio, tempoPlanejado: alocacao.tempoPlanejado, naoTrabalhados: alocacao.naoTrabalhados },
        after: { inicio: alocacao.inicio, tempoPlanejado: alocacao.tempoPlanejado, naoTrabalhados: depois },
      })),
      ...apagar.map((alocacao) => ({ kind: "delete" as const, mestreNome: nomeDe(alocacao), alocacao: undoSnapshot(alocacao) })),
    ];
    if (!entries.length) return;
    setWriteError(null);
    setPainel((atual) => (atual?.aba === "mestres" ? null : atual));
    const entry: UndoEntry = entries.length === 1 ? entries[0] : { kind: "group", mestreNome: [...new Set(entries.map((item) => item.mestreNome))].join(", "), entries };
    undoStack.current = pushUndo(undoStack.current, entry);
    void (async () => {
      try {
        for (const { alocacao, depois } of atualizar) await alocacoesSource.updateAlocacao(alocacao.id, { naoTrabalhados: depois });
        for (const alocacao of apagar) await alocacoesSource.deleteAlocacao(alocacao.id);
      } catch (cause) {
        undoStack.current = undoStack.current.filter((item) => item !== entry);
        setWriteError(
          `A seleção não foi apagada: ${cause instanceof Error ? cause.message : String(cause)}`,
        );
      }
    })();
  };
  const deleteAlocacao = (localId: string) => {
    const alocacao = alocacoesRef.current.find((item) => item.id === localId);
    if (!alocacao) return;
    setWriteError(null);
    setPainel((atual) => (atual?.aba === "mestres" ? null : atual));
    undoStack.current = pushUndo(undoStack.current, {
      kind: "delete",
      mestreNome:
        mestres.find((mestre) => mestre.id === alocacao.mestreId)?.nome ??
        "mestre",
      alocacao: undoSnapshot(alocacao),
    });
    void alocacoesSource.deleteAlocacao(localId).catch((cause: unknown) => {
      undoStack.current = dropUndoFor(undoStack.current, localId);
      setWriteError(
        `A alocação não foi removida: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    });
  };
  const undoLast = () => {
    const entry = undoStack.current.at(-1);
    if (!entry) return;
    undoStack.current = undoStack.current.slice(0, -1);
    const plan = planUndoAll(entry, (id) => {
      const current = alocacoesRef.current.find((item) => item.id === id);
      return current ? undoSnapshot(current) : null;
    });
    if (!plan.ok) {
      setWriteError(plan.message);
      return;
    }
    setWriteError(null);
    const fail = (cause: unknown) =>
      setWriteError(
        `Não foi possível desfazer: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    void (async () => {
      try {
        for (const operation of plan.operations) {
          if (operation.type === "delete") {
            await alocacoesSource.deleteAlocacao(operation.id);
          } else if (operation.type === "update") {
            resizeDrafts.current.delete(operation.id);
            await alocacoesSource.updateAlocacao(operation.id, operation.patch);
          } else {
            const { id: recreatedId, ...alocacao } = operation.alocacao;
            await alocacoesSource.createAlocacao(
              { ...alocacao, criadoPorFuncionarioId: criadorAtual() },
              alocacoesSource.createAlocacaoReference(recreatedId),
            );
          }
        }
      } catch (cause) {
        fail(cause);
      }
    })();
  };
  /** Marks or unmarks NT days of one allocation (the Detalhes do mestre panel). */
  const salvarNaoTrabalhados = (
    localId: string,
    naoTrabalhados: NaoTrabalhado[] | undefined,
  ) => {
    const alocacao = alocacoesRef.current.find((item) => item.id === localId);
    if (!alocacao || mesmoNT(alocacao.naoTrabalhados, naoTrabalhados)) return;
    setWriteError(null);
    undoStack.current = pushUndo(undoStack.current, {
      kind: "update",
      mestreNome:
        mestres.find((mestre) => mestre.id === alocacao.mestreId)?.nome ??
        "mestre",
      id: localId,
      mestreId: alocacao.mestreId,
      before: {
        inicio: alocacao.inicio,
        tempoPlanejado: alocacao.tempoPlanejado,
        naoTrabalhados: alocacao.naoTrabalhados,
      },
      after: {
        inicio: alocacao.inicio,
        tempoPlanejado: alocacao.tempoPlanejado,
        naoTrabalhados,
      },
    });
    void alocacoesSource
      .updateAlocacao(localId, { naoTrabalhados })
      .catch((cause: unknown) => {
        undoStack.current = dropUndoFor(undoStack.current, localId);
        setWriteError(
          `Os dias NT não foram salvos: ${cause instanceof Error ? cause.message : String(cause)}`,
        );
      });
  };
  /**
   * Applies an NT edit (2026-11-23, for the mestres' teams): the edited period, the next one when the boundary between
   * them moved, and a new period after the edited one when the NT split it. One action, undone at once by Ctrl+Z.
   */
  const aplicarPlanoNT = (localId: string, plano: PlanoNT, sucessorId?: string) => {
    const alocacao = alocacoesRef.current.find((item) => item.id === localId);
    const sucessor = sucessorId ? alocacoesRef.current.find((item) => item.id === sucessorId) : undefined;
    const mestre = mestres.find((item) => item.id === alocacao?.mestreId);
    // Drag previews are replaced by the plan's values (or dropped, when nothing changes).
    resizeDrafts.current.delete(localId);
    if (sucessorId) resizeDrafts.current.delete(sucessorId);
    setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
    if (!alocacao || !mestre) return;
    const mestreNome = mestre.nome;
    const mudou = (antes: AlocacaoFirestore, depois: PlanoNT["periodo"]) =>
      antes.inicio !== depois.inicio || antes.tempoPlanejado !== depois.tempoPlanejado || !mesmoNT(antes.naoTrabalhados, depois.naoTrabalhados);
    const atualizar = [
      ...(mudou(alocacao, plano.periodo) ? [{ antes: alocacao, depois: plano.periodo }] : []),
      ...(sucessor && plano.sucessor && mudou(sucessor, plano.sucessor) ? [{ antes: sucessor, depois: plano.sucessor }] : []),
    ];
    let novo: AlocacaoFirestore | null = null;
    const reference = plano.novo ? alocacoesSource.createAlocacaoReference() : null;
    try {
      if (plano.novo && reference)
        novo = {
          id: reference.id,
          ...(alocacao.obraId ? { obraId: alocacao.obraId } : {}),
          contratoId: alocacao.contratoId,
          mestreId: alocacao.mestreId,
          ...plano.novo,
          criadoPorFuncionarioId: criadorAtual(),
        };
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : String(cause));
      return;
    }
    if (!atualizar.length && !novo) return;
    setWriteError(null);
    // The screen shows the result right away; the snapshot confirms it.
    atualizar.forEach(({ antes, depois }) =>
      resizeDrafts.current.set(antes.id, { inicio: depois.inicio, tempoPlanejado: depois.tempoPlanejado, naoTrabalhados: depois.naoTrabalhados }),
    );
    if (novo) confirmedObras.current = withOptimisticAlocacao(confirmedObras.current, novo, mestre);
    lastHydratedObras = confirmedObras.current;
    setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
    const entries = [
      ...atualizar.map(({ antes, depois }) => ({
        kind: "update" as const,
        mestreNome,
        id: antes.id,
        mestreId: antes.mestreId,
        before: { inicio: antes.inicio, tempoPlanejado: antes.tempoPlanejado, naoTrabalhados: antes.naoTrabalhados },
        after: { inicio: depois.inicio, tempoPlanejado: depois.tempoPlanejado, naoTrabalhados: depois.naoTrabalhados },
      })),
      ...(novo ? [{ kind: "create" as const, mestreNome, alocacao: undoSnapshot(novo) }] : []),
    ];
    const entry: UndoEntry = entries.length === 1 ? entries[0] : { kind: "group", mestreNome, entries };
    undoStack.current = pushUndo(undoStack.current, entry);
    void (async () => {
      try {
        // The new period first: if a later write fails, days are duplicated on screen, never lost.
        if (novo && reference) await alocacoesSource.createAlocacao(novo, reference);
        for (const { antes, depois } of atualizar)
          await alocacoesSource.updateAlocacao(antes.id, { inicio: depois.inicio, tempoPlanejado: depois.tempoPlanejado, naoTrabalhados: depois.naoTrabalhados });
      } catch (cause) {
        undoStack.current = undoStack.current.filter((item) => item !== entry);
        atualizar.forEach(({ antes }) => resizeDrafts.current.delete(antes.id));
        setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
        setWriteError(`Os dias NT não foram salvos: ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    })();
  };
  /** "Juntar com o próximo período" (only without conflict, checked by the panel): one action, undone at once. */
  const juntarAlocacoes = (primeiroId: string, segundoId: string) => {
    const a = alocacoesRef.current.find((item) => item.id === primeiroId);
    const b = alocacoesRef.current.find((item) => item.id === segundoId);
    if (!a || !b || a.mestreId !== b.mestreId || a.apoio || b.apoio) return;
    const junto = juntarSeguidos(a, b);
    const mestreNome = mestres.find((mestre) => mestre.id === a.mestreId)?.nome ?? "mestre";
    setWriteError(null);
    setPainel((atual) => (atual?.aba === "mestres" ? null : atual));
    const entry: UndoEntry = {
      kind: "group",
      mestreNome,
      entries: [
        {
          kind: "update",
          mestreNome,
          id: a.id,
          mestreId: a.mestreId,
          before: { inicio: a.inicio, tempoPlanejado: a.tempoPlanejado, naoTrabalhados: a.naoTrabalhados },
          after: { inicio: junto.inicio, tempoPlanejado: junto.tempoPlanejado, naoTrabalhados: junto.naoTrabalhados },
        },
        { kind: "delete", mestreNome, alocacao: undoSnapshot(b) },
      ],
    };
    undoStack.current = pushUndo(undoStack.current, entry);
    void (async () => {
      try {
        await alocacoesSource.updateAlocacao(a.id, { inicio: junto.inicio, tempoPlanejado: junto.tempoPlanejado, naoTrabalhados: junto.naoTrabalhados });
        await alocacoesSource.deleteAlocacao(b.id);
      } catch (cause) {
        undoStack.current = undoStack.current.filter((item) => item !== entry);
        setWriteError(`Os períodos não foram juntados: ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    })();
  };
  /**
   * Apoio ("ajuda por fora"): Alt + drag a mestre's bar to another LOTE row creates a 1-day apoio there (stretch it by
   * the edges). The mestre stays in his own obra (no NT); the apoio is only visual.
   */
  const criarApoio = (origemId: string, destinoObraId: string, dia: string) => {
    const origem = alocacoesRef.current.find((item) => item.id === origemId);
    const destino = obras.find((item) => item.id === destinoObraId);
    const mestre = mestres.find((item) => item.id === origem?.mestreId);
    if (!origem || !destino?.contratoId || !mestre || origem.apoio) return;
    const destinoObraIdFirestore = destino.targetType === "obra" ? destino.id : undefined;
    if (origem.contratoId === destino.contratoId && origem.obraId === destinoObraIdFirestore) return;
    try {
      const reference = alocacoesSource.createAlocacaoReference();
      const apoio: AlocacaoFirestore = {
        id: reference.id,
        ...(destinoObraIdFirestore ? { obraId: destinoObraIdFirestore } : {}),
        contratoId: destino.contratoId,
        mestreId: origem.mestreId,
        inicio: dia,
        tempoPlanejado: 1,
        apoio: { alocacaoId: origem.id, contratoId: origem.contratoId, ...(origem.obraId ? { obraId: origem.obraId } : {}) },
        criadoPorFuncionarioId: criadorAtual(),
      };
      setWriteError(null);
      confirmedObras.current = withOptimisticAlocacao(confirmedObras.current, apoio, mestre);
      lastHydratedObras = confirmedObras.current;
      setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
      undoStack.current = pushUndo(undoStack.current, { kind: "create", mestreNome: mestre.nome, alocacao: undoSnapshot(apoio) });
      void alocacoesSource.createAlocacao(apoio, reference).catch((cause: unknown) => {
        undoStack.current = dropUndoFor(undoStack.current, apoio.id);
        setWriteError(`O apoio não foi salvo: ${cause instanceof Error ? cause.message : String(cause)}`);
      });
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  // Apoios each period gave (marks on the origin bar), from every LOTE, not only the filtered ones.
  const apoiosPrestados = useMemo(() => apoiosPorOrigem(obras), [obras]);
  const calendarShortcut = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    calendarShortcut.current = (event) => {
      // Only the calendar: not while typing, nor with another panel open.
      if (
        view !== "obras" ||
        isEditableTarget(event.target) ||
        (painel && painel.aba !== "mestres") ||
        contractDetails ||
        addingMaster
      )
        return;
      if (!podeEditar) return;
      if (event.key === "Delete" && painel?.aba === "mestres" && painel.localId) {
        event.preventDefault();
        deleteAlocacao(painel.localId);
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === "z"
      ) {
        event.preventDefault();
        undoLast();
      }
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => calendarShortcut.current(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const movePrioridade = async (
    lista: ObraCronograma[],
    movedId: string,
    targetIndex: number,
  ) => {
    setWriteError(null);
    try {
      // One LOTE per write: the Rules let engenharia change only one LOTE's `prioridade` at a time.
      for (const { obra, prioridade } of planPrioridadeMove(lista, movedId, targetIndex)) {
        if (!obra.contratoId || !obra.loteId) continue;
        await gravarPrioridadeLote(obra.contratoId, obra.loteId, prioridade);
      }
    } catch (cause) {
      setWriteError(
        `A prioridade não foi salva: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  };
  const createMaster = async () => {
    setNewMasterError(null);
    const cor = nextMestreColor(mestres.map((mestre) => mestre.cor.background));
    try {
      setSavingMaster(true);
      const created = await mestresSource.criar(newMasterName, cor, mestres);
      setMestres((current) =>
        [...current, created].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR"),
        ),
      );
      setPersistedMestreColors([...mestres, created]);
      setMasterDialog(false);
      setNewMasterName("");
    } catch (cause) {
      setNewMasterError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível criar o mestre.",
      );
    } finally {
      setSavingMaster(false);
    }
  };
  const applyConfirmedLoteStatus = (
    contratoId: string,
    loteId: string,
    status: { label: string },
  ) => {
    // The same state feeds filters and separarObrasPorSituacao; no DOM regrouping is needed.
    confirmedObras.current = updateObraStatusByLoteId(
      confirmedObras.current,
      contratoId,
      loteId,
      status.label,
    );
    pendingLoteStatuses.current.set(`${contratoId}/${loteId}`, { contratoId, loteId, status: status.label });
    lastHydratedObras = confirmedObras.current;
    setObras(withResizeDrafts(confirmedObras.current, resizeDrafts.current));
    const nextContratos = contratosRef.current.map((contrato) => ({
      ...contrato,
      obras: updateObraStatusByLoteId(
        contrato.obras,
        contratoId,
        loteId,
        status.label,
      ),
    }));
    contratosRef.current = nextContratos;
    contratosPorId.current = new Map(
      nextContratos.map((contrato) => [contrato.id, contrato]),
    );
    setContratos(nextContratos);
  };

  if (loading)
    return (
      <main className="co-page">
        <p className="co-empty">Carregando contratos e LOTEs homologados…</p>
      </main>
    );
  if (error)
    return (
      <main className="co-page">
        <p className="co-empty" role="alert">
          {error}
        </p>
      </main>
    );

  const masterPalette = (
    <MasterPalette
      masters={masters}
      draggingMaster={draggingMaster}
      disabled={zoom === "year" || !podeEditar}
      somenteLeitura={!podeEditar}
      onViewMasters={() => changeView("mestres")}
      showViewMasters={!abas && view === "obras"}
      ntArrastavel={podeEditar && zoom === "day"}
      onDragStart={setDraggingMaster}
      onDragEnd={() => setDraggingMaster(null)}
      onAdd={podeEditar ? () => {
        setNewMasterError(null);
        setMasterDialog(true);
      } : undefined}
    />
  );

  const controleVisualizacao = (
          <div className="co-section-views-control">
            <button
              ref={visualizationTriggerRef}
              data-crono-visualization-trigger
              type="button"
              className={`co-section-views-trigger ${sectionViewsOpen ? "is-active" : ""}`}
              title="Visualização"
              aria-label="Visualização"
              aria-expanded={sectionViewsOpen}
              aria-haspopup="dialog"
              onClick={() => setSectionViewsOpen((open) => !open)}
            >
              <ViewListRounded fontSize="small" />
            </button>
            {sectionViewsOpen && visualizationPopoverPosition && createPortal(
              <div ref={visualizationPopoverRef} data-crono-visualization-popover className="co-section-views-popover" role="dialog" aria-label="Visualização das tabelas" style={visualizationPopoverPosition}>
                <strong>Visualização das tabelas</strong>
                {abas && (
                  <div className="co-section-views-row">
                    <span>Nome do mestre</span>
                    <ToggleRow
                      label="Nome do mestre"
                      hideLabel
                      enabled={display.masterNames}
                      onToggle={() => setDisplay((current) => ({ ...current, masterNames: !current.masterNames }))}
                    />
                  </div>
                )}
                <div className="co-section-views-row">
                  <span>Linha de Base</span>
                  <ToggleRow
                    label="Linha de Base"
                    hideLabel
                    enabled={display.liveAlerts}
                    onToggle={() => setDisplay((current) => ({ ...current, liveAlerts: !current.liveAlerts }))}
                  />
                </div>
                {([
                  ["started", "Obra iniciada"],
                  ["notStarted", "Obra não iniciada"],
                  ["finished", "Obra finalizada"],
                ] as const).map(([section, label]) => (
                  <div className="co-section-views-row" key={section}>
                    <span>{label}</span>
                    <div className="co-view-switch" aria-label={`Visualização: ${label}`}>
                      <button
                        type="button"
                        aria-pressed={sectionViews[section] === "contracts"}
                        className={sectionViews[section] === "contracts" ? "is-active" : ""}
                        disabled={isViewTransitioning}
                        onClick={() => changeSectionView(section, "contracts")}
                      >
                        Contratos
                      </button>
                      <button
                        type="button"
                        aria-pressed={sectionViews[section] === "flat"}
                        className={sectionViews[section] === "flat" ? "is-active" : ""}
                        disabled={isViewTransitioning}
                        onClick={() => changeSectionView(section, "flat")}
                      >
                        Lista corrida
                      </button>
                    </div>
                  </div>
                ))}
              </div>,
              document.body,
            )}
          </div>
  );

  return (
    <GravarStatusLoteContext.Provider value={fontes.gravarStatusLote}>
    <main className={`co-page co-zoom--${zoom}${tema ? ` co-tema-${tema}` : ""}`}>
      {abas ? (
        <nav className="co-abas" aria-label="Seções do cronograma">
          {([
            ["obras", "Cronograma"],
            ["mestres", "Mestres"],
            ["prazos", "Prazos Contratuais"],
          ] as const).map(([valor, rotulo]) => (
            <button key={valor} type="button" className={view === valor ? "is-active" : ""} aria-pressed={view === valor} disabled={isViewTransitioning} onClick={() => changeView(valor)}>{rotulo}</button>
          ))}
        </nav>
      ) : (
      <section className="co-indicators-bar">
        <div className="co-indicators-group">
          <div>
            <span>Em andamento</span>
            <strong>{indicators.running}</strong>
          </div>
          <div>
            <span>Aguardando recurso</span>
            <strong>{indicators.waiting}</strong>
          </div>
          <div>
            <span>Mestres alocados</span>
            <strong>{indicators.allocated}</strong>
          </div>
          <div>
            <span>Obras sem mestre planejado</span>
            <strong>{indicators.unassigned}</strong>
          </div>
          <div className={indicators.conflicts ? "has-alert" : ""}>
            <span>Conflitos de alocação</span>
            <strong>{indicators.conflicts}</strong>
          </div>
          </div>
          <div className="co-operational-controls">
          {controleVisualizacao}
          <CalendarToggles options={display} onChange={setDisplay} />
        </div>
      </section>
      )}
      {false && <section className="co-indicators">
        <div>
          <span>Em andamento</span>
          <strong>{indicators.running}</strong>
        </div>
        <div>
          <span>Aguardando recurso</span>
          <strong>{indicators.waiting}</strong>
        </div>
        <div>
          <span>Mestres alocados</span>
          <strong>{indicators.allocated}</strong>
        </div>
        <div>
          <span>Obras sem mestre planejado</span>
          <strong>{indicators.unassigned}</strong>
        </div>
        <div className={indicators.conflicts ? "has-alert" : ""}>
          <span>Conflitos de alocação</span>
          <strong>{indicators.conflicts}</strong>
        </div>
      </section>}
      <div
        className="co-schedule-content"
        aria-busy={isViewTransitioning}
        ref={scheduleContentRef}
      >
      {view !== "prazos" && <FiltersBar
        semStatus={Boolean(abas) && view === "mestres"}
        filters={filters}
        statuses={[...new Set(obras.map((obra) => obra.status))]}
        companies={[...new Set(obras.map((obra) => obra.empresa))]}
        masters={masters}
        onChange={setFilters}
      >{view === "obras" && abas?.filtrosCronograma}</FiltersBar>}
      {addingMaster && (
        <div
          className="co-master-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Adicionar mestre"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void createMaster();
            }}
          >
            <h2>Adicionar mestre</h2>
            <label>
              Nome
              <input
                autoFocus
                value={newMasterName}
                onChange={(event) => setNewMasterName(event.target.value)}
              />
            </label>
            {newMasterError && <p role="alert">{newMasterError}</p>}
            <div>
              <button type="button" onClick={() => setMasterDialog(false)}>
                Cancelar
              </button>
              <button
                className="co-button co-button--primary"
                disabled={savingMaster}
                type="submit"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}
      {writeError && (
        <p className="co-empty" role="alert">
          {writeError}
        </p>
      )}
      {view === "obras" ? (
        <div className="co-contract-sections">
          <section>
            <header className="co-section-heading">
              <h2>Obra iniciada ({contratosPorSituacao.iniciada})</h2>
              {masterPalette}
              {abas && controleVisualizacao}
              <div className="co-view-switch co-zoom-switch" aria-label="Escala do cronograma">
                {([ ["day", "Dias"], ["week", "Semanas"] ] as const).map(([value, label]) => (
                  <button type="button" key={value} disabled={isViewTransitioning} className={zoom === value ? "is-active" : ""} onClick={() => changeZoom(value)}>{label}</button>
                ))}
              </div>
            </header>
          <CronogramaProfiler id="GanttGrid"><GradeIniciadas
            view="obras"
            viewMode={sectionViews.started}
              zoom={zoom}
              years={years}
              obras={obrasPorSituacao.iniciada}
              contratos={contractMap}
              workloads={workloads}
              selectedId={selectedId}
              draggingMaster={draggingMaster}
              display={display}
              centerRequest={centerRequest}
              focusDate={focusDate}
              onFocusDate={setFocusDate}
              onStatusConfirmed={applyConfirmedLoteStatus}
              onMovePrioridade={podeEditar ? (lista, movedId, targetIndex) =>
                void movePrioridade(lista, movedId, targetIndex)
              : undefined}
              onSelect={(obra) => {
                abrirPainel(obra.id, "lotes");
              }}
              onSelectMasters={(obra) => {
                abrirPainel(obra.id, "planejamento");
              }}
              onSelectMaster={({ obraId, mestreKey, localId }) => {
                setPainel({ obraId, aba: "mestres", mestreKey, localId });
              }}
              onOpenContract={setContractDetails}
              onApagarSelecao={podeEditar ? apagarSelecao : undefined}
              onDropMaster={podeEditar ? dropMaster : () => undefined}
              onResizeMasterPreview={podeEditar ? resizeMasterPreview : () => undefined}
              onResizeMasterCommit={podeEditar ? resizeMaster : () => undefined}
              onResizeMasterCancel={cancelResizeMaster}
              onAplicarPlanoNT={podeEditar ? aplicarPlanoNT : undefined}
              onCriarApoio={podeEditar ? criarApoio : undefined}
              apoiosPrestados={apoiosPrestados}
            /></CronogramaProfiler>
          </section>
          <section>
          <header className="co-section-heading"><h2>Obra não iniciada ({contratosPorSituacao["nao-iniciada"]})</h2><button type="button" className="co-button co-button--secondary" aria-expanded={textSectionsExpanded.notStarted} onClick={() => setTextSectionsExpanded((current) => ({ ...current, notStarted: !current.notStarted }))}>{textSectionsExpanded.notStarted ? "Recolher" : "Expandir"}</button></header>
          <CronogramaProfiler id="ContractTextTable"><TabelaSecoes
            viewMode={sectionViews.notStarted}
            variant="not-started"
            sectionTitle="Obra não iniciada"
            sectionCount={contratosPorSituacao["nao-iniciada"]}
            sectionExpanded={textSectionsExpanded.notStarted}
            onToggleSection={() => setTextSectionsExpanded((current) => ({ ...current, notStarted: !current.notStarted }))}
            obras={obrasPorSituacao["nao-iniciada"]}
            contratos={contractMap}
            onOpenContract={setContractDetails}
            onSelect={(obra) => {
              abrirPainel(obra.id, "lotes");
            }}
            onSelectMasters={(obra) => {
              setPainel(null);
            }}
            onStatusConfirmed={applyConfirmedLoteStatus}
          /></CronogramaProfiler>
          </section>
          <section>
          {/* /testes themes: the finished section gets a heading like the others (production keeps the title in the table). */}
          {tema && <header className="co-section-heading"><h2>Obra finalizada ({contratosPorSituacao.finalizada})</h2><button type="button" className="co-button co-button--secondary" aria-expanded={textSectionsExpanded.finished} onClick={() => setTextSectionsExpanded((current) => ({ ...current, finished: !current.finished }))}>{textSectionsExpanded.finished ? "Recolher" : "Expandir"}</button></header>}
          <CronogramaProfiler id="ContractTextTable"><TabelaSecoes
            viewMode={sectionViews.finished}
            sectionTitle="Obra finalizada"
              sectionCount={contratosPorSituacao.finalizada}
              sectionExpanded={textSectionsExpanded.finished}
              onToggleSection={() =>
                setTextSectionsExpanded((current) => ({
                  ...current,
                  finished: !current.finished,
                }))
              }
              obras={obrasPorSituacao.finalizada}
              contratos={contractMap}
              onOpenContract={setContractDetails}
              onSelect={(obra) => {
                abrirPainel(obra.id, "lotes");
              }}
              onSelectMasters={(obra) => {
                abrirPainel(obra.id, "planejamento");
              }}
              onStatusConfirmed={applyConfirmedLoteStatus}
            /></CronogramaProfiler>
          </section>
        </div>
      ) : view === "mestres" ? (
        <>
          <header className="co-section-heading co-masters-section-heading">
            <h2>Mestres</h2>
            {!abas && masterPalette}
            {!abas && <button type="button" className="co-button co-button--secondary" disabled={isViewTransitioning} onClick={() => changeView("obras")}>
              <ArrowBackRounded fontSize="small" />
              Voltar para Obras
            </button>}
          </header>
          <CronogramaProfiler id="GanttGrid"><GradeMestres
          view={view}
          zoom={zoom}
          years={years}
          obras={obrasMestres}
          contratos={contractMap}
          workloads={workloads}
          selectedId={selectedId}
          draggingMaster={draggingMaster}
          display={display}
          centerRequest={centerRequest}
          focusDate={focusDate}
          onFocusDate={setFocusDate}
          onSelect={(obra) => {
            abrirPainel(obra.id, "lotes");
          }}
          onSelectMasters={(obra) => {
            abrirPainel(obra.id, "planejamento");
          }}
          onSelectMaster={({ obraId, mestreKey, localId }) => {
            setPainel({ obraId, aba: "mestres", mestreKey, localId });
          }}
          onOpenContract={setContractDetails}
          onDropMaster={podeEditar ? dropMaster : () => undefined}
          onResizeMasterPreview={podeEditar ? resizeMasterPreview : () => undefined}
          onResizeMasterCommit={podeEditar ? resizeMaster : () => undefined}
          onResizeMasterCancel={cancelResizeMaster}
          /></CronogramaProfiler>
        </>
      ) : (
        <div className="co-aba-prazos">{abas?.prazos}</div>
      )}
      {view === "mestres" && !abas && <WorkloadPanel workloads={workloads} />}
      {viewTransition && (
        <div
          className="co-view-transition-overlay"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="co-view-transition-content">
            <span className="co-view-transition-spinner" aria-hidden="true" />
            <p>{sectionTransitionLabel ?? VIEW_TRANSITION_MESSAGES[viewTransition]}</p>
          </div>
        </div>
      )}
      </div>
      <PainelObra
        estado={painel}
        obra={obras.find((obra) => obra.id === painel?.obraId) ?? null}
        contrato={contractMap.get(obras.find((obra) => obra.id === painel?.obraId)?.contratoId ?? "")}
        obras={obras}
        masters={masters}
        allKeys={masters.map(normalizeMestreKey)}
        readOnly={!podeEditar}
        verSaldo={temCredencial(authorizationProfile, "adm2")}
        veFriday={entraNoFriday(authorizationProfile)}
        onChange={setPainel}
        onClose={() => setPainel(null)}
        onSave={save}
        onSalvarNaoTrabalhados={podeEditar ? salvarNaoTrabalhados : undefined}
        onJuntar={podeEditar ? juntarAlocacoes : undefined}
        ultimasAlteracoes={ultimasAlteracoes}
      />
      <ContractDetailsDrawer
        contrato={contractDetails}
        onClose={() => setContractDetails(null)}
      />
    </main>
    </GravarStatusLoteContext.Provider>
  );
}

/** Abas da produção: Prazos Contratuais (no lugar da antiga página /engenharia/prazos) e "Colunas" nos filtros. */
const ABAS_CRONOGRAMA = { prazos: <QuadroPrazos carregar={carregarPrazos} />, filtrosCronograma: <SeletorColunas /> };

/**
 * /engenharia/cronograma: o layout que nasceu no /testes/mkiii (2026-11-17). Tema "quadro de planejamento"
 * (styles/tema.css), abas Cronograma | Mestres | Prazos Contratuais e as grades próprias (quadro/).
 */
export default function CronogramaObrasPage() {
  // Drawers and menus render outside the page: the theme class goes on <body> while the page is open. The drag
  // figure follows the pointer when a mestre is dragged from the palette.
  useEffect(() => {
    document.body.classList.add("co-tema-mkii");
    const desligarBonequinho = ligarBonequinho();
    return () => {
      document.body.classList.remove("co-tema-mkii");
      desligarBonequinho();
    };
  }, []);
  return <CronogramaObrasView tema="mkii" gradeIniciadas={QuadroGantt} gradeMestres={QuadroMestres} tabelaSecoes={QuadroLista} abas={ABAS_CRONOGRAMA} />;
}
