// Central dos robôs (/automacoes, área automacoes; 2026-12-10 como teste, real desde 2026-12-11): o modelo que as telas
// mostram (Normal e Retro) e as regras de agenda, ordem e cores. Os dados vêm do Firestore (adaptar.ts transforma o que o
// vigia enviou pela automacoesApi). Datas como AAAA-MM-DDTHH:MM, no horário de Brasília.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.

/** Vermelho = erro (parou ou não rodou); amarelo = aguardando (rodou em partes, esperando alguém); verde = tudo certo;
 *  cinza = ainda sem leitura. A lista mostra nessa ordem. */
export type Resultado = 'erro' | 'aguardando' | 'ok' | 'sem_dados';
type Paleta = 'error' | 'warning' | 'success';
export const RESULTADOS: Record<Resultado, { rotulo: string; contagem: string; chip: Paleta | 'default'; paleta: Paleta | null; cor: string; escura: string; ordem: number }> = {
  erro: { rotulo: 'Erro', contagem: 'com erro', chip: 'error', paleta: 'error', cor: 'error.main', escura: 'error.dark', ordem: 0 },
  aguardando: { rotulo: 'Aguardando', contagem: 'aguardando', chip: 'warning', paleta: 'warning', cor: 'warning.main', escura: 'warning.dark', ordem: 1 },
  ok: { rotulo: 'Tudo certo', contagem: 'tudo certo', chip: 'success', paleta: 'success', cor: 'success.main', escura: 'text.primary', ordem: 2 },
  sem_dados: { rotulo: 'Sem leitura', contagem: 'sem leitura', chip: 'default', paleta: null, cor: 'grey.400', escura: 'text.secondary', ordem: 3 },
};

/** Uma parte da agenda: horários fixos ou um intervalo, nos dias da semana dados (0 = domingo). */
export type AgendaParte =
  | { tipo: 'horarios'; horas: string[]; dias: number[] }
  | { tipo: 'intervalo'; minutos: number; das: string; ate: string; dias: number[] };
export const DIAS_UTEIS = [1, 2, 3, 4, 5];
export const FIM_DE_SEMANA = [0, 6];

export type EtapaResultado = 'erro' | 'aguardando' | 'ok' | 'pulada';
export type Etapa = { nome: string; script: string; grava: boolean; resultado: EtapaResultado; resumo: string };
export type Saida = { rotulo: string; valor: string };
/** Um problema aberto: o que o vigia mandou e, na fase 1.5, o diagnóstico que o chat escreveu. */
export type Pendencia = {
  id?: string; titulo: string; causa?: string | null; oQueFazer: string[]; comoConferir?: string | null; caso?: string | null;
  abertoEm?: string | null; diagnostico?: { texto: string | null; por: string | null } | null; acoes?: string[];
};
/** Ficha do caderno de casos (enviada pelo vigia em PUT /casos). */
export type Caso = {
  id?: string; nome: string; vezes?: number; ultimaEm?: string | null; sintoma?: string | null; causa?: string | null; solucao?: string | null; comando?: string | null;
  comoConferir?: string | null; autonomia?: string | null; rascunho?: boolean;
};
export type Rodada = {
  inicio: string; fim: string | null; resultado: Resultado; resumo: string;
  id?: string; naoRodou?: boolean; rodando?: boolean;
  /** O id do horário previsto: as tentativas com a mesma prevista são do mesmo horário. */
  prevista?: string;
  /** A causa real da falha, numa linha (do registro do próprio robô). */
  erro?: string;
  /** O chat conferiu a rodada com o log; a nota diz o que não conferia. */
  revisao?: { confere: boolean; nota?: string };
  /** Robô sem horário fixo: as execuções seguidas no mesmo estado, desta (a 1ª) até a última. */
  trecho?: Trecho;
};
export type Trecho = { desde: string; ultima: string; execucoes: number };
/** Um conserto de código que o chat do Samuel registrou (PUT /correcoes/{id}). */
export type Correcao = { id: string; descricao: string; em: string | null; repositorio: string; commit: string; link: string | null; problema: string | null };
/** Um aviso que o robô mandou para pessoas (PUT /avisos/{id}), como o chat novo de uma licitação; `link` abre fora da WEB. */
export type AvisoDoRobo = { id: string; titulo: string; texto: string | null; em: string | null; link: string | null; avisados: number };
/** Uma mensagem do chat de um processo acompanhado; `em` em Brasília (AAAA-MM-DDTHH:MM). */
export type MensagemDoChat = { id: string; em: string | null; autor: string | null; texto: string | null };
/**
 * Um processo que o robô acompanha (PUT /processos/{robo} e os avisos), como uma licitação do portal_compras, com o último
 * registro do chat. `naoVisto`: um aviso chegou depois do último "visto" desta pessoa.
 */
export type ProcessoAcompanhado = {
  id: string; chave: string; numero: string | null; municipio: string | null; uf: string | null; abertura: string | null; link: string | null;
  situacao: 'lido' | 'vazio' | 'erro'; mensagens: MensagemDoChat[]; avisadoEm: string | null; naoVisto: boolean;
};

/** "006/2026 · Boqueirão do Leão-RS"; sem número, a chave do portal. */
export const nomeDoProcesso = (p: Pick<ProcessoAcompanhado, 'numero' | 'municipio' | 'uf' | 'chave'>) =>
  [p.numero ?? p.chave, p.municipio && `${p.municipio}${p.uf ? `-${p.uf}` : ''}`].filter(Boolean).join(' · ');

/** O que mudou e não foi visto primeiro; depois pela mensagem mais nova; chat vazio por último. */
export const ordenarProcessos = (lista: ProcessoAcompanhado[]) => [...lista].sort((a, b) =>
  Number(b.naoVisto) - Number(a.naoVisto) || (b.mensagens[0]?.em ?? '').localeCompare(a.mensagens[0]?.em ?? '') || nomeDoProcesso(a).localeCompare(nomeDoProcesso(b)));

export type Automacao = {
  id: string;
  nome: string;
  descricao: string;
  tecnologia?: string;
  agenda: AgendaParte[] | null;
  maquina: string;
  tarefa?: string;
  comando?: string;
  pasta?: string;
  relatorios?: string;
  log?: string;
  /** Grava no ERP (na hora marcada, sozinho: o "Pode fazer" da fase 2 ainda não existe). */
  grava?: boolean;
  dependeDe?: string[];
  /** Fora do cadastro (saiu do robos.json) ou desligado: vai para o fim, em cinza. */
  ativo?: boolean;
  /** Rótulo do estado do vigia quando não é o da cor (Rodando, Não roda hoje, Desligado…). */
  rotulo?: string;
  /** O horário de hoje ainda não chegou: a cor e os dados são os da última rodada. */
  aguardaHorario?: boolean;
  /** A cor do estado do vigia; sem ela, a da última rodada. */
  resultado?: Resultado;
  /** Problemas abertos do robô (a pendência mostrada é o mais recente). */
  problemasAbertos?: number;
  /** A última rodada lida (sem ela, "sem leitura"). */
  atual: (Rodada & { saidas: Saida[]; log: string[]; registro?: string }) | null;
  etapas: Etapa[];
  pendencia?: Pendencia;
  /** Rodadas anteriores conhecidas, da mais recente para a mais antiga. */
  historico: Rodada[];
  casos: Caso[];
  correcoes?: Correcao[];
  avisos?: AvisoDoRobo[];
};

// ---------------------------------------------------------------- datas

const emMin = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13) || 0, +iso.slice(14, 16) || 0) / 60000;
const deMin = (m: number) => new Date(m * 60000).toISOString().slice(0, 16);
const diaSemana = (dia: string) => new Date(emMin(dia) * 60000).getUTCDay();
const somarDias = (dia: string, n: number) => deMin(emMin(dia) + n * 1440).slice(0, 10);

export const hojeBrasilia = (agora = new Date()) => agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
export const agoraBrasilia = (agora = new Date()) =>
  `${hojeBrasilia(agora)}T${agora.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false })}`;
export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const dataHoraBr = (iso: string) => `${dataBr(iso)} ${iso.slice(11, 16)}`;
export const execucoesTexto = (n: number) => (n === 1 ? '1 execução' : `${n.toLocaleString('pt-BR')} execuções`);
/** "desde 08:10 · 20 execuções · última 09:45"; com a data quando o trecho passa de um dia. */
export function trechoTexto(t: Trecho) {
  const hora = (iso: string) => (t.desde.slice(0, 10) === t.ultima.slice(0, 10) ? iso.slice(11, 16) : dataHoraBr(iso));
  return `desde ${hora(t.desde)} · ${execucoesTexto(t.execucoes)} · última ${hora(t.ultima)}`;
}
export const duracaoTexto = (inicio: string, fim: string | null) => {
  if (!fim) return '—';
  const m = Math.max(0, Math.round(emMin(fim) - emMin(inicio)));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

function horariosDoDia(partes: AgendaParte[], dia: string): string[] {
  const d = diaSemana(dia);
  const r: string[] = [];
  for (const p of partes) {
    if (!p.dias.includes(d)) continue;
    if (p.tipo === 'horarios') r.push(...p.horas.map((h) => `${dia}T${h}`));
    else for (let m = emMin(`${dia}T${p.das}`); m <= emMin(`${dia}T${p.ate}`); m += p.minutos) r.push(deMin(m));
  }
  return r.sort();
}

export function proximaExecucao(agenda: AgendaParte[] | null, agora: string): string | null {
  if (!agenda?.length) return null;
  for (let d = 0; d < 15; d++) {
    const h = horariosDoDia(agenda, somarDias(agora.slice(0, 10), d)).find((x) => x > agora);
    if (h) return h;
  }
  return null;
}

const NOMES_DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function diasTexto(dias: number[]): string {
  const k = [...dias].sort().join();
  if (k === '0,1,2,3,4,5,6') return 'Todo dia';
  if (k === DIAS_UTEIS.join()) return 'Seg–sex';
  if (k === FIM_DE_SEMANA.join()) return 'Sáb e dom';
  return dias.map((d) => NOMES_DIAS[d]).join(', ');
}
const juntar = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0]);

export function agendaTexto(agenda: AgendaParte[] | null): string {
  if (!agenda?.length) return 'Horário a confirmar';
  return agenda
    .map((p) => (p.tipo === 'horarios'
      ? `${diasTexto(p.dias)} às ${juntar(p.horas)}`
      : `${diasTexto(p.dias)} a cada ${p.minutos} min, das ${p.das} às ${p.ate}`))
    .join('; ');
}

// ---------------------------------------------------------------- regras

export const resultadoDe = (a: Automacao): Resultado => a.resultado ?? a.atual?.resultado ?? 'sem_dados';
export const rotuloDe = (a: Automacao) => a.rotulo ?? (a.atual?.naoRodou ? 'Não rodou' : RESULTADOS[resultadoDe(a)].rotulo);

/** A rodada atual e as anteriores conhecidas, da mais recente para a mais antiga. */
export const rodadasDe = (a: Automacao): Rodada[] => (a.atual ? [a.atual, ...a.historico] : [...a.historico]);

/** A linha do erro, quando ela acrescenta algo ao resumo (o vigia costuma pôr o erro dentro do resumo). */
export const erroAlemDoResumo = (r: Pick<Rodada, 'erro' | 'resumo'> | null | undefined) =>
  (r?.erro && !r.resumo.includes(r.erro) ? r.erro : undefined);

export const rotuloDaRodada = (r: Rodada) => (r.rodando ? 'Rodando' : r.naoRodou ? 'Não rodou' : RESULTADOS[r.resultado].rotulo);

/** Da mais recente para a mais antiga, pelo fim (ou pelo início, se ainda roda): a refeita à mão pode ter o início do horário. */
export const ordenarRodadas = <T extends Rodada>(rs: T[]): T[] =>
  [...rs].sort((x, y) => (y.fim ?? y.inicio).localeCompare(x.fim ?? x.inicio) || y.inicio.localeCompare(x.inicio) || String(y.id).localeCompare(String(x.id)));

/** As rodadas por horário: a última tentativa, que dá a cor, e as anteriores do mesmo horário. */
export type Horario = { ultima: Rodada; anteriores: Rodada[] };
export function porHorario(rodadas: Rodada[]): Horario[] {
  const grupos = new Map<string, Rodada[]>();
  for (const r of ordenarRodadas(rodadas)) {
    const chave = r.prevista ?? r.id ?? r.inicio;
    grupos.set(chave, [...(grupos.get(chave) ?? []), r]);
  }
  return [...grupos.values()].map(([ultima, ...anteriores]) => ({ ultima, anteriores }));
}
export const falhouAntes = (h: Horario) => h.anteriores.some((r) => r.resultado === 'erro');
/** A hora prevista (HH:MM, do id `<robo>_AAAAMMDDTHHMM`), quando a rodada não começou nela. */
export function horaPrevista(r: Rodada): string | null {
  const m = /T(\d{2})(\d{2})$/.exec(r.prevista ?? '');
  const hora = m && `${m[1]}:${m[2]}`;
  return hora && hora !== r.inicio.slice(11, 16) ? hora : null;
}

/** Erros primeiro, depois as que aguardam, as que deram certo e as ainda sem leitura; empate pelo nome. */
export const ordenarAutomacoes = (as: Automacao[]) =>
  [...as].sort((x, y) => Number(x.ativo === false) - Number(y.ativo === false)
    || RESULTADOS[resultadoDe(x)].ordem - RESULTADOS[resultadoDe(y)].ordem || x.nome.localeCompare(y.nome, 'pt-BR'));

export function contarPorResultado(as: Automacao[]): Record<Resultado, number> {
  const c: Record<Resultado, number> = { erro: 0, aguardando: 0, ok: 0, sem_dados: 0 };
  for (const a of as) c[resultadoDe(a)]++;
  return c;
}

/** Cor da etapa no tema do MUI (cinza: não rodou). */
export const corEtapa = (r: EtapaResultado) => (r === 'pulada' ? 'grey.400' : RESULTADOS[r].cor);

export const automacaoPorId = (lista: Automacao[], id: string | undefined) => lista.find((a) => a.id === id) ?? null;
