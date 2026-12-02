import { addDays, inclusiveCivilDays } from "../cronograma-obras/domain/temporal";

/**
 * Gestão de Projetos (/gestao/projetos): o plano de ação estratégico em Objetivo → Projeto → Etapa, no lugar de
 * Contrato → LOTE do CronoObra. Contas puras (situação, período, alertas de data, filtros e faixas), sem React nem Firebase.
 */
export type Objetivo = { numero: number; titulo: string };
/** Data do Excel: AAAA-MM-DD, "A validar" (como está no Excel) ou null (célula vazia). */
export type DataPlano = string | null;
export type Etapa = { etapa: string; comoFazer: string; responsaveis: readonly string[]; inicio: DataPlano; prazo: DataPlano; status: string };
export type Projeto = { id: number; objetivo: number; nome: string; etapas: readonly Etapa[] };

/** Situação da etapa no dia: o Status do Excel, mais o que as datas dizem (prazo vencido, início vencido). */
export type Situacao = "concluida" | "atrasada" | "inicio-vencido" | "andamento" | "nao-iniciada";
export const SITUACOES: readonly Situacao[] = ["atrasada", "inicio-vencido", "andamento", "nao-iniciada", "concluida"];
export const ROTULO_SITUACAO: Record<Situacao, string> = {
  atrasada: "Prazo vencido",
  "inicio-vencido": "Início vencido",
  andamento: "Em andamento",
  "nao-iniciada": "Não iniciada",
  concluida: "Concluída",
};
/** Cores das etapas: as do Status do LOTE (as do Friday) e um laranja para "Início vencido"; sem roxo. */
export const CORES_SITUACAO: Record<Situacao, { forte: string; texto: string; fundo: string }> = {
  atrasada: { forte: "#E8697D", texto: "#7f1d1d", fundo: "#fde8ec" },
  "inicio-vencido": { forte: "#F2994A", texto: "#7c3a0a", fundo: "#fdeedf" },
  andamento: { forte: "#FDBC64", texto: "#6b4510", fundo: "#fff3df" },
  "nao-iniciada": { forte: "#797E93", texto: "#2f3342", fundo: "#eceef2" },
  concluida: { forte: "#33D391", texto: "#0d5236", fundo: "#e2f8ee" },
};
/** Texto sobre a barra: escuro nas cores claras, branco nas escuras. */
export const TEXTO_NA_BARRA: Record<Situacao, string> = { atrasada: "#fff", "inicio-vencido": "#3b1d05", andamento: "#3b2a08", "nao-iniciada": "#fff", concluida: "#073824" };

export const ehData = (valor: DataPlano): valor is string => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor);
export const textoData = (valor: DataPlano) => (ehData(valor) ? `${valor.slice(8)}/${valor.slice(5, 7)}/${valor.slice(2, 4)}` : valor || "—");

export function situacaoEtapa(etapa: Etapa, hoje: string): Situacao {
  if (etapa.status === "Concluído") return "concluida";
  if (ehData(etapa.prazo) && etapa.prazo < hoje) return "atrasada";
  if (etapa.status === "Em andamento") return "andamento";
  if (ehData(etapa.inicio) && etapa.inicio <= hoje) return "inicio-vencido";
  return "nao-iniciada";
}

/** Dias corridos do início ao prazo (inclusivos); null sem as duas datas ou com o prazo antes do início. */
export function diasEtapa(etapa: Etapa): number | null {
  if (!ehData(etapa.inicio) || !ehData(etapa.prazo) || etapa.prazo < etapa.inicio) return null;
  return inclusiveCivilDays(etapa.inicio, etapa.prazo);
}

/**
 * Datas a conferir no Excel (a tela não corrige nada): prazo antes do início e etapa que começa antes da anterior.
 * "A validar" e célula vazia não são alerta; aparecem como estão.
 */
export function alertasEtapa(projeto: Projeto, indice: number): string[] {
  const etapa = projeto.etapas[indice];
  const alertas: string[] = [];
  if (ehData(etapa.inicio) && ehData(etapa.prazo) && etapa.prazo < etapa.inicio) alertas.push(`Prazo (${textoData(etapa.prazo)}) antes do início (${textoData(etapa.inicio)}).`);
  const anterior = projeto.etapas[indice - 1];
  if (anterior && ehData(anterior.inicio) && ehData(etapa.inicio) && etapa.inicio < anterior.inicio) alertas.push(`Começa (${textoData(etapa.inicio)}) antes da etapa anterior (${textoData(anterior.inicio)}).`);
  return alertas;
}

/** Datas da etapa que valem no calendário: as duas (ou a que houver); com o prazo antes do início, nenhuma (fica no alerta). */
export function datasDaEtapa(etapa: Etapa): string[] {
  const datas = [etapa.inicio, etapa.prazo].filter(ehData);
  return datas.length === 2 && datas[1] < datas[0] ? [] : datas;
}

/** Período do projeto: a menor e a maior data das etapas (as de `datasDaEtapa`). */
export function periodoProjeto(projeto: Projeto): { inicio: string | null; fim: string | null } {
  const datas = projeto.etapas.flatMap(datasDaEtapa).sort();
  return { inicio: datas[0] ?? null, fim: datas[datas.length - 1] ?? null };
}

/** Situação do projeto: concluída com todas as etapas concluídas; senão, a mais urgente das etapas (na ordem de SITUACOES). */
export function situacaoProjeto(projeto: Projeto, hoje: string): Situacao {
  const situacoes = projeto.etapas.map((e) => situacaoEtapa(e, hoje));
  if (situacoes.every((s) => s === "concluida")) return "concluida";
  if (situacoes.includes("concluida") && situacoes.every((s) => s === "concluida" || s === "nao-iniciada")) return "andamento";
  return SITUACOES.find((s) => situacoes.includes(s)) ?? "nao-iniciada";
}

/** Responsáveis em ordem de quantidade de etapas (e de nome no empate). */
export function responsaveis(projetos: readonly Projeto[]): string[] {
  const contagem = new Map<string, number>();
  projetos.forEach((p) => p.etapas.forEach((e) => e.responsaveis.forEach((r) => contagem.set(r, (contagem.get(r) ?? 0) + 1))));
  return [...contagem.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR")).map(([nome]) => nome);
}

export type Filtros = { busca: string; objetivo: number | null; responsavel: string; situacoes: readonly Situacao[] };
export const FILTROS_VAZIOS: Filtros = { busca: "", objetivo: null, responsavel: "", situacoes: [] };
const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR");

/**
 * Projetos com as etapas que passam nos filtros (projeto sem etapa sai). A busca no nome do projeto mantém todas as
 * etapas dele; senão, vale a busca na etapa, no "Como fazer" e nos responsáveis.
 */
export function filtrarProjetos(projetos: readonly Projeto[], filtros: Filtros, hoje: string): Array<Projeto & { indices: number[] }> {
  const busca = normalizar(filtros.busca.trim());
  return projetos.flatMap((projeto) => {
    if (filtros.objetivo !== null && projeto.objetivo !== filtros.objetivo) return [];
    const projetoCasa = !busca || normalizar(`${projeto.id} ${projeto.nome}`).includes(busca);
    const indices = projeto.etapas.flatMap((etapa, i) => {
      if (filtros.responsavel && !etapa.responsaveis.includes(filtros.responsavel)) return [];
      if (filtros.situacoes.length && !filtros.situacoes.includes(situacaoEtapa(etapa, hoje))) return [];
      if (!projetoCasa && !normalizar(`${etapa.etapa} ${etapa.comoFazer} ${etapa.responsaveis.join(" ")}`).includes(busca)) return [];
      return [i];
    });
    return indices.length ? [{ ...projeto, etapas: indices.map((i) => projeto.etapas[i]), indices }] : [];
  });
}

/** Etapas por situação (para os contadores). */
export function contarSituacoes(projetos: readonly Projeto[], hoje: string): Record<Situacao, number> {
  const contagem = Object.fromEntries(SITUACOES.map((s) => [s, 0])) as Record<Situacao, number>;
  projetos.forEach((p) => p.etapas.forEach((e) => { contagem[situacaoEtapa(e, hoje)] += 1; }));
  return contagem;
}

/** Calendário: do 1º dia do mês da menor data ao último dia do mês da maior (hoje sempre dentro). */
export function intervaloCalendario(projetos: readonly Projeto[], hoje: string): { inicio: string; fim: string } {
  const datas = [hoje, ...projetos.flatMap((p) => p.etapas.flatMap(datasDaEtapa))].sort();
  const max = datas[datas.length - 1];
  const ano = Number(max.slice(0, 4));
  const mes = Number(max.slice(5, 7));
  return { inicio: `${datas[0].slice(0, 7)}-01`, fim: addDays(mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, "0")}-01`, -1) };
}

/** Faixas para barras que se sobrepõem (aba Responsáveis): cada barra vai para a primeira faixa livre. */
export function faixas<T extends { inicio: string; fim: string }>(itens: readonly T[]): Array<T & { faixa: number }> {
  const fimDaFaixa: string[] = [];
  return [...itens].sort((a, b) => a.inicio.localeCompare(b.inicio) || a.fim.localeCompare(b.fim)).map((item) => {
    let faixa = fimDaFaixa.findIndex((fim) => fim < item.inicio);
    if (faixa < 0) faixa = fimDaFaixa.length;
    fimDaFaixa[faixa] = item.fim;
    return { ...item, faixa };
  });
}
