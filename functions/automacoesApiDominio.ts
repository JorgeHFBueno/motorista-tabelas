// Regras da API da Central dos robôs (automacoesApi.ts), sem Firestore, para serem testadas: a chave, a conferência de
// cada envio do vigia e do chat (cadastro, volta, rodada avulsa, revisão, correção, caderno de casos, diagnóstico) e os avisos
// no sino: o problema que fica aberto, o gerente (o chat) fora do ar e o vigia sem sinal (automacoesVigia.ts).
// O vigia do Samuel lê os robôs na máquina do robô e, no fim de cada volta, manda o que viu; a WEB guarda e mostra.
// Campo desconhecido não derruba o envio (pedido do Samuel, 2026-12-11): é ignorado e volta em `camposIgnorados`.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
import { createHash } from 'node:crypto';
import { editaArea, veArea } from './credenciais.js';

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
/** Quem contou a rodada: o próprio robô (o invólucro registrar.py) ou o vigia, pelo log e pelo Agendador. */
export const ORIGENS = ['registro', 'vigia'] as const;
export const MOTIVOS = ['tarefa_desligada', 'maquina_desligada', 'sem_logon', 'nao_iniciou', 'desconhecido'] as const;
export const AUTONOMIAS = ['sugerir', 'sozinho', 'nunca'] as const;

export const LIMITES = {
  robos: 60, agenda: 20, etapas: 20, acoes: 20, rodadas: 30, problemas: 30, casos: 300, saidas: 20, passos: 10, ids: 100,
  nota: 500, nome: 120, descricao: 1000, caminho: 300, resumo: 300, titulo: 300, longo: 2000, passo: 500, log: 8000, ficha: 4000, rotulo: 80, valor: 200,
};
/** Rodadas ficam 90 dias (campo `expiraEm`, política de TTL do Firestore). */
export const DIAS_DE_RODADA = 90;
/** O problema aberto há 30 minutos sem ninguém pegar vai para o sino (como o e-mail do vigia). */
export const MINUTOS_PARA_AVISAR = 30;
/** Vigia sem volta há mais de 15 minutos está sem sinal (a mesma regra da tela, adaptar.ts). */
export const MINUTOS_SEM_SINAL = 15;
/** O horário do vigia, em Brasília (seg a sex): o gerente fora do ar e o vigia sem sinal só avisam dentro dele. */
export const HORARIO_DO_VIGIA = { inicio: '07:30', fim: '18:00' };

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

export type Motivo = { tipo: typeof MOTIVOS[number]; texto: string | null };
export type Rodada = {
  id: string; robo: string; inicio: Date; fim: Date | null; estado: Estado; resumo: string | null;
  etapas: { id: string; estado: string; resumo: string | null }[]; saidas: { rotulo: string; valor: string }[];
  log: string | null; relatorio: string | null;
  agendador: { ultimaExecucao: Date | null; resultado: number | null; estadoTarefa: string | null } | null;
  /** `prevista`: o id do horário (as tentativas do mesmo horário ficam juntas na tela). `codigo`: o de saída do comando. */
  origem: typeof ORIGENS[number]; prevista: string | null; codigo: number | null; erro: string | null; maquina: string | null; motivo: Motivo | null;
  /** Robô sem horário fixo: execuções seguidas no mesmo estado (e, na falha, com o mesmo erro) são uma rodada só, a 1ª. */
  trecho: Trecho | null;
};
/** O trecho (pedido do Samuel, 2026-12-15): de quando a quando e quantas execuções seguidas no mesmo estado. */
export type Trecho = { desde: Date; ultima: Date; execucoes: number };
export const MAX_EXECUCOES = 10_000;
export type Problema = {
  id: string; robo: string; rodada: string | null; titulo: string; causa: string | null; oQueFazer: string[]; comoConferir: string | null;
  caso: string | null; acoes: string[];
};
/** O gerente: o chat do Samuel que explica e corrige. `desde` é o último sinal dele, só quando está fora do ar. */
export type Gerente = { vivo: true; desde: null } | { vivo: false; desde: Date };
export type Volta = {
  voltaEm: Date; vigia: { versao: string | null; maquina: string | null }; cadastroVersao: string | null;
  robos: { id: string; estado: Estado; rodada: string | null; trecho: Trecho | null }[]; rodadas: Rodada[]; problemas: Problema[];
  tratados: { id: string; caso: string | null; em: Date | null }[]; fechadosRecebidos: string[]; gerente: Gerente | null; camposIgnorados: string[];
};

const estado = (v: unknown, onde: string, permitidos: readonly string[] = ESTADOS): any => {
  if (typeof v !== 'string' || !permitidos.includes(v)) throw new EntradaInvalida(`${onde}: um de ${permitidos.join(', ')}.`);
  return v;
};

const CAMPOS_RODADA = ['id', 'robo', 'inicio', 'fim', 'estado', 'resumo', 'etapas', 'saidas', 'log', 'relatorio', 'agendador',
  'origem', 'prevista', 'codigo', 'erro', 'maquina', 'motivo', 'trecho'] as const;

const inteiro = (v: unknown, onde: string): number | null => {
  if (v === undefined || v === null) return null;
  if (!Number.isInteger(v)) throw new EntradaInvalida(`${onde}: número inteiro.`);
  return v as number;
};

/** Por que o robô não rodou. Tipo fora da lista vira "desconhecido" (e é avisado), para um tipo novo não derrubar a volta. */
function conferirMotivo(v: unknown, estadoDaRodada: Estado, onde: string, l: Leitor): Motivo | null {
  if (v === undefined || v === null) return null;
  const x = l.objeto(v, onde, ['tipo', 'texto']);
  const motivo: Motivo = { tipo: MOTIVOS.includes(x.tipo) ? x.tipo : 'desconhecido', texto: texto(x.texto, `${onde}.texto`, LIMITES.resumo) };
  if (estadoDaRodada !== 'nao_rodou') { l.ignorados.push(onde); return null; }
  if (motivo.tipo !== x.tipo) l.ignorados.push(`${onde}.tipo`);
  return motivo;
}

/** O trecho: `desde` e `ultima` com fuso, `desde` até `ultima`, e de 1 a 10.000 execuções. */
function conferirTrecho(v: unknown, onde: string, l: Leitor): Trecho | null {
  if (v === undefined || v === null) return null;
  const x = l.objeto(v, onde, ['desde', 'ultima', 'execucoes']);
  const desde = horario(x.desde, `${onde}.desde`)!;
  const ultima = horario(x.ultima, `${onde}.ultima`)!;
  if (desde.getTime() > ultima.getTime()) throw new EntradaInvalida(`${onde}: desde depois da ultima.`);
  if (!Number.isInteger(x.execucoes) || x.execucoes < 1 || x.execucoes > MAX_EXECUCOES) throw new EntradaInvalida(`${onde}.execucoes: inteiro de 1 a ${MAX_EXECUCOES}.`);
  return { desde, ultima, execucoes: x.execucoes };
}

/** Uma rodada, da volta ou da rota avulsa (PUT /rodadas/{id}). */
function conferirRodada(r: unknown, o: string, l: Leitor, extras: readonly string[] = []): Rodada {
  const x = l.objeto(r, o, [...CAMPOS_RODADA, ...extras]);
  const ag = x.agendador === undefined || x.agendador === null ? null : l.objeto(x.agendador, `${o}.agendador`, ['ultimaExecucao', 'resultado', 'estadoTarefa']);
  const estadoDaRodada: Estado = estado(x.estado, `${o}.estado`);
  if (x.origem !== undefined && x.origem !== null && !ORIGENS.includes(x.origem)) throw new EntradaInvalida(`${o}.origem: um de ${ORIGENS.join(', ')}.`);
  return {
    id: id(x.id, `${o}.id`, LIMITES.ids),
    robo: id(x.robo, `${o}.robo`),
    inicio: horario(x.inicio, `${o}.inicio`)!,
    fim: horario(x.fim, `${o}.fim`, false),
    estado: estadoDaRodada,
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
      resultado: inteiro(ag.resultado, `${o}.agendador.resultado`),
      estadoTarefa: texto(ag.estadoTarefa, `${o}.agendador.estadoTarefa`, LIMITES.rotulo),
    } : null,
    origem: x.origem ?? 'vigia',
    prevista: x.prevista === undefined || x.prevista === null ? null : id(x.prevista, `${o}.prevista`, LIMITES.ids),
    codigo: inteiro(x.codigo, `${o}.codigo`),
    erro: texto(x.erro, `${o}.erro`, LIMITES.resumo)?.replace(/\s+/g, ' ') ?? null,
    maquina: texto(x.maquina, `${o}.maquina`, LIMITES.rotulo),
    motivo: conferirMotivo(x.motivo, estadoDaRodada, `${o}.motivo`, l),
    trecho: conferirTrecho(x.trecho, `${o}.trecho`, l),
  };
}

/** PUT /rodadas/{id}: uma rodada só, com o id no endereço (no corpo é opcional e tem de ser o mesmo). */
export function conferirRodadaAvulsa(idRodada: string, corpo: unknown): { rodada: Rodada; camposIgnorados: string[] } {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new EntradaInvalida('rodada: esperado um objeto.');
  const x = corpo as AnyRecord;
  formato(x);
  if (x.id !== undefined && x.id !== null && x.id !== idRodada) throw new EntradaInvalida('rodada.id: diferente do id do endereço.');
  const l = new Leitor();
  const rodada = conferirRodada({ ...x, id: idRodada }, 'rodada', l, ['formato']);
  return { rodada, camposIgnorados: l.ignorados };
}

/** Uma volta do vigia: o estado de todos os robôs, as rodadas novas ou mudadas e os problemas novos. */
export function conferirVolta(corpo: unknown): Volta {
  const l = new Leitor();
  const v = l.objeto(corpo, 'volta', ['formato', 'voltaEm', 'vigia', 'cadastroVersao', 'robos', 'rodadas', 'problemas', 'tratados', 'fechadosRecebidos', 'gerente']);
  formato(v);
  const vigia = v.vigia === undefined || v.vigia === null ? {} : l.objeto(v.vigia, 'vigia', ['versao', 'maquina']);
  const robos = lista(v.robos, 'robos', LIMITES.robos).map((r, i) => {
    const o = `robos[${i}]`;
    const x = l.objeto(r, o, ['id', 'estado', 'rodada', 'trecho']);
    const rodada = x.rodada === undefined || x.rodada === null ? null : id(x.rodada, `${o}.rodada`, LIMITES.ids);
    const trecho = conferirTrecho(x.trecho, `${o}.trecho`, l);
    if (trecho && !rodada) throw new EntradaInvalida(`${o}.trecho: precisa da rodada (a 1ª execução do trecho).`);
    return { id: id(x.id, `${o}.id`), estado: estado(x.estado, `${o}.estado`), rodada, trecho };
  });
  if (new Set(robos.map((r) => r.id)).size !== robos.length) throw new EntradaInvalida('robos: id repetido.');
  const rodadas = lista(v.rodadas, 'rodadas', LIMITES.rodadas).map((r, i) => conferirRodada(r, `rodadas[${i}]`, l));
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
    robos, rodadas, problemas, tratados, gerente: conferirGerente(v.gerente, l),
    fechadosRecebidos: ids(v.fechadosRecebidos, 'fechadosRecebidos', LIMITES.ids, LIMITES.ids),
    camposIgnorados: l.ignorados,
  };
}

function conferirGerente(v: unknown, l: Leitor): Gerente | null {
  if (v === undefined || v === null) return null;
  const x = l.objeto(v, 'gerente', ['vivo', 'desde']);
  if (typeof x.vivo !== 'boolean') throw new EntradaInvalida('gerente.vivo: verdadeiro ou falso.');
  return x.vivo ? { vivo: true, desde: null } : { vivo: false, desde: horario(x.desde, 'gerente.desde')! };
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

/** Robô sensível (hoje, o do ponto): só o estado e os horários; os textos, que podem trazer nome de gente, não ficam. */
export const semTextos = (r: Rodada): Rodada => ({
  ...r, resumo: null, saidas: [], log: null, erro: null, etapas: r.etapas.map((e) => ({ ...e, resumo: null })),
  motivo: r.motivo && { ...r.motivo, texto: null },
});

/** Timestamp do Firestore ou Date. */
const data = (v: unknown): Date | null => (v instanceof Date ? v : v && typeof (v as AnyRecord).toDate === 'function' ? (v as AnyRecord).toDate() : null);
/** O último momento conhecido de uma rodada: o fim ou, se ainda roda, o início. */
const momento = (r: AnyRecord): Date | null => data(r.fim) ?? data(r.inicio);

/**
 * A cor que a tela mostra enquanto o robô roda: o último estado de verdade. Quem está sem rodada (o horário de hoje não
 * chegou, não roda hoje, sem leitura) passa adiante a que já trazia; senão, todo robô ficaria amarelo ao começar.
 */
const SEM_COR = ['aguardando', 'fora_do_dia', 'sem_dados', 'desligado'];
const corDeAntes = (velho: AnyRecord): string | null =>
  (velho.estado === 'rodando' || (!velho.rodada && SEM_COR.includes(velho.estado)) ? velho.anterior : velho.estado) ?? null;

/** Estado de um robô: o da rodada, com as etapas e as saídas, para o painel não ler as rodadas. */
const estadoDaRodada = (r: Rodada, estadoDoRobo: Estado, velho: AnyRecord): AnyRecord => ({
  estado: estadoDoRobo, anterior: estadoDoRobo === 'rodando' ? corDeAntes(velho) : null, rodada: r.id,
  inicio: r.inicio, fim: r.fim, resumo: r.resumo, erro: r.erro, motivo: r.motivo, origem: r.origem, etapas: r.etapas, saidas: r.saidas,
});

/** A rodada registrada pelo robô que já terminou não volta a "rodando" (o id dela é só dela; o do vigia é o do horário). */
const jaTerminou = (guardada: AnyRecord | undefined, estadoNovo: string) =>
  estadoNovo === 'rodando' && guardada?.origem === 'registro' && !!guardada.fim;

/**
 * Estado gravado por robô na volta: o da volta, com os dados da rodada quando ela veio junto; senão, os de antes (da mesma
 * rodada). A rodada avulsa que chegou depois que a volta começou a ler (voltaEm) fica: a volta leu antes dela. Se a volta
 * já fala da mesma rodada, vale a volta (é o vigia que confere o log). Robô sensível, sem textos.
 */
export function estadoDosRobos(volta: Volta, anterior: unknown, sensiveis: ReadonlySet<string> = new Set()): Record<string, AnyRecord> {
  const antes = anterior && typeof anterior === 'object' ? (anterior as Record<string, AnyRecord>) : {};
  const rodadas = new Map(volta.rodadas.map((r) => [r.id, sensiveis.has(r.robo) ? semTextos(r) : r]));
  const novo: Record<string, AnyRecord> = {};
  for (const r of volta.robos) {
    const velho = antes[r.id] ?? {};
    const rodada = r.rodada ? rodadas.get(r.rodada) : undefined;
    const mesma = r.rodada !== null && r.rodada === velho.rodada;
    const avulsaEm = data(velho.avulsaEm);
    if (mesma ? jaTerminou(velho, r.estado) : avulsaEm && avulsaEm.getTime() >= volta.voltaEm.getTime()) {
      novo[r.id] = velho;
    } else if (rodada) {
      novo[r.id] = { ...estadoDaRodada(rodada, r.estado, velho), trecho: r.trecho };
    } else {
      const { inicio = null, fim = null, resumo = null, erro = null, motivo = null, origem = null, etapas = [], saidas = [] } = mesma ? velho : {};
      novo[r.id] = {
        estado: r.estado, anterior: r.estado === 'rodando' || (!r.rodada && SEM_COR.includes(r.estado)) ? corDeAntes(velho) : null,
        rodada: r.rodada, inicio, fim, resumo, erro, motivo, origem, etapas, saidas, trecho: r.trecho,
      };
    }
  }
  // Robô que a volta não trouxe sai do mapa, menos o que a rodada avulsa acabou de trazer.
  for (const [roboId, velho] of Object.entries(antes)) {
    const avulsaEm = data(velho?.avulsaEm);
    if (!novo[roboId] && avulsaEm && avulsaEm.getTime() >= volta.voltaEm.getTime()) novo[roboId] = velho;
  }
  return novo;
}

/**
 * A rodada avulsa pode gravar por cima da guardada? Não, se o robô já tinha registrado o fim e chega um "rodando"
 * atrasado, nem se o vigia já conferiu o log dela (veio na volta, terminada): o aviso do robô chegou depois.
 */
export const avulsaPodeGravar = (guardada: AnyRecord | undefined, nova: Rodada): boolean =>
  !jaTerminou(guardada, nova.estado) && !(guardada?.via === 'volta' && guardada.estado !== 'rodando');

/** A rodada da volta pode gravar por cima da guardada? Só não quando traria de volta um "rodando" já terminado. */
export const voltaPodeGravar = (guardada: AnyRecord | undefined, nova: Rodada): boolean => !jaTerminou(guardada, nova.estado);

/**
 * Estado do robô com a rodada avulsa; null quando ela é mais antiga que a que está lá (ou que a última volta, quando o robô
 * está sem rodada): aí ela só entra no histórico. `avulsaEm` diz à volta que esta leitura é mais nova que a dela.
 */
export function estadoComAvulsa(r: Rodada, velho: AnyRecord = {}, ultimaVolta: Date | null = null): AnyRecord | null {
  const quando = momento(r)!;
  const limite = velho.rodada ? momento(velho) : ultimaVolta;
  if (velho.rodada !== r.id && limite && quando.getTime() < limite.getTime()) return null;
  return { ...estadoDaRodada(r, r.estado, velho), avulsaEm: quando };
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

// ---------------------------------------------------------------- PUT /rodadas/{id}/revisao e PUT /correcoes/{id}

/** A revisão diária do chat: a tela batia com o log? Se não, a nota diz o que estava errado. */
export function conferirRevisao(corpo: unknown): { revisao: { confere: boolean; nota: string | null }; camposIgnorados: string[] } {
  const l = new Leitor();
  const x = l.objeto(corpo, 'revisao', ['formato', 'confere', 'nota']);
  formato(x);
  if (typeof x.confere !== 'boolean') throw new EntradaInvalida('revisao.confere: verdadeiro ou falso.');
  return { revisao: { confere: x.confere, nota: texto(x.nota, 'revisao.nota', LIMITES.nota, !x.confere) }, camposIgnorados: l.ignorados };
}

export type Correcao = { robos: string[]; problema: string | null; repositorio: string; commit: string; link: string | null; descricao: string; em: Date };

/** Os repositórios das correções e de quem é cada um (lista do Samuel, 2026-12-14). O link sai daqui, e não do JS do site, que é público. */
const DONO_DO_REPOSITORIO = new Map(Object.entries({
  'central-robos': 'samuelnogueiraledur-ctrl', 'financeiro-ledur': 'samuelnogueiraledur-ctrl', 'obras-erp': 'samuelnogueiraledur-ctrl',
  'cno-cnd-obras': 'samuelnogueiraledur-ctrl', 'friday-robo': 'samuelnogueiraledur-ctrl', 'plannix-erp': 'samuelnogueiraledur-ctrl', AutConC: 'JorgeHFBueno',
}));

/** Um conserto de código: o commit, os robôs a que vale e, se houver, o problema que o pediu. Repositório fora da lista fica sem link. */
export function conferirCorrecao(corpo: unknown): { correcao: Correcao; camposIgnorados: string[] } {
  const l = new Leitor();
  const x = l.objeto(corpo, 'correcao', ['formato', 'robos', 'problema', 'repositorio', 'commit', 'descricao', 'em']);
  formato(x);
  const robos = ids(x.robos, 'correcao.robos', LIMITES.robos);
  if (!robos.length) throw new EntradaInvalida('correcao.robos: ao menos um robô.');
  const repositorio = id(x.repositorio, 'correcao.repositorio', LIMITES.ids);
  if (typeof x.commit !== 'string' || !/^[0-9a-f]{7,40}$/i.test(x.commit)) throw new EntradaInvalida('correcao.commit: de 7 a 40 letras e números do commit.');
  const commit = x.commit.toLowerCase();
  const dono = DONO_DO_REPOSITORIO.get(repositorio) ?? null;
  return {
    correcao: {
      robos, problema: x.problema === undefined || x.problema === null ? null : id(x.problema, 'correcao.problema', LIMITES.ids), repositorio, commit,
      link: dono && `https://github.com/${dono}/${repositorio}/commit/${commit}`,
      descricao: texto(x.descricao, 'correcao.descricao', LIMITES.nota, true)!, em: horario(x.em, 'correcao.em')!,
    },
    camposIgnorados: l.ignorados,
  };
}

// ---------------------------------------------------------------- PUT /avisos/{id}

export type MensagemDoAviso = { id: string; em: Date | null; autor: string | null; texto: string | null };
export type AvisoDoRobo = {
  id: string; robo: string; tipo: string; em: Date; titulo: string; texto: string | null; link: string | null;
  processo: { numero: string | null; municipio: string | null; uf: string | null; chavePortal: string | null } | null; mensagens: MensagemDoAviso[];
};
/** Até 20 mensagens por aviso, as novas desde o último (pedido do Samuel, 2026-12-15). */
export const MENSAGENS_POR_AVISO = 20;

/** Endereço que a tela abre: só https. */
function link(v: unknown, onde: string): string | null {
  const t = texto(v, onde, LIMITES.caminho);
  if (t && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(t)) throw new EntradaInvalida(`${onde}: endereço https://.`);
  return t;
}

/** As mensagens de um chat (do aviso ou do processo): até 20, cada uma com id (número ou id), hora, autor e texto. */
function mensagensDoChat(v: unknown, onde: string, l: Leitor): MensagemDoAviso[] {
  return lista(v, onde, MENSAGENS_POR_AVISO).map((m, i) => {
    const o = `${onde}[${i}]`;
    const y = l.objeto(m, o, ['id', 'em', 'autor', 'texto']);
    if (!(typeof y.id === 'number' && Number.isFinite(y.id)) && !idValido(y.id, LIMITES.ids)) throw new EntradaInvalida(`${o}.id: número ou id.`);
    return { id: String(y.id), em: horario(y.em, `${o}.em`, false), autor: texto(y.autor, `${o}.autor`, LIMITES.nome), texto: texto(y.texto, `${o}.texto`, LIMITES.descricao) };
  });
}

/**
 * Um aviso que o robô manda para pessoas (o primeiro: chat novo numa licitação do portal_compras). O `id` do endereço vale; o do
 * corpo, se vier, precisa ser igual (o robô reenvia o mesmo aviso quando não recebe resposta).
 */
export function conferirAviso(idAviso: string, corpo: unknown): { aviso: AvisoDoRobo; camposIgnorados: string[] } {
  const l = new Leitor();
  const x = l.objeto(corpo, 'aviso', ['formato', 'id', 'robo', 'tipo', 'em', 'titulo', 'texto', 'link', 'processo', 'mensagens']);
  formato(x);
  if (x.id !== undefined && x.id !== idAviso) throw new EntradaInvalida('aviso.id: diferente do id do endereço.');
  let processo: AvisoDoRobo['processo'] = null;
  if (x.processo !== undefined && x.processo !== null) {
    const p = l.objeto(x.processo, 'aviso.processo', ['numero', 'municipio', 'uf', 'chavePortal']);
    processo = {
      numero: texto(p.numero, 'aviso.processo.numero', LIMITES.rotulo), municipio: texto(p.municipio, 'aviso.processo.municipio', LIMITES.nome),
      uf: texto(p.uf, 'aviso.processo.uf', 2), chavePortal: texto(p.chavePortal === undefined || p.chavePortal === null ? p.chavePortal : String(p.chavePortal), 'aviso.processo.chavePortal', LIMITES.rotulo),
    };
  }
  const mensagens = mensagensDoChat(x.mensagens, 'aviso.mensagens', l);
  return {
    aviso: {
      id: idAviso, robo: id(x.robo, 'aviso.robo'), tipo: id(x.tipo, 'aviso.tipo'), em: horario(x.em, 'aviso.em')!,
      titulo: texto(x.titulo, 'aviso.titulo', LIMITES.titulo, true)!, texto: texto(x.texto, 'aviso.texto', LIMITES.descricao),
      link: link(x.link, 'aviso.link'), processo, mensagens,
    },
    camposIgnorados: l.ignorados,
  };
}

/** O aviso de robô sensível fica sem os textos: só o título, a hora e o processo. */
export const avisoSemTextos = (a: AvisoDoRobo): AvisoDoRobo => ({ ...a, texto: null, mensagens: a.mensagens.map((m) => ({ ...m, autor: null, texto: null })) });

/**
 * Quem recebe o aviso do robô: as pessoas escolhidas na tela para ele (automacoes/destinos), entre as que veem a Central. Sem
 * escolha, ou se nenhuma das escolhidas vê mais a Central, vai para todas que veem, para o aviso nunca se perder.
 */
/**
 * Quem recebe o aviso do robô: os escolhidos na tela que ainda veem a Central; sem escolha válida, quem edita a Central (decisão
 * do responsável, 2026-12-15: quem só vê recebe apenas os avisos dos robôs para os quais foi escolhido).
 */
export function destinatariosDoRobo(escolhidos: unknown, quemVe: string[], quemEdita: string[]): string[] {
  const ve = new Set(quemVe);
  const validos = [...new Set(Array.isArray(escolhidos) ? escolhidos.filter((u): u is string => typeof u === 'string' && ve.has(u)) : [])];
  return validos.length ? validos : quemEdita;
}

// ---------------------------------------------------------------- PUT /processos/{robo}

export const SITUACOES_DO_PROCESSO = ['lido', 'vazio', 'erro'] as const;
export type Processo = {
  chave: string; numero: string | null; municipio: string | null; uf: string | null; abertura: string | null; link: string | null;
  situacao: typeof SITUACOES_DO_PROCESSO[number]; lidoEm: Date | null;
  /** null: o robô não mandou (leitura com erro); a WEB mantém as que tinha. */
  mensagens: MensagemDoAviso[] | null;
};
/** Até 30 processos por envio (pedido do Jorge, 2026-12-15; hoje são 5). */
export const PROCESSOS_POR_ENVIO = 30;

/** O processo acompanhado por um robô: `{robo}_{chave}`. */
export const idDoProcesso = (robo: string, chave: string) => `${robo}_${chave}`;

/**
 * A lista inteira de processos que o robô acompanha (o primeiro: as licitações do portal_compras), cada um com o último
 * registro do chat. Processo que sai da lista deixa de aparecer.
 */
export function conferirProcessos(corpo: unknown): { em: Date; processos: Processo[]; camposIgnorados: string[] } {
  const l = new Leitor();
  const x = l.objeto(corpo, 'processos', ['formato', 'em', 'processos']);
  formato(x);
  const chaves = new Set<string>();
  const processos = lista(x.processos, 'processos.processos', PROCESSOS_POR_ENVIO).map((p, i): Processo => {
    const o = `processos.processos[${i}]`;
    const y = l.objeto(p, o, ['chave', 'numero', 'municipio', 'uf', 'abertura', 'link', 'situacao', 'lidoEm', 'mensagens']);
    const chave = id(typeof y.chave === 'number' && Number.isInteger(y.chave) ? String(y.chave) : y.chave, `${o}.chave`);
    if (chaves.has(chave)) throw new EntradaInvalida(`${o}.chave: repetida.`);
    chaves.add(chave);
    if (!SITUACOES_DO_PROCESSO.includes(y.situacao)) throw new EntradaInvalida(`${o}.situacao: ${SITUACOES_DO_PROCESSO.join(', ')}.`);
    const abertura = texto(y.abertura, `${o}.abertura`, 10);
    if (abertura && (!/^\d{4}-\d{2}-\d{2}$/.test(abertura) || Number.isNaN(Date.parse(abertura)))) throw new EntradaInvalida(`${o}.abertura: data AAAA-MM-DD.`);
    return {
      chave, numero: texto(y.numero, `${o}.numero`, LIMITES.rotulo), municipio: texto(y.municipio, `${o}.municipio`, LIMITES.nome), uf: texto(y.uf, `${o}.uf`, 2),
      abertura, link: link(y.link, `${o}.link`), situacao: y.situacao, lidoEm: horario(y.lidoEm, `${o}.lidoEm`, false),
      mensagens: y.situacao === 'vazio' ? [] : y.mensagens === undefined || y.mensagens === null ? null : mensagensDoChat(y.mensagens, `${o}.mensagens`, l),
    };
  });
  return { em: horario(x.em, 'processos.em')!, processos, camposIgnorados: l.ignorados };
}

/** O processo de robô sensível fica sem o autor e o texto das mensagens. */
export const processoSemTextos = (p: Processo): Processo => ({ ...p, mensagens: p.mensagens && p.mensagens.map((m) => ({ ...m, autor: null, texto: null })) });

/** Marca do conteúdo do processo, sem a hora da leitura: a WEB só grava quando ela muda. */
export const marcaDoProcesso = (p: Processo) =>
  createHash('sha256').update(JSON.stringify({ ...p, lidoEm: null, mensagens: p.mensagens?.map((m) => ({ ...m, em: m.em?.toISOString() ?? null })) ?? null })).digest('hex').slice(0, 32);

/** O processo do aviso: só quando ele traz a chave do portal. */
export function processoDoAviso(a: AvisoDoRobo): { chave: string; numero: string | null; municipio: string | null; uf: string | null; link: string | null } | null {
  const chave = a.processo?.chavePortal;
  if (!chave || !idValido(chave)) return null;
  return { chave, numero: a.processo!.numero, municipio: a.processo!.municipio, uf: a.processo!.uf, link: a.link };
}

/**
 * As mensagens guardadas do processo mais as do aviso: sem repetir o id (a do aviso vale), da mais nova para a mais velha
 * (pela hora, e pelo id quando falta a hora), até 20.
 */
export function mesclarMensagens(guardadas: unknown, novas: MensagemDoAviso[]): MensagemDoAviso[] {
  const porId = new Map<string, MensagemDoAviso>();
  for (const m of Array.isArray(guardadas) ? guardadas : []) {
    if (m && typeof m === 'object' && m.id !== undefined) porId.set(String(m.id), { id: String(m.id), em: data(m.em), autor: m.autor ?? null, texto: m.texto ?? null });
  }
  for (const m of novas) porId.set(m.id, m);
  const num = (id: string) => (/^\d+$/.test(id) ? Number(id) : -1);
  return [...porId.values()].sort((a, b) => (b.em?.getTime() ?? 0) - (a.em?.getTime() ?? 0) || num(b.id) - num(a.id)).slice(0, MENSAGENS_POR_AVISO);
}

// ---------------------------------------------------------------- sino

const emBrasilia = (d: Date) => new Date(d.getTime() - 3 * 3_600_000);
const noHorarioDoVigia = (d: Date, inicio = HORARIO_DO_VIGIA.inicio) => {
  const hora = emBrasilia(d).toISOString().slice(11, 16);
  return ![0, 6].includes(emBrasilia(d).getUTCDay()) && hora >= inicio && hora <= HORARIO_DO_VIGIA.fim;
};
/** "15/12 09:40", em Brasília. */
const dataHora = (d: Date) => emBrasilia(d).toISOString().replace(/^\d{4}-(\d{2})-(\d{2})T(\d{2}:\d{2}).*/, '$2/$1 $3');

/**
 * O gerente como fica no estado, e se esta volta avisa o dono da chave: fora do ar há 30 minutos, no horário do vigia, uma vez
 * por queda (`avisadoEm` segue enquanto `desde` for o mesmo). Vigia que não manda o campo não mostra nada.
 */
export function gerenteNoEstado(volta: Volta, anterior: unknown): { gerente: (Gerente & { avisadoEm: Date | null }) | null; avisar: boolean } {
  const g = volta.gerente;
  if (!g) return { gerente: null, avisar: false };
  if (g.vivo) return { gerente: { ...g, avisadoEm: null }, avisar: false };
  const antes = (anterior ?? {}) as AnyRecord;
  const avisadoEm = data(antes.desde)?.getTime() === g.desde.getTime() ? data(antes.avisadoEm) : null;
  const avisar = !avisadoEm && noHorarioDoVigia(volta.voltaEm) && volta.voltaEm.getTime() - g.desde.getTime() >= MINUTOS_PARA_AVISAR * 60_000;
  return { gerente: { ...g, avisadoEm: avisar ? volta.voltaEm : avisadoEm }, avisar };
}

/** O aviso do gerente fora do ar, sem o criadoEm; `id` é um por queda. */
export function avisoDoGerente(desde: Date) {
  return {
    id: `aut_gerente_${desde.getTime()}`,
    aviso: {
      area: 'automacoes', tipo: 'automacoes_gerente', titulo: 'Gerente dos robôs fora do ar',
      mensagem: `O chat "Central dos robôs" está sem sinal desde ${dataHora(desde)}. Abra o chat na máquina do robô.`,
      rota: '/automacoes', local: 'Central dos robôs', origem: { colecao: 'automacoes', id: 'estado' }, lida: false,
    },
  };
}

/**
 * Vigia sem sinal, pela mesma regra da tela: no horário dele, mais de 15 minutos sem volta (a partir das 07:45, porque a
 * primeira é às 07:30). Devolve a hora da última volta quando é para avisar; uma vez por queda: `avisadaVolta` é a última
 * volta da queda já avisada.
 */
export function vigiaParaAvisar(estadoDoc: AnyRecord | undefined, agora: Date): Date | null {
  const ultima = data(estadoDoc?.voltaEm);
  if (!ultima || !noHorarioDoVigia(agora, '07:45') || agora.getTime() - ultima.getTime() <= MINUTOS_SEM_SINAL * 60_000) return null;
  return data(estadoDoc?.vigiaAvisadaVolta)?.getTime() === ultima.getTime() ? null : ultima;
}

/** O aviso do vigia sem sinal, sem o criadoEm; `id` é um por queda. */
export function avisoDoVigia(ultimaVolta: Date) {
  return {
    id: `aut_vigia_${ultimaVolta.getTime()}`,
    aviso: {
      area: 'automacoes', tipo: 'automacoes_vigia', titulo: 'Máquina dos robôs sem sinal',
      mensagem: `A última leitura do vigia foi em ${dataHora(ultimaVolta)}. A máquina do robô pode estar desligada, sem internet ou sem ninguém logado; até ela voltar, os robôs podem não rodar.`,
      rota: '/automacoes', local: 'Central dos robôs', origem: { colecao: 'automacoes', id: 'estado' }, lida: false,
    },
  };
}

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
/**
 * Quem recebe os problemas, o "máquina sem sinal" e o aviso de robô sem escolha: quem edita a Central (o adm2 edita todas).
 * Quem só vê não recebe (decisão do responsável, 2026-12-15).
 */
export const quemEditaDoAviso = (funcionarios: { id: string; data: AnyRecord | undefined }[]) =>
  [...new Set(funcionarios.filter((f) => editaArea(f.data, 'automacoes')).map((f) => f.id))];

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

/**
 * O título e o texto curtos do sino e do push (pedido do Jorge, 2026-12-16): com o processo, o título é
 * "Município-UF · número", e "(+n)" quando vêm mais mensagens; o texto é a mensagem mais nova, sem data e hora (o
 * celular já mostra) e com o autor só quando não é o "Sistema". Sem processo ou sem mensagem com texto, valem o título e
 * o texto do robô.
 */
export function textosDoAviso(a: AvisoDoRobo): { titulo: string; mensagem: string } {
  const p = a.processo;
  const lugar = p?.municipio ? [p.municipio, p.uf].filter(Boolean).join('-') : null;
  const nome = lugar && p?.numero ? `${lugar} · ${p.numero}` : lugar ?? (p?.numero ? `Licitação ${p.numero}` : null);
  const nova = mesclarMensagens([], a.mensagens).find((m) => m.texto);
  const mais = a.mensagens.length - 1;
  const autor = nova?.autor && nova.autor.trim().toLowerCase() !== 'sistema' ? `${nova.autor.trim()}: ` : '';
  return {
    titulo: (nome ? `${nome}${mais > 0 ? ` (+${mais})` : ''}` : a.titulo).slice(0, 120),
    mensagem: (nova ? `${autor}${nova.texto}` : a.texto ?? '').slice(0, 300),
  };
}

/**
 * O aviso do robô no sino, sem o criadoEm. Abre a página do robô na Central, onde fica o link externo: o sino só abre
 * caminhos da WEB (avisos.md).
 */
export function avisoDoRobo(a: AvisoDoRobo) {
  return {
    area: 'automacoes', tipo: 'automacoes_aviso', ...textosDoAviso(a),
    rota: `/automacoes/${a.robo}`, local: 'Central dos robôs', origem: { colecao: 'automacoes-avisos', id: a.id }, lida: false,
  };
}

/** Id estável por aviso do robô e pessoa. */
export const idAvisoDoRobo = (avisoId: string, uid: string) =>
  `ava_${createHash('sha256').update(`${avisoId}|${uid}`).digest('hex').slice(0, 28)}`;

/** Id estável por problema e pessoa: a nova tentativa não repete o aviso. */
export const idAvisoDoProblema = (problemaId: string, uid: string) =>
  `aut_${createHash('sha256').update(`${problemaId}|${uid}`).digest('hex').slice(0, 28)}`;
