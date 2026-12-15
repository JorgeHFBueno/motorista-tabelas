// Central dos robôs: o que o vigia gravou pela automacoesApi (automacoes/cadastro, automacoes/estado, automacoes-problemas,
// automacoes-rodadas e automacoes-casos) no modelo das telas (automacoes.ts). Sem Firebase, para ser testado.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
import { DIAS_UTEIS, agoraBrasilia, ordenarRodadas, type AgendaParte, type Automacao, type AvisoDoRobo, type Caso, type MensagemDoChat, type ProcessoAcompanhado, type Correcao, type Etapa, type EtapaResultado, type Pendencia, type Resultado, type Rodada, type Saida, type Trecho } from './automacoes';

// Documentos do Firestore como vieram (o adaptador confere cada campo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

/** Os oito estados do vigia na cor da tela: rodando fica na cor de antes; fora do dia, sem dados e desligado em cinza. */
const COR: Record<string, Resultado> = {
  ok: 'ok', falha: 'erro', nao_rodou: 'erro', aguardando: 'aguardando', fora_do_dia: 'sem_dados', sem_dados: 'sem_dados', desligado: 'sem_dados',
};
const ROTULO: Record<string, string> = {
  rodando: 'Rodando', nao_rodou: 'Não rodou', fora_do_dia: 'Não roda hoje', sem_dados: 'Sem leitura', desligado: 'Desligado',
};
const ETAPA: Record<string, EtapaResultado> = { ok: 'ok', falha: 'erro', nao_rodou: 'erro', aguardando: 'aguardando', pulada: 'pulada' };
const RESUMO_ETAPA: Record<string, string> = { ok: 'Tudo certo', falha: 'Erro', nao_rodou: 'Não rodou', aguardando: 'Aguardando', pulada: 'Não rodou', rodando: 'Rodando' };

export const resultadoDoEstado = (estado: unknown, anterior?: unknown): Resultado =>
  estado === 'rodando' ? COR[String(anterior)] ?? 'sem_dados' : COR[String(estado)] ?? 'sem_dados';

/** Timestamp do Firestore (ou Date) → AAAA-MM-DDTHH:MM em Brasília; sem data, null. */
export function emBrasilia(v: unknown): string | null {
  const d = v && typeof (v as AnyRecord).toDate === 'function' ? (v as AnyRecord).toDate() : v instanceof Date ? v : null;
  return d && Number.isFinite(d.getTime()) ? agoraBrasilia(d) : null;
}

/** Por que não rodou, quando o vigia manda só o tipo (o robô sensível fica sem o texto). */
const MOTIVO: Record<string, string> = {
  tarefa_desligada: 'Não rodou: a tarefa está desabilitada no Agendador', maquina_desligada: 'Não rodou: a máquina estava desligada',
  sem_logon: 'Não rodou: ninguém estava logado na máquina', nao_iniciou: 'Não rodou: a tarefa não iniciou',
};

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
/** O trecho do robô sem horário fixo (no estado e na rodada que fechou); incompleto, nada. */
const trechoDe = (v: AnyRecord | null | undefined): Trecho | undefined => {
  const desde = emBrasilia(v?.desde);
  const ultima = emBrasilia(v?.ultima);
  return desde && ultima && Number.isInteger(v?.execucoes) && v!.execucoes > 0 ? { desde, ultima, execucoes: v!.execucoes } : undefined;
};
const saidas = (v: unknown): Saida[] => (Array.isArray(v) ? v.filter((s) => s && typeof s.rotulo === 'string' && typeof s.valor === 'string') : []);

/** O que houve na rodada, numa linha: o motivo de não ter rodado, o resumo ou, na falha, o erro; sem nada, undefined. */
const resumoDe = (r: AnyRecord): string | undefined =>
  (r.estado === 'nao_rodou' ? texto(r.motivo?.texto) ?? MOTIVO[r.motivo?.tipo] : undefined) ?? texto(r.resumo) ?? erroDe(r) ?? ROTULO[r.estado];
const erroDe = (r: AnyRecord): string | undefined => (r.estado === 'falha' ? texto(r.erro) : undefined);
/** O registro do próprio robô; vazio nas rodadas que o vigia deduziu pelo log ou pelo Agendador. */
const registroDe = (r: AnyRecord): string | undefined => (r.origem === 'registro'
  ? ['Pelo próprio robô', Number.isInteger(r.codigo) ? `código de saída ${r.codigo}` : '', texto(r.maquina) ?? ''].filter(Boolean).join(' · ') : undefined);

function etapas(estadoEtapas: unknown, cadastro: AnyRecord): Etapa[] {
  const doCadastro = new Map<string, AnyRecord>((Array.isArray(cadastro.etapas) ? cadastro.etapas : []).map((e: AnyRecord) => [e.id, e]));
  return (Array.isArray(estadoEtapas) ? estadoEtapas : []).map((e: AnyRecord) => {
    const c = doCadastro.get(e.id) ?? {};
    return { nome: texto(c.nome) ?? String(e.id), script: texto(c.script) ?? '', grava: c.grava === true, resultado: ETAPA[e.estado] ?? 'pulada', resumo: texto(e.resumo) ?? RESUMO_ETAPA[e.estado] ?? '' };
  });
}

/** O problema aberto como a tela mostra. */
export function pendenciaDoProblema(id: string, p: AnyRecord): Pendencia {
  const d = p.diagnostico && typeof p.diagnostico === 'object' ? p.diagnostico : null;
  return {
    id, titulo: texto(p.titulo) ?? 'Problema', causa: texto(d?.causa) ?? texto(p.causa) ?? null,
    oQueFazer: (Array.isArray(d?.oQueFazer) && d.oQueFazer.length ? d.oQueFazer : Array.isArray(p.oQueFazer) ? p.oQueFazer : []).filter((x: unknown) => typeof x === 'string'),
    comoConferir: texto(d?.comoConferir) ?? texto(p.comoConferir) ?? null, caso: texto(d?.caso) ?? texto(p.caso) ?? null,
    abertoEm: emBrasilia(p.abertoEm), acoes: Array.isArray(p.acoes) ? p.acoes : [],
    diagnostico: d ? { texto: texto(d.texto) ?? null, por: texto(d.por?.nome) ?? null } : null,
  };
}

const semHorarioAinda = (e: AnyRecord | undefined) => e?.estado === 'aguardando' && !e.inicio;

/**
 * Robô cuja volta veio sem rodada (ainda não chegou a hora de hoje, não roda hoje, sem leitura): a última rodada guardada
 * ocupa o lugar dela. No `aguardando` sem rodada (o horário de hoje não chegou), a cor também é a dela: o amarelo fica para
 * quem rodou em partes ou espera alguém, e um erro de ontem continua vermelho até rodar de novo.
 */
export function comUltima(a: Automacao, ultima: RodadaDoc | undefined, cadastroRobo: AnyRecord | undefined): Automacao {
  if (a.atual || !ultima) return a;
  const resultado = a.aguardaHorario ? ultima.resultado : a.resultado;
  return {
    ...a, resultado, etapas: etapas(ultima.etapas, cadastroRobo ?? {}),
    rotulo: a.aguardaHorario && (resultado === 'erro' || resultado === 'aguardando') ? undefined : a.rotulo,
    atual: { ...ultima, resumo: ultima.resumo !== '—' ? ultima.resumo : ultima.resultado === 'ok' ? 'Tudo certo' : 'Sem resumo' },
  };
}

/** Robôs da volta sem rodada: a tela busca a última rodada guardada de cada um. */
export const semRodada = (estado: AnyRecord | undefined): string[] =>
  Object.entries((estado?.robos ?? {}) as Record<string, AnyRecord>).filter(([, e]) => !e?.inicio).map(([id]) => id).sort();

/** `gerenteForaDesde`: o último sinal do gerente (o chat do Samuel), quando a última volta o achou fora do ar. */
export type Central = { automacoes: Automacao[]; ultimaVolta: string | null; maquina: string | null; gerenteForaDesde: string | null };

/** Cadastro + estado + problemas abertos → um robô por linha do cadastro (e os que só aparecem no estado). */
export function montarCentral(cadastro: AnyRecord | undefined, estado: AnyRecord | undefined, abertos: { id: string; data: AnyRecord }[], ultimas: Record<string, RodadaDoc> = {}): Central {
  const robosCadastro: AnyRecord[] = Array.isArray(cadastro?.robos) ? cadastro!.robos : [];
  const estados: Record<string, AnyRecord> = estado?.robos && typeof estado.robos === 'object' ? estado.robos : {};
  const maquina = texto(estado?.vigia?.maquina) ?? null;
  const ids = [...robosCadastro.map((r) => String(r.id)), ...Object.keys(estados).filter((id) => !robosCadastro.some((r) => r.id === id))];
  const automacoes = ids.map((id): Automacao => {
    const c = robosCadastro.find((r) => r.id === id) ?? { id, nome: id };
    const e = estados[id];
    const aguardaHorario = semHorarioAinda(e);
    const resultado = e && !aguardaHorario ? resultadoDoEstado(e.estado, e.anterior) : 'sem_dados';
    const inicio = emBrasilia(e?.inicio);
    const doRobo = abertos.filter((p) => p.data.robo === id).sort((x, y) => String(emBrasilia(y.data.abertoEm)).localeCompare(String(emBrasilia(x.data.abertoEm))));
    const atual: Automacao['atual'] = e && inicio ? {
      id: texto(e.rodada), inicio, fim: emBrasilia(e.fim), resultado, resumo: resumoDe(e) ?? (resultado === 'ok' ? 'Tudo certo' : 'Sem resumo'),
      naoRodou: e.estado === 'nao_rodou', rodando: e.estado === 'rodando', erro: erroDe(e), saidas: saidas(e.saidas), log: [], trecho: trechoDe(e.trecho),
    } : null;
    return comUltima({
      id, nome: texto(c.nome) ?? id, descricao: texto(c.descricao) ?? '', tecnologia: texto(c.tecnologia), agenda: Array.isArray(c.agenda) ? (c.agenda as AgendaParte[]) : null,
      maquina: maquina ?? 'Máquina do robô', tarefa: texto(c.tarefa), comando: texto(c.comando), pasta: texto(c.pasta), relatorios: texto(c.relatorios),
      log: texto(c.log), grava: typeof c.grava === 'boolean' ? c.grava : undefined, dependeDe: Array.isArray(c.dependeDe) ? c.dependeDe : [],
      ativo: c.ativo !== false && e?.estado !== 'desligado',
      // Quem saiu do robos.json não vem mais na volta; o desligado (ativo: false) vem, com o estado dele.
      rotulo: aguardaHorario ? 'Aguarda o horário' : e ? ROTULO[e.estado] : c.ativo === false ? 'Fora do cadastro' : 'Sem leitura',
      resultado, aguardaHorario,
      problemasAbertos: doRobo.length,
      atual, etapas: e ? etapas(e.etapas, c) : [],
      pendencia: doRobo[0] ? pendenciaDoProblema(doRobo[0].id, doRobo[0].data) : undefined,
      historico: [], casos: [],
    }, ultimas[id], c);
  });
  return { automacoes, ultimaVolta: emBrasilia(estado?.voltaEm), maquina, gerenteForaDesde: estado?.gerente?.vivo === false ? emBrasilia(estado.gerente.desde) : null };
}

export type RodadaDoc = Rodada & { id: string; saidas: Saida[]; log: string[]; etapas: AnyRecord[]; relatorio: string | null; registro?: string };

/** Uma rodada de automacoes-rodadas. */
export function rodadaDoDoc(id: string, r: AnyRecord): RodadaDoc {
  return {
    id, inicio: emBrasilia(r.inicio) ?? '', fim: emBrasilia(r.fim), resultado: resultadoDoEstado(r.estado), resumo: resumoDe(r) ?? '—',
    naoRodou: r.estado === 'nao_rodou', rodando: r.estado === 'rodando', prevista: texto(r.prevista), erro: erroDe(r), registro: registroDe(r),
    // A revisão vale para o estado que o chat viu: se a rodada mudou depois, falta revisar de novo.
    revisao: r.revisao && r.revisao.estado === r.estado ? { confere: r.revisao.confere === true, nota: texto(r.revisao.nota) } : undefined,
    trecho: trechoDe(r.trecho),
    saidas: saidas(r.saidas), log: typeof r.log === 'string' ? r.log.split(/\r?\n/) : [], etapas: Array.isArray(r.etapas) ? r.etapas : [],
    relatorio: texto(r.relatorio) ?? null,
  };
}

/** Uma correção de automacoes-correcoes. */
export const correcaoDoDoc = (id: string, c: AnyRecord): Correcao => ({
  id, descricao: texto(c.descricao) ?? '', em: emBrasilia(c.em), repositorio: texto(c.repositorio) ?? '', commit: (texto(c.commit) ?? '').slice(0, 7),
  link: texto(c.link) ?? null, problema: texto(c.problema) ?? null,
});

const millis = (v: unknown) => (v && typeof (v as AnyRecord).toMillis === 'function' ? (v as AnyRecord).toMillis() as number : v instanceof Date ? v.getTime() : null);
const SITUACOES = new Set(['lido', 'vazio', 'erro']);

/** Um processo de automacoes-processos, visto por `uid`; só link https abre. */
export function processoDoDoc(id: string, p: AnyRecord, uid: string | null | undefined): ProcessoAcompanhado {
  const link = texto(p.link);
  const avisado = millis(p.avisadoEm);
  const visto = uid ? millis(p.vistoPor?.[uid]) : null;
  const mensagens: MensagemDoChat[] = (Array.isArray(p.mensagens) ? p.mensagens : []).filter((m: unknown) => m && typeof m === 'object')
    .map((m: AnyRecord) => ({ id: String(m.id ?? ''), em: emBrasilia(m.em), autor: texto(m.autor) ?? null, texto: texto(m.texto) ?? null }));
  return {
    id, chave: texto(p.chave) ?? id, numero: texto(p.numero) ?? null, municipio: texto(p.municipio) ?? null, uf: texto(p.uf) ?? null,
    abertura: texto(p.abertura) ?? null, link: link && /^https:\/\//i.test(link) ? link : null,
    situacao: SITUACOES.has(p.situacao) ? p.situacao : 'lido', mensagens, avisadoEm: emBrasilia(p.avisadoEm),
    naoVisto: avisado !== null && (visto === null || visto < avisado),
  };
}

/** Um aviso de automacoes-avisos; só link https abre. */
export const avisoDoDoc = (id: string, a: AnyRecord): AvisoDoRobo => {
  const link = texto(a.link);
  return {
    id, titulo: texto(a.titulo) ?? id, texto: texto(a.texto) ?? null, em: emBrasilia(a.em), link: link && /^https:\/\//i.test(link) ? link : null,
    avisados: typeof a.avisados === 'number' ? a.avisados : 0,
  };
};

/** O robô do painel com as rodadas e as fichas do detalhe: a atual leva saídas, log e etapas da rodada guardada. */
export function comDetalhe(base: Automacao, lidas: RodadaDoc[], casos: AnyRecord[], cadastroRobo: AnyRecord | undefined): Automacao {
  const rodadas = ordenarRodadas(lidas);
  const a = comUltima(base, rodadas[0], cadastroRobo);
  const atualDoc = a.atual ? rodadas.find((r) => r.id === a.atual!.id) ?? rodadas.find((r) => r.inicio === a.atual!.inicio) : undefined;
  return {
    ...a,
    atual: a.atual && atualDoc ? { ...a.atual, saidas: atualDoc.saidas.length ? atualDoc.saidas : a.atual.saidas, log: atualDoc.log, prevista: atualDoc.prevista, registro: atualDoc.registro, revisao: atualDoc.revisao } : a.atual,
    etapas: atualDoc?.etapas.length ? etapas(atualDoc.etapas, cadastroRobo ?? {}) : a.etapas,
    historico: rodadas.filter((r) => r !== atualDoc),
    casos: casos.filter((c) => c.arquivada !== true).map((c): Caso => ({
      id: c.id, nome: texto(c.nome) ?? c.id, vezes: typeof c.ocorrencias === 'number' ? c.ocorrencias : undefined, ultimaEm: emBrasilia(c.ultimaEm), sintoma: texto(c.sintoma) ?? null,
      causa: texto(c.causa) ?? null, solucao: texto(c.conserto) ?? null, comando: texto(c.comando) ?? null, comoConferir: texto(c.comoConferir) ?? null,
      autonomia: texto(c.autonomia) ?? null, rascunho: c.rascunho === true,
    })),
  };
}

/**
 * Vigia sem sinal: no horário dele (seg–sex, das 07:30 às 18:00) e sem volta há mais de 15 minutos. Fora desse horário as
 * voltas são raras (18:15, 19:45 e 12:30 no fim de semana), e a falta de uma não acende o aviso.
 */
export function vigiaSemSinal(ultimaVolta: string | null, agora: string): boolean {
  const dia = new Date(`${agora.slice(0, 10)}T12:00:00Z`).getUTCDay();
  const hora = agora.slice(11, 16);
  if (!DIAS_UTEIS.includes(dia) || hora < '07:45' || hora > '18:00') return false;
  if (!ultimaVolta) return true;
  const min = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13), +iso.slice(14, 16)) / 60000;
  return min(agora) - min(ultimaVolta) > 15;
}
