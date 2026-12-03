import type { EtiquetaStatus } from "../cronograma-logistica/domain/status";
import { addDays, inclusiveCivilDays } from "../cronograma-obras/domain/temporal";

/**
 * Gestão de Projetos (/gestao/projetos): o plano de ação estratégico em Objetivo → Projeto → Etapa,
 * no lugar de Contrato → LOTE do CronoObra. Contas puras (situação, período, alertas de data e filtros) e a leitura do
 * documento de gestao-projetos, sem React nem Firebase. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md.
 */
export type Objetivo = { numero: number; titulo: string };
/** Data da etapa: AAAA-MM-DD, "A validar" (como veio do Excel) ou null (vazia). */
export type DataPlano = string | null;
/**
 * Responsável: o UID em funcionarios e o nome gravado junto (a tela não depende de a pessoa continuar ativa). uid null:
 * só o nome, para quem não tem cadastro (decisão do responsável, 2026-12-02: Mariana, até ganhar o UID, e a Planacon).
 */
export type Pessoa = { uid: string | null; nome: string };
/** Chave da pessoa nos filtros e nas listas: o UID ou, sem ele, o nome. */
export const chavePessoa = (p: Pessoa) => p.uid ?? `nome:${p.nome}`;
/** Etapa: `id` é a chave no mapa etapas; `status` é o id de uma etiqueta (gestao-projetos-config/status). */
export type Etapa = {
  id: string; etapa: string; comoFazer: string; responsaveis: readonly Pessoa[]; inicio: DataPlano; prazo: DataPlano;
  status: string; ordem: number; adiamento: string;
};
/** Projeto: `docId` é o id do documento; `id` é o número do projeto no plano (o "ID" do Excel). */
export type Projeto = { docId: string; id: number; objetivo: number; objetivoTitulo: string; nome: string; etapas: readonly Etapa[] };

/** Ids das etiquetas que a situação lê; as três do Excel são a lista inicial, que se edita como no CronoLog. */
export const STATUS_NAO_INICIADO = "nao-iniciado";
export const STATUS_ANDAMENTO = "em-andamento";
export const STATUS_CONCLUIDO = "concluido";
export const ETIQUETAS_PADRAO: readonly EtiquetaStatus[] = [
  { id: STATUS_NAO_INICIADO, nome: "Não iniciado", cor: "#8191a7" },
  { id: STATUS_ANDAMENTO, nome: "Em andamento", cor: "#c99d5e" },
  { id: STATUS_CONCLUIDO, nome: "Concluído", cor: "#69bf88" },
];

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
  if (etapa.status === STATUS_CONCLUIDO) return "concluida";
  if (ehData(etapa.prazo) && etapa.prazo < hoje) return "atrasada";
  if (etapa.status === STATUS_ANDAMENTO) return "andamento";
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
export function responsaveis(projetos: readonly Projeto[]): Pessoa[] {
  const contagem = new Map<string, { pessoa: Pessoa; etapas: number }>();
  projetos.forEach((p) => p.etapas.forEach((e) => e.responsaveis.forEach((r) => {
    const atual = contagem.get(chavePessoa(r));
    contagem.set(chavePessoa(r), { pessoa: atual?.pessoa ?? r, etapas: (atual?.etapas ?? 0) + 1 });
  })));
  return [...contagem.values()].sort((a, b) => b.etapas - a.etapas || a.pessoa.nome.localeCompare(b.pessoa.nome, "pt-BR")).map((c) => c.pessoa);
}

export const nomesDe = (pessoas: readonly Pessoa[]) => pessoas.map((p) => p.nome).join(" + ");

/** Objetivos dos projetos, em ordem de número. */
export function objetivosDe(projetos: readonly Projeto[]): Objetivo[] {
  const mapa = new Map<number, string>();
  projetos.forEach((p) => { if (!mapa.has(p.objetivo)) mapa.set(p.objetivo, p.objetivoTitulo); });
  return [...mapa.entries()].sort((a, b) => a[0] - b[0]).map(([numero, titulo]) => ({ numero, titulo }));
}

/** `responsavel` é a chave da pessoa (chavePessoa). */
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
      if (filtros.responsavel && !etapa.responsaveis.some((r) => chavePessoa(r) === filtros.responsavel)) return [];
      if (filtros.situacoes.length && !filtros.situacoes.includes(situacaoEtapa(etapa, hoje))) return [];
      if (!projetoCasa && !normalizar(`${etapa.etapa} ${etapa.comoFazer} ${nomesDe(etapa.responsaveis)}`).includes(busca)) return [];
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

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const inteiro = (v: unknown, padrao: number) => (typeof v === "number" && Number.isInteger(v) ? v : padrao);
const dataPlano = (v: unknown): DataPlano => (typeof v === "string" && (ehData(v) || v === "A validar") ? v : null);
const pessoas = (v: unknown): Pessoa[] => (Array.isArray(v)
  ? v.flatMap((p) => {
    if (!p || typeof p !== "object") return [];
    const uid = typeof p.uid === "string" && p.uid ? p.uid : null;
    const nome = texto(p.nome) || uid;
    return nome ? [{ uid, nome }] : [];
  })
  : []);

/** Documento de gestao-projetos → Projeto, com as etapas na ordem (`ordem`, depois o id). */
export function projetoDoDocumento(docId: string, d: Record<string, unknown>): Projeto {
  const objetivo = (d.objetivo ?? {}) as Record<string, unknown>;
  const etapas = Object.entries((d.etapas ?? {}) as Record<string, Record<string, unknown> | null>)
    .flatMap(([id, e]) => (e && typeof e === "object" ? [{
      id,
      etapa: texto(e.nome),
      comoFazer: texto(e.comoFazer),
      responsaveis: pessoas(e.responsaveis),
      inicio: dataPlano(e.inicio),
      prazo: dataPlano(e.prazo),
      status: texto(e.status),
      ordem: inteiro(e.ordem, 0),
      adiamento: texto(e.adiamento),
    }] : []))
    .sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id));
  return { docId, id: inteiro(d.numero, 0), objetivo: inteiro(objetivo.numero, 0), objetivoTitulo: texto(objetivo.titulo), nome: texto(d.nome), etapas };
}

/**
 * O campo participantes do projeto (2026-12-03): os UIDs dos responsáveis de todas as etapas, sem repetir e em ordem.
 * Quem está só com o nome (uid null) fica fora. Quem está na lista lê o projeto, mesmo sem a área gestao (Rules).
 */
export const participantesDe = (etapas: readonly { responsaveis: readonly Pessoa[] }[]) =>
  [...new Set(etapas.flatMap((e) => e.responsaveis.flatMap((r) => (r.uid ? [r.uid] : []))))].sort();

/** Projeto visto por um participante (Home, coluna Meus projetos): a próxima etapa dele ainda não concluída, pelo prazo. */
export type MeuProjeto = { projeto: Projeto; proxima: Etapa | null; atrasada: boolean };

/**
 * Os projetos da pessoa para a Home: a próxima etapa dela não concluída (a de prazo mais cedo; sem prazo, por último) e
 * se está com o prazo vencido. Ordem: as atrasadas e as de prazo mais próximo primeiro; projetos com tudo concluído no fim.
 */
export function meusProjetos(projetos: readonly Projeto[], uid: string, hoje: string): MeuProjeto[] {
  const chavePrazo = (e: Etapa | null) => (e && ehData(e.prazo) ? e.prazo : "9999-99-99");
  return projetos.map((projeto) => {
    const minhas = projeto.etapas.filter((e) => e.status !== STATUS_CONCLUIDO && e.responsaveis.some((r) => r.uid === uid));
    const proxima = [...minhas].sort((a, b) => chavePrazo(a).localeCompare(chavePrazo(b)) || a.ordem - b.ordem)[0] ?? null;
    return { projeto, proxima, atrasada: proxima !== null && situacaoEtapa(proxima, hoje) === "atrasada" };
  }).sort((a, b) => Number(!a.proxima) - Number(!b.proxima) || chavePrazo(a.proxima).localeCompare(chavePrazo(b.proxima)) || a.projeto.id - b.projeto.id);
}

/** Projetos em ordem de objetivo e de número. */
export const ordenarProjetos = (projetos: readonly Projeto[]) => [...projetos].sort((a, b) => a.objetivo - b.objetivo || a.id - b.id);

/** Ordem da etapa nova: depois da última. */
export const proximaOrdem = (projeto: Projeto) => projeto.etapas.reduce((max, e) => Math.max(max, e.ordem + 1), 0);
