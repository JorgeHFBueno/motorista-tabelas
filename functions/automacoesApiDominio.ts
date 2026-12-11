// Regras da API da Central dos robôs (automacoesApi.ts), sem Firestore, para serem testadas: a chave, a conferência de
// cada envio do vigia (cadastro, volta, caderno de casos, diagnóstico) e o aviso no sino do problema que fica aberto.
// O vigia do Samuel lê os robôs na máquina do robô e, no fim de cada volta, manda o que viu; a WEB guarda e mostra.
// Campo desconhecido não derruba o envio (pedido do Samuel, 2026-12-11): é ignorado e volta em `camposIgnorados`.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
import { createHash } from 'node:crypto';
import { veArea } from './credenciais.js';

type AnyRecord = Record<string, any>;

/** Chave: "auto_" + 40 letras e números (gerada em Cadastros → APIs, seção Central dos robôs, só adm2). */
export const formatoChaveAutomacoes = (chave: unknown): chave is string => typeof chave === 'string' && /^auto_[A-Za-z0-9]{40}$/.test(chave);
/** O banco guarda só o SHA-256 da chave (id do documento em automacoes-chaves-api), nunca a chave. */
export const hashChaveAutomacoes = (chave: string) => createHash('sha256').update(chave).digest('hex');

/** Quem a chave representa: chave não revogada de um funcionário ativo que vê a área Central dos robôs (ou adm2). */
export function pessoaDaChaveAutomacoes(registro: AnyRecord | undefined, funcionario: AnyRecord | undefined): { uid: string; nome: string; adm2: boolean } | null {
  if (!registro || registro.revogada_em || typeof registro.uid !== 'string' || !registro.uid) return null;
  if (!veArea(funcionario, 'automacoes')) return null;
  return { uid: registro.uid, nome: String(funcionario.nome ?? registro.nome ?? ''), adm2: (funcionario.perfis as AnyRecord | undefined)?.adm2 === true };
}

/** Envio que não pode ser aceito como veio (vira 400 com a mensagem). */
export class EntradaInvalida extends Error {}

export const FORMATO = 1;
/** Os estados do vigia. Os três últimos aparecem em cinza na tela. */
export const ESTADOS = ['ok', 'falha', 'nao_rodou', 'rodando', 'aguardando', 'fora_do_dia', 'sem_dados', 'desligado'] as const;
export type Estado = typeof ESTADOS[number];
export const ESTADOS_ETAPA = [...ESTADOS, 'pulada'] as const;
export const AUTONOMIAS = ['sugerir', 'sozinho', 'nunca'] as const;

export const LIMITES = {
  robos: 60, agenda: 20, etapas: 20, acoes: 20, rodadas: 30, problemas: 30, casos: 300, saidas: 20, passos: 10, ids: 100,
  nome: 120, descricao: 1000, caminho: 300, resumo: 300, titulo: 300, longo: 2000, passo: 500, log: 8000, ficha: 4000, rotulo: 80, valor: 200,
};
/** Rodadas ficam 90 dias (campo `expiraEm`, política de TTL do Firestore). */
export const DIAS_DE_RODADA = 90;
/** O problema aberto há 30 minutos sem ninguém pegar vai para o sino (como o e-mail do vigia). */
export const MINUTOS_PARA_AVISAR = 30;

/** Ids do vigia: robô, etapa, ação, rodada, problema e ficha (letras, números, `-`, `_` e `.`). */
export const idValido = (v: unknown, max = 40): v is string => typeof v === 'string' && v.length <= max && /^[a-z0-9][a-z0-9._-]*$/i.test(v);

// ---------------------------------------------------------------- leitura do corpo

/** Lê um objeto do corpo e anota os campos fora da lista (o caminho vai para `camposIgnorados`). */
class Leitor {
  readonly ignorados: string[] = [];

  objeto(v: unknown, onde: string, campos: readonly string[]): AnyRecord {
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new EntradaInvalida(`${onde}: esperado um objeto.`);
    for (const k of Object.keys(v)) if (!campos.includes(k)) this.ignorados.push(`${onde}.${k}`);
    return v as AnyRecord;
  }
}

function texto(v: unknown, onde: string, max: number, obrigatorio = false): string | null {
  if (v === undefined || v === null || v === '') {
    if (obrigatorio) throw new EntradaInvalida(`${onde}: obrigatório.`);
    return null;
  }
  if (typeof v !== 'string') throw new EntradaInvalida(`${onde}: esperado texto.`);
  const t = v.trim();
  if (!t && obrigatorio) throw new EntradaInvalida(`${onde}: obrigatório.`);
  if (t.length > max) throw new EntradaInvalida(`${onde}: passa de ${max} caracteres.`);
  return t || null;
}

function lista(v: unknown, onde: string, max: number): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new EntradaInvalida(`${onde}: esperada uma lista.`);
  if (v.length > max) throw new EntradaInvalida(`${onde}: mais de ${max} itens.`);
  return v;
}

function id(v: unknown, onde: string, max = 40): string {
  if (!idValido(v, max)) throw new EntradaInvalida(`${onde}: id inválido (letras, números, "-", "_" e "." até ${max}).`);
  return v;
}

function ids(v: unknown, onde: string, max: number, tamanho = 40): string[] {
  return [...new Set(lista(v, onde, max).map((x, i) => id(x, `${onde}[${i}]`, tamanho)))];
}

/** Horário ISO 8601 com fuso ("2026-12-10T07:20:00-03:00" ou "…Z"). */
export function horario(v: unknown, onde: string, obrigatorio = true): Date | null {
  if (v === undefined || v === null) {
    if (obrigatorio) throw new EntradaInvalida(`${onde}: obrigatório.`);
    return null;
  }
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v)) {
    throw new EntradaInvalida(`${onde}: horário ISO 8601 com fuso, ex.: 2026-12-10T07:20:00-03:00.`);
  }
  const d = new Date(v);
  if (!Number.isFinite(d.getTime())) throw new EntradaInvalida(`${onde}: horário inválido.`);
  return d;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
function dias(v: unknown, onde: string): number[] {
  const d = lista(v, onde, 7);
  if (!d.length || d.some((x) => !Number.isInteger(x) || (x as number) < 0 || (x as number) > 6)) throw new EntradaInvalida(`${onde}: dias de 0 (domingo) a 6.`);
  return [...new Set(d as number[])].sort();
}

function agenda(v: unknown, onde: string, l: Leitor): AnyRecord[] | null {
  if (v === null || v === undefined) return null;
  return lista(v, onde, LIMITES.agenda).map((p, i) => {
    const o = `${onde}[${i}]`;
    const parte = l.objeto(p, o, ['tipo', 'horas', 'minutos', 'das', 'ate', 'dias']);
    if (parte.tipo === 'horarios') {
      const horas = lista(parte.horas, `${o}.horas`, 48);
      if (!horas.length || horas.some((h) => typeof h !== 'string' || !HORA.test(h))) throw new EntradaInvalida(`${o}.horas: horários HH:MM.`);
      return { tipo: 'horarios', horas: [...new Set(horas as string[])].sort(), dias: dias(parte.dias, `${o}.dias`) };
    }
    if (parte.tipo === 'intervalo') {
      if (!Number.isInteger(parte.minutos) || parte.minutos < 1 || parte.minutos > 720) throw new EntradaInvalida(`${o}.minutos: de 1 a 720.`);
      if (typeof parte.das !== 'string' || !HORA.test(parte.das) || typeof parte.ate !== 'string' || !HORA.test(parte.ate) || parte.ate < parte.das) {
        throw new EntradaInvalida(`${o}: "das" e "ate" em HH:MM, com "ate" depois de "das".`);
      }
      return { tipo: 'intervalo', minutos: parte.minutos, das: parte.das, ate: parte.ate, dias: dias(parte.dias, `${o}.dias`) };
    }
    throw new EntradaInvalida(`${o}.tipo: "horarios" ou "intervalo".`);
  });
}

function formato(corpo: AnyRecord) {
  if (corpo.formato !== FORMATO) throw new EntradaInvalida(`"formato": ${FORMATO}.`);
}

// ---------------------------------------------------------------- PUT /cadastro

export type RoboCadastro = {
  id: string; nome: string; descricao: string | null; tecnologia: string | null; agenda: AnyRecord[] | null; tarefa: string | null;
  comando: string | null; pasta: string | null; log: string | null; relatorios: string | null; grava: boolean | null; sensivel: boolean;
  dependeDe: string[]; etapas: { id: string; nome: string; script: string | null; grava: boolean }[];
  acoes: { id: string; nome: string; grava: boolean }[]; ativo: boolean;
};

/** O cadastro dos robôs (o robos.json sem segredos). */
export function conferirCadastro(corpo: unknown): { versao: string; robos: RoboCadastro[]; camposIgnorados: string[] } {
  const l = new Leitor();
  const c = l.objeto(corpo, 'cadastro', ['formato', 'versao', 'robos']);
  formato(c);
  const versao = texto(c.versao, 'versao', 128, true)!;
  const vistos = new Set<string>();
  const robos = lista(c.robos, 'robos', LIMITES.robos).map((r, i): RoboCadastro => {
    const o = `robos[${i}]`;
    const x = l.objeto(r, o, ['id', 'nome', 'descricao', 'tecnologia', 'agenda', 'tarefa', 'comando', 'pasta', 'log', 'relatorios', 'grava', 'sensivel', 'dependeDe', 'etapas', 'acoes', 'ativo']);
    const roboId = id(x.id, `${o}.id`);
    if (vistos.has(roboId)) throw new EntradaInvalida(`${o}.id: "${roboId}" repetido.`);
    vistos.add(roboId);
    const bool = (v: unknown, campo: string) => {
      if (v === undefined || v === null) return null;
      if (typeof v !== 'boolean') throw new EntradaInvalida(`${o}.${campo}: verdadeiro ou falso.`);
      return v;
    };
    return {
      id: roboId,
      nome: texto(x.nome, `${o}.nome`, LIMITES.nome, true)!,
      descricao: texto(x.descricao, `${o}.descricao`, LIMITES.descricao),
      tecnologia: texto(x.tecnologia, `${o}.tecnologia`, LIMITES.rotulo),
      agenda: agenda(x.agenda, `${o}.agenda`, l),
      tarefa: texto(x.tarefa, `${o}.tarefa`, LIMITES.nome),
      comando: texto(x.comando, `${o}.comando`, LIMITES.caminho),
      pasta: texto(x.pasta, `${o}.pasta`, LIMITES.caminho),
      log: texto(x.log, `${o}.log`, LIMITES.caminho),
      relatorios: texto(x.relatorios, `${o}.relatorios`, LIMITES.caminho),
      grava: bool(x.grava, 'grava'),
      sensivel: bool(x.sensivel, 'sensivel') ?? false,
      dependeDe: ids(x.dependeDe, `${o}.dependeDe`, LIMITES.robos),
      etapas: lista(x.etapas, `${o}.etapas`, LIMITES.etapas).map((e, k) => {
        const oe = `${o}.etapas[${k}]`;
        const et = l.objeto(e, oe, ['id', 'nome', 'script', 'grava']);
        return { id: id(et.id, `${oe}.id`), nome: texto(et.nome, `${oe}.nome`, LIMITES.nome, true)!, script: texto(et.script, `${oe}.script`, LIMITES.caminho), grava: et.grava === true };
      }),
      acoes: lista(x.acoes, `${o}.acoes`, LIMITES.acoes).map((a, k) => {
        const oa = `${o}.acoes[${k}]`;
        const ac = l.objeto(a, oa, ['id', 'nome', 'grava']);
        return { id: id(ac.id, `${oa}.id`), nome: texto(ac.nome, `${oa}.nome`, LIMITES.nome, true)!, grava: ac.grava === true };
      }),
      ativo: bool(x.ativo, 'ativo') ?? true,
    };
  });
  return { versao, robos, camposIgnorados: l.ignorados };
}

/** O cadastro novo, com os robôs que saíram dele mantidos como inativos (o histórico continua ligado a eles). */
export function cadastroComOsQueSairam(novos: RoboCadastro[], anteriores: unknown): RoboCadastro[] {
  const ant = Array.isArray(anteriores) ? (anteriores as RoboCadastro[]) : [];
  const ids_ = new Set(novos.map((r) => r.id));
  return [...novos, ...ant.filter((r) => r && typeof r.id === 'string' && !ids_.has(r.id)).map((r) => ({ ...r, ativo: false }))];
}

// ---------------------------------------------------------------- POST /voltas

export type Rodada = {
  id: string; robo: string; inicio: Date; fim: Date | null; estado: Estado; resumo: string | null;
  etapas: { id: string; estado: string; resumo: string | null }[]; saidas: { rotulo: string; valor: string }[];
  log: string | null; relatorio: string | null;
  agendador: { ultimaExecucao: Date | null; resultado: number | null; estadoTarefa: string | null } | null;
};
export type Problema = {
  id: string; robo: string; rodada: string | null; titulo: string; causa: string | null; oQueFazer: string[]; comoConferir: string | null;
  caso: string | null; acoes: string[];
};
export type Volta = {
  voltaEm: Date; vigia: { versao: string | null; maquina: string | null }; cadastroVersao: string | null;
  robos: { id: string; estado: Estado; rodada: string | null }[]; rodadas: Rodada[]; problemas: Problema[];
  tratados: { id: string; caso: string | null; em: Date | null }[]; fechadosRecebidos: string[]; camposIgnorados: string[];
};

const estado = (v: unknown, onde: string, permitidos: readonly string[] = ESTADOS): any => {
  if (typeof v !== 'string' || !permitidos.includes(v)) throw new EntradaInvalida(`${onde}: um de ${permitidos.join(', ')}.`);
  return v;
};

/** Uma volta do vigia: o estado de todos os robôs, as rodadas novas ou mudadas e os problemas novos. */
export function conferirVolta(corpo: unknown): Volta {
  const l = new Leitor();
  const v = l.objeto(corpo, 'volta', ['formato', 'voltaEm', 'vigia', 'cadastroVersao', 'robos', 'rodadas', 'problemas', 'tratados', 'fechadosRecebidos']);
  formato(v);
  const vigia = v.vigia === undefined || v.vigia === null ? {} : l.objeto(v.vigia, 'vigia', ['versao', 'maquina']);
  const robos = lista(v.robos, 'robos', LIMITES.robos).map((r, i) => {
    const o = `robos[${i}]`;
    const x = l.objeto(r, o, ['id', 'estado', 'rodada']);
    return { id: id(x.id, `${o}.id`), estado: estado(x.estado, `${o}.estado`), rodada: x.rodada === undefined || x.rodada === null ? null : id(x.rodada, `${o}.rodada`, LIMITES.ids) };
  });
  if (new Set(robos.map((r) => r.id)).size !== robos.length) throw new EntradaInvalida('robos: id repetido.');
  const rodadas = lista(v.rodadas, 'rodadas', LIMITES.rodadas).map((r, i): Rodada => {
    const o = `rodadas[${i}]`;
    const x = l.objeto(r, o, ['id', 'robo', 'inicio', 'fim', 'estado', 'resumo', 'etapas', 'saidas', 'log', 'relatorio', 'agendador']);
    const ag = x.agendador === undefined || x.agendador === null ? null : l.objeto(x.agendador, `${o}.agendador`, ['ultimaExecucao', 'resultado', 'estadoTarefa']);
    if (ag && ag.resultado !== undefined && ag.resultado !== null && !Number.isInteger(ag.resultado)) throw new EntradaInvalida(`${o}.agendador.resultado: número inteiro.`);
    return {
      id: id(x.id, `${o}.id`, LIMITES.ids),
      robo: id(x.robo, `${o}.robo`),
      inicio: horario(x.inicio, `${o}.inicio`)!,
      fim: horario(x.fim, `${o}.fim`, false),
      estado: estado(x.estado, `${o}.estado`),
      resumo: texto(x.resumo, `${o}.resumo`, LIMITES.resumo),
      etapas: lista(x.etapas, `${o}.etapas`, LIMITES.etapas).map((e, k) => {
        const oe = `${o}.etapas[${k}]`;
        const et = l.objeto(e, oe, ['id', 'estado', 'resumo']);
        return { id: id(et.id, `${oe}.id`), estado: estado(et.estado, `${oe}.estado`, ESTADOS_ETAPA), resumo: texto(et.resumo, `${oe}.resumo`, LIMITES.resumo) };
      }),
      saidas: lista(x.saidas, `${o}.saidas`, LIMITES.saidas).map((s, k) => {
        const os = `${o}.saidas[${k}]`;
        const sa = l.objeto(s, os, ['rotulo', 'valor']);
        return { rotulo: texto(sa.rotulo, `${os}.rotulo`, LIMITES.rotulo, true)!, valor: texto(sa.valor, `${os}.valor`, LIMITES.valor, true)! };
      }),
      log: texto(x.log, `${o}.log`, LIMITES.log),
      relatorio: texto(x.relatorio, `${o}.relatorio`, LIMITES.caminho),
      agendador: ag ? {
        ultimaExecucao: horario(ag.ultimaExecucao, `${o}.agendador.ultimaExecucao`, false),
        resultado: ag.resultado ?? null,
        estadoTarefa: texto(ag.estadoTarefa, `${o}.agendador.estadoTarefa`, LIMITES.rotulo),
      } : null,
    };
  });
  if (new Set(rodadas.map((r) => r.id)).size !== rodadas.length) throw new EntradaInvalida('rodadas: id repetido.');
  const problemas = lista(v.problemas, 'problemas', LIMITES.problemas).map((p, i): Problema => {
    const o = `problemas[${i}]`;
    const x = l.objeto(p, o, ['id', 'robo', 'rodada', 'titulo', 'causa', 'oQueFazer', 'comoConferir', 'caso', 'acoes']);
    return {
      id: id(x.id, `${o}.id`, LIMITES.ids),
      robo: id(x.robo, `${o}.robo`),
      rodada: x.rodada === undefined || x.rodada === null ? null : id(x.rodada, `${o}.rodada`, LIMITES.ids),
      titulo: texto(x.titulo, `${o}.titulo`, LIMITES.titulo, true)!,
      ...conferirExplicacao(x, o),
      acoes: ids(x.acoes, `${o}.acoes`, LIMITES.acoes),
    };
  });
  const tratados = lista(v.tratados, 'tratados', LIMITES.ids).map((t, i) => {
    const o = `tratados[${i}]`;
    const x = l.objeto(t, o, ['id', 'caso', 'em']);
    return { id: id(x.id, `${o}.id`, LIMITES.ids), caso: x.caso === undefined || x.caso === null ? null : id(x.caso, `${o}.caso`, LIMITES.ids), em: horario(x.em, `${o}.em`, false) };
  });
  return {
    voltaEm: horario(v.voltaEm, 'voltaEm')!,
    vigia: { versao: texto(vigia.versao, 'vigia.versao', LIMITES.rotulo), maquina: texto(vigia.maquina, 'vigia.maquina', LIMITES.rotulo) },
    cadastroVersao: texto(v.cadastroVersao, 'cadastroVersao', 128),
    robos, rodadas, problemas, tratados,
    fechadosRecebidos: ids(v.fechadosRecebidos, 'fechadosRecebidos', LIMITES.ids, LIMITES.ids),
    camposIgnorados: l.ignorados,
  };
}

/** Causa, passos, como conferir e caso: opcionais (um caso novo, sem ficha, ainda não tem conserto). */
function conferirExplicacao(x: AnyRecord, o: string) {
  const passos = lista(x.oQueFazer, `${o}.oQueFazer`, LIMITES.passos).map((p, k) => texto(p, `${o}.oQueFazer[${k}]`, LIMITES.passo, true)!);
  return {
    causa: texto(x.causa, `${o}.causa`, LIMITES.longo),
    oQueFazer: passos,
    comoConferir: texto(x.comoConferir, `${o}.comoConferir`, LIMITES.longo),
    caso: x.caso === undefined || x.caso === null ? null : id(x.caso, `${o}.caso`, LIMITES.ids),
  };
}

/**
 * Estado gravado por robô na volta: o da volta, com os dados da rodada quando ela veio junto; senão, os de antes (da mesma
 * rodada). Leva também as etapas e as saídas, para o painel não ler as rodadas; robô sensível, sem resumo nem saídas.
 */
export function estadoDosRobos(volta: Volta, anterior: unknown, sensiveis: ReadonlySet<string> = new Set()): Record<string, AnyRecord> {
  const antes = anterior && typeof anterior === 'object' ? (anterior as Record<string, AnyRecord>) : {};
  const rodadas = new Map(volta.rodadas.map((r) => [r.id, r]));
  const novo: Record<string, AnyRecord> = {};
  for (const r of volta.robos) {
    const velho = antes[r.id] ?? {};
    const rodada = r.rodada ? rodadas.get(r.rodada) : undefined;
    const mesma = r.rodada !== null && r.rodada === velho.rodada;
    novo[r.id] = {
      estado: r.estado,
      // Enquanto roda, a tela mostra a cor de antes.
      anterior: r.estado === 'rodando' ? (velho.estado === 'rodando' ? velho.anterior ?? null : velho.estado ?? null) : null,
      rodada: r.rodada,
      inicio: rodada ? rodada.inicio : mesma ? velho.inicio ?? null : null,
      fim: rodada ? rodada.fim : mesma ? velho.fim ?? null : null,
      resumo: sensiveis.has(r.id) ? null : rodada ? rodada.resumo : mesma ? velho.resumo ?? null : null,
      etapas: rodada ? rodada.etapas : mesma ? velho.etapas ?? [] : [],
      saidas: sensiveis.has(r.id) ? [] : rodada ? rodada.saidas : mesma ? velho.saidas ?? [] : [],
    };
  }
  return novo;
}

/** Data de expiração da rodada (TTL): 90 dias depois do início. */
export const expiraEm = (inicio: Date) => new Date(inicio.getTime() + DIAS_DE_RODADA * 86_400_000);

// ---------------------------------------------------------------- PUT /casos

export type Caso = {
  id: string; nome: string; robos: string[]; sintoma: string | null; causa: string | null; conserto: string | null; comando: string | null;
  comoConferir: string | null; autonomia: string | null; ocorrencias: number; ultimaEm: Date | null; rascunho: boolean;
};

/** O caderno de casos inteiro (uma entrada por ficha), escrito sem dados pessoais. */
export function conferirCasos(corpo: unknown): { casos: Caso[]; camposIgnorados: string[] } {
  const l = new Leitor();
  const c = l.objeto(corpo, 'casos', ['formato', 'casos']);
  formato(c);
  const vistos = new Set<string>();
  const casos = lista(c.casos, 'casos', LIMITES.casos).map((x0, i): Caso => {
    const o = `casos[${i}]`;
    const x = l.objeto(x0, o, ['id', 'nome', 'robos', 'sintoma', 'causa', 'conserto', 'comando', 'comoConferir', 'autonomia', 'ocorrencias', 'ultimaEm', 'rascunho']);
    const casoId = id(x.id, `${o}.id`, LIMITES.ids);
    if (vistos.has(casoId)) throw new EntradaInvalida(`${o}.id: "${casoId}" repetido.`);
    vistos.add(casoId);
    if (x.autonomia !== undefined && x.autonomia !== null && !AUTONOMIAS.includes(x.autonomia)) throw new EntradaInvalida(`${o}.autonomia: ${AUTONOMIAS.join(', ')}.`);
    if (x.ocorrencias !== undefined && x.ocorrencias !== null && (!Number.isInteger(x.ocorrencias) || x.ocorrencias < 0)) throw new EntradaInvalida(`${o}.ocorrencias: inteiro de 0 para cima.`);
    return {
      id: casoId,
      nome: texto(x.nome, `${o}.nome`, LIMITES.titulo, true)!,
      robos: ids(x.robos, `${o}.robos`, LIMITES.robos),
      sintoma: texto(x.sintoma, `${o}.sintoma`, LIMITES.ficha),
      causa: texto(x.causa, `${o}.causa`, LIMITES.ficha),
      conserto: texto(x.conserto, `${o}.conserto`, LIMITES.ficha),
      comando: texto(x.comando, `${o}.comando`, LIMITES.ficha),
      comoConferir: texto(x.comoConferir, `${o}.comoConferir`, LIMITES.ficha),
      autonomia: x.autonomia ?? null,
      ocorrencias: x.ocorrencias ?? 0,
      ultimaEm: horario(x.ultimaEm, `${o}.ultimaEm`, false),
      rascunho: x.rascunho === true,
    };
  });
  return { casos, camposIgnorados: l.ignorados };
}

/** Marca de conteúdo da ficha: grava só as que mudaram. */
export const marcaDoCaso = (c: Caso) => createHash('sha256').update(JSON.stringify({ ...c, ultimaEm: c.ultimaEm?.toISOString() ?? null })).digest('hex').slice(0, 32);

// ---------------------------------------------------------------- PUT /problemas/{id}/diagnostico (fase 1.5)

/** O diagnóstico que o chat do Samuel escreve no problema: o texto e, se houver, causa, passos, como conferir e caso. */
export function conferirDiagnostico(corpo: unknown) {
  const l = new Leitor();
  const x = l.objeto(corpo, 'diagnostico', ['formato', 'texto', 'causa', 'oQueFazer', 'comoConferir', 'caso']);
  formato(x);
  const d = { texto: texto(x.texto, 'texto', LIMITES.ficha), ...conferirExplicacao(x, 'diagnostico') };
  if (!d.texto && !d.causa && !d.oQueFazer.length && !d.comoConferir) throw new EntradaInvalida('Mande ao menos "texto", "causa", "oQueFazer" ou "comoConferir".');
  return { diagnostico: d, camposIgnorados: l.ignorados };
}

// ---------------------------------------------------------------- sino

/** Problemas abertos há 30 minutos ou mais que ainda não foram para o sino. */
export function problemasParaAvisar(problemas: { id: string; data: AnyRecord }[], agora: Date): { id: string; data: AnyRecord }[] {
  const limite = agora.getTime() - MINUTOS_PARA_AVISAR * 60_000;
  return problemas.filter(({ data }) => {
    const aberto = data.abertoEm && typeof data.abertoEm.toDate === 'function' ? data.abertoEm.toDate() : data.abertoEm;
    return data.status === 'aberto' && !data.avisadoEm && aberto instanceof Date && aberto.getTime() <= limite;
  });
}

/** Quem recebe: funcionários ativos que veem a área (o adm2 vê todas). */
export const destinatariosDoAviso = (funcionarios: { id: string; data: AnyRecord | undefined }[]) =>
  [...new Set(funcionarios.filter((f) => veArea(f.data, 'automacoes')).map((f) => f.id))];

/** O aviso no sino (avisos/{uid}/itens), sem o criadoEm (hora do servidor, posta na gravação). */
export function avisoDoProblema(problemaId: string, problema: AnyRecord, nomeDoRobo: string | null) {
  return {
    area: 'automacoes', tipo: 'automacoes_problema',
    titulo: `Robô com problema há ${MINUTOS_PARA_AVISAR} min: ${nomeDoRobo || problema.robo}`.slice(0, 120),
    mensagem: String(problema.titulo ?? '').slice(0, 300),
    rota: `/automacoes/${problema.robo}`, local: 'Central dos robôs',
    origem: { colecao: 'automacoes-problemas', id: problemaId },
    lida: false,
  };
}

/** Id estável por problema e pessoa: a nova tentativa não repete o aviso. */
export const idAvisoDoProblema = (problemaId: string, uid: string) =>
  `aut_${createHash('sha256').update(`${problemaId}|${uid}`).digest('hex').slice(0, 28)}`;
