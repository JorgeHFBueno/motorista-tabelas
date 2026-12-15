// Marcação por página (piloto de 2026-12-08): regras puras, sem Firebase; teste em tests/marcacoes.test.ts.
// No painel de Avisos, quem usa a WEB marca pessoas na página em que está; o aviso abre a página com ?marcacao=<id>,
// que grava a abertura (abertoEm) e abre a conversa da tarefa (versão 2, UpDog: responder, marcar mais gente e, para
// quem iniciou, concluir). O app UpDog leva ?via=updog no link. Os números saem em Cadastros → Uso do sistema →
// Marcações, separados por canal (WEB e UpDog).
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.
import type { AuthorizationProfile } from './authorizationProfileCore';
import type { Area } from './areasWeb';

export const MAX_PARA = 20;
export const MAX_MENSAGEM = 300;
export const MAX_CAMPO = 100;
export const MAX_TEXTO = 1000;

export type Canal = 'web' | 'updog';

/** Usa a WEB (o mesmo da Function): ativo, com adm2 ou alguma área. Motorista e frentista sozinhos, não. */
export function usaWeb(profile: AuthorizationProfile | null): boolean {
  return profile?.ativo === true && (profile.adm2 || Object.keys(profile.areas).length > 0);
}

/** A página como rota: caminho e busca, sem o ?aviso= e o ?marcacao= de quem chegou por um aviso. */
export function rotaDaPagina(caminho: string, busca: string): string {
  const params = new URLSearchParams(busca);
  params.delete('aviso');
  params.delete('marcacao');
  params.delete('via');
  const resto = params.toString();
  return resto ? `${caminho}?${resto}` : caminho;
}

// ---------------------------------------------------------------- quem vê (2026-12-09)

/** Só os marcados, todos com acesso à página ou quem tem acesso à página e uma das áreas escolhidas. */
export type Visibilidade = 'marcados' | 'todos' | 'areas';

// A área que abre cada página (as rotas de src/App.tsx com PrivateRoute por área). A primeira que casa vale. Páginas
// sem uma área (Início, Meu perfil, Motorista, Projetos, DEV e as só do adm2) não têm "Todos com acesso à página".
const AREA_DA_PAGINA: readonly [string, Area | null][] = [
  ['/logistica', 'logistica'],
  ['/mecanica', 'mecanica'],
  ['/engenharia', 'engenharia'],
  ['/testes/mki', 'engenharia'],
  ['/testes/cotacoes', 'almoxarifado'],
  ['/comercial', 'comercial'],
  ['/gestao/faturamento', 'faturamento'],
  ['/almoxarifado/compras', 'almoxarifado'],
  ['/gestao/resultado-obras', 'resultado'],
  ['/gestao/dashboard-financeiro', 'dashboard'],
  ['/almoxarifado', 'almoxarifado'],
  ['/escritorio', 'escritorio'],
  ['/automacoes', 'automacoes'],
  ['/erp', 'erp'],
  ['/portal-cliente', 'portal'],
  ['/cadastros/apis', null],
  ['/cadastros/uso', null],
  ['/cadastros', 'cadastros'],
  ['/the-manuscript', 'manuscript'],
  ['/friday', 'friday'],
];

/** A área que dá acesso à página (pelo caminho), ou null se a página não tem uma. */
export function areaDaPagina(caminho: string): Area | null {
  const achada = AREA_DA_PAGINA.find(([prefixo]) => caminho === prefixo || caminho.startsWith(`${prefixo}/`));
  return achada ? achada[1] : null;
}

/** O caminho da rota, sem a busca (as tarefas da página são as do mesmo caminho). */
export const caminhoDaRota = (rota: string) => rota.split('?')[0] || '/';

/** Recebe o aviso de toda resposta ("todas", o padrão) ou só quando é marcado. */
export type Notificacao = 'todas' | 'marcado';

/** Tarefa da lista "Tarefas da página" (Function marcacaoTarefasDaPagina). */
export type TarefaDaPagina = {
  id: string; titulo: string; rota: string; campo: string | null; deUid: string; deNome: string; mensagem: string;
  ultima: { deNome: string; texto: string } | null; situacao: 'aberta' | 'concluida'; mensagens: number;
  visibilidade: Visibilidade; participo: boolean; ultimaEm: number | null; concluidaEm: number | null;
};

// ---------------------------------------------------------------- números do piloto

export type Marcacao = {
  id: string; deUid: string; deNome: string; para: string[]; criadoEm: Date | null; abertoEm: Record<string, Date>;
  /** Versão 2: canal de cada abertura (sem canal = pelo aviso, como na versão 1). */
  abertoVia: Record<string, 'aviso' | 'updog'>;
  participantes: string[]; origem: Canal; situacao: 'aberta' | 'concluida'; concluidaEm: Date | null; concluidaPor: string | null;
  rota: string; titulo: string; campo: string | null; mensagem: string;
  mensagens: number; mensagensVia: Record<Canal, number>; autoresVia: Record<Canal, string[]>; ultimaEm: Date | null;
  visibilidade: Visibilidade; areas: Area[]; areasPagina: Area[]; notificar: Record<string, Notificacao>;
};

export type MensagemDaTarefa = { id: string; deUid: string; deNome: string; texto: string; marcou: string[]; via: Canal; criadoEm: Date | null };

const comoData = (v: unknown): Date | null => {
  if (v instanceof Date) return v;
  const t = v as { toDate?: () => Date } | null;
  return t && typeof t.toDate === 'function' ? t.toDate() : null;
};

const uids = (v: unknown) => (Array.isArray(v) ? v.filter((u): u is string => typeof u === 'string') : []);
const textoOu = (v: unknown, padrao: string) => (typeof v === 'string' && v ? v : padrao);
const objeto = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const canal = (v: unknown): Canal => (v === 'updog' ? 'updog' : 'web');

/** Marcação lida de marcacoes (campos inválidos saem; abertura sem hora não conta). */
export function lerMarcacao(id: string, d: Record<string, unknown>): Marcacao | null {
  if (typeof d.deUid !== 'string' || !Array.isArray(d.para)) return null;
  const abertoEm: Record<string, Date> = {};
  const bruto = d.abertoEm && typeof d.abertoEm === 'object' ? (d.abertoEm as Record<string, unknown>) : {};
  for (const [uid, v] of Object.entries(bruto)) {
    const data = comoData(v);
    if (data) abertoEm[uid] = data;
  }
  const abertoVia: Record<string, 'aviso' | 'updog'> = {};
  for (const [uid, v] of Object.entries(objeto(d.abertoVia))) abertoVia[uid] = v === 'updog' ? 'updog' : 'aviso';
  const para = uids(d.para);
  const mv = objeto(d.mensagensVia);
  const av = objeto(d.autoresVia);
  return {
    id, deUid: d.deUid, deNome: textoOu(d.deNome, d.deUid), para, criadoEm: comoData(d.criadoEm), abertoEm, abertoVia,
    participantes: [...new Set([d.deUid, ...para, ...uids(d.participantes)])],
    origem: canal(d.origem), situacao: d.situacao === 'concluida' ? 'concluida' : 'aberta',
    concluidaEm: comoData(d.concluidaEm), concluidaPor: typeof d.concluidaPor === 'string' ? d.concluidaPor : null,
    rota: typeof d.rota === 'string' && d.rota.startsWith('/') ? d.rota : '/',
    titulo: textoOu(d.titulo, 'uma página'), campo: typeof d.campo === 'string' && d.campo ? d.campo : null,
    mensagem: textoOu(d.mensagem, ''),
    mensagens: typeof d.mensagens === 'number' ? d.mensagens : 0,
    mensagensVia: { web: Number(mv.web) || 0, updog: Number(mv.updog) || 0 },
    autoresVia: { web: uids(av.web), updog: uids(av.updog) },
    ultimaEm: comoData(d.ultimaEm),
    visibilidade: d.visibilidade === 'todos' || d.visibilidade === 'areas' ? d.visibilidade : 'marcados',
    areas: uids(d.areas) as Area[], areasPagina: uids(d.areasPagina) as Area[],
    notificar: Object.fromEntries(Object.entries(objeto(d.notificar)).map(([u, v]) => [u, v === 'marcado' ? 'marcado' : 'todas'])),
  };
}

/** A escolha de aviso da pessoa na tarefa (sem escolha, todas as respostas). */
export const notificacaoDe = (m: Pick<Marcacao, 'notificar'>, uid: string): Notificacao => m.notificar[uid] ?? 'todas';

/** Mensagem da conversa (marcacoes/{id}/mensagens). */
export function lerMensagem(id: string, d: Record<string, unknown>): MensagemDaTarefa | null {
  if (typeof d.deUid !== 'string' || typeof d.texto !== 'string') return null;
  return { id, deUid: d.deUid, deNome: textoOu(d.deNome, d.deUid), texto: d.texto, marcou: uids(d.marcou), via: canal(d.via), criadoEm: comoData(d.criadoEm) };
}

/** Só quem iniciou conclui, e só uma tarefa aberta. */
export const podeConcluir = (m: Pick<Marcacao, 'deUid' | 'situacao'>, uid: string | undefined) => Boolean(uid) && m.deUid === uid && m.situacao === 'aberta';

export type NumerosDeMarcacao = {
  pessoasQueMarcaram: number;
  marcacoes: number;
  /** Cada pessoa de cada marcação conta uma vez. */
  marcados: number;
  /** Desses, quantos chegaram à página pelo aviso. */
  abertos: number;
  pessoasQueAbriram: number;
  /** abertos / marcados (0 a 1); null sem marcados. */
  taxaAbertura: number | null;
  /** Mediana do tempo entre marcar e abrir, em minutos; null sem abertura. */
  tempoTipicoMin: number | null;
};

/** Números de um canal: quem usou (criou, abriu ou escreveu por ele), quantas criadas, aberturas e mensagens. */
export type NumerosDoCanal = { canal: Canal; pessoas: number; criadas: number; aberturas: number; mensagens: number };

export type ResumoDeMarcacoes = NumerosDeMarcacao & {
  /** Tarefas com ao menos uma resposta. */
  conversas: number;
  concluidas: number;
  /** Mediana do tempo entre marcar e concluir, em minutos; null sem conclusão. */
  tempoTipicoConclusaoMin: number | null;
  porCanal: NumerosDoCanal[];
  porSemana: (NumerosDeMarcacao & { semana: string })[];
  porPessoa: { uid: string; nome: string; marcacoes: number; marcados: number; abertos: number; taxaAbertura: number | null }[];
};

const mediana = (v: number[]) => {
  if (!v.length) return null;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

function numeros(lista: Marcacao[]): NumerosDeMarcacao {
  const autores = new Set<string>();
  const abriram = new Set<string>();
  const tempos: number[] = [];
  let marcados = 0;
  let abertos = 0;
  for (const m of lista) {
    autores.add(m.deUid);
    marcados += m.para.length;
    for (const uid of m.para) {
      const em = m.abertoEm[uid];
      if (!em) continue;
      abertos += 1;
      abriram.add(uid);
      if (m.criadoEm) tempos.push(Math.max(0, (em.getTime() - m.criadoEm.getTime()) / 60_000));
    }
  }
  return {
    pessoasQueMarcaram: autores.size, marcacoes: lista.length, marcados, abertos, pessoasQueAbriram: abriram.size,
    taxaAbertura: marcados ? abertos / marcados : null, tempoTipicoMin: mediana(tempos),
  };
}

/** Segunda-feira (AAAA-MM-DD) da semana do dia, em Brasília. */
export function semanaDe(data: Date): string {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(data);
  const base = Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));
  const desdeSegunda = (new Date(base).getUTCDay() + 6) % 7;
  return new Date(base - desdeSegunda * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Números do piloto: no período inteiro, por semana (Brasília, de segunda a domingo) e por quem marcou. Sem
 * `contarAdm2`, as marcações feitas por quem tem adm2 ficam de fora (como no resto de Uso do sistema).
 */
export function resumirMarcacoes(lista: Marcacao[], adm2: ReadonlySet<string>, contarAdm2: boolean): ResumoDeMarcacoes {
  const validas = lista.filter((m) => m.criadoEm && (contarAdm2 || !adm2.has(m.deUid)));
  const semanas = new Map<string, Marcacao[]>();
  const pessoas = new Map<string, Marcacao[]>();
  for (const m of validas) {
    const s = semanaDe(m.criadoEm as Date);
    semanas.set(s, [...(semanas.get(s) ?? []), m]);
    pessoas.set(m.deUid, [...(pessoas.get(m.deUid) ?? []), m]);
  }
  const porCanal = (['web', 'updog'] as const).map((c): NumerosDoCanal => {
    const pessoas = new Set<string>();
    let criadas = 0;
    let aberturas = 0;
    let mensagens = 0;
    for (const m of validas) {
      if (m.origem === c) { criadas += 1; pessoas.add(m.deUid); }
      for (const uid of Object.keys(m.abertoEm)) {
        if ((m.abertoVia[uid] === 'updog' ? 'updog' : 'web') === c) { aberturas += 1; pessoas.add(uid); }
      }
      mensagens += m.mensagensVia[c];
      for (const uid of m.autoresVia[c]) pessoas.add(uid);
    }
    return { canal: c, pessoas: pessoas.size, criadas, aberturas, mensagens };
  });
  const concluidas = validas.filter((m) => m.situacao === 'concluida');
  return {
    ...numeros(validas),
    conversas: validas.filter((m) => m.mensagens > 0).length,
    concluidas: concluidas.length,
    tempoTipicoConclusaoMin: mediana(concluidas.filter((m) => m.concluidaEm)
      .map((m) => Math.max(0, ((m.concluidaEm as Date).getTime() - (m.criadoEm as Date).getTime()) / 60_000))),
    porCanal,
    porSemana: [...semanas.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([semana, l]) => ({ semana, ...numeros(l) })),
    porPessoa: [...pessoas.entries()].map(([uid, l]) => {
      const n = numeros(l);
      return { uid, nome: l[0].deNome, marcacoes: n.marcacoes, marcados: n.marcados, abertos: n.abertos, taxaAbertura: n.taxaAbertura };
    }).sort((a, b) => b.marcacoes - a.marcacoes || a.nome.localeCompare(b.nome, 'pt-BR')),
  };
}

/** "12 min", "3 h", "2,5 dias". */
export function tempoLegivel(min: number | null): string {
  if (min === null) return '—';
  const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (min < 60) return `${Math.round(min)} min`;
  if (min < 48 * 60) return `${n(min / 60)} h`;
  return `${n(min / 1440)} dias`;
}
