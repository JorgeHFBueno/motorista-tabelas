// /testes/automacoes (2026-12-10): regras e dados da Central dos robôs (em memória; nada lê nem grava no Firestore).
// Só as automações que já conhecemos de verdade: o quadro "Central dos robôs" do Friday (primeira volta do vigia, 10/12 às
// 17:01) e o resumo do outro desenvolvedor ("O que fizemos", 10/12). O que ainda não sabemos fica em branco ("a confirmar"),
// sem inventar. Datas como AAAA-MM-DDTHH:MM, no horário de Brasília.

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
export type Pendencia = { titulo: string; causa: string; oQueFazer: string[]; comoConferir: string; caso?: string };
/** Ficha do caderno de casos. O conteúdo das fichas fica no acervo do outro desenvolvedor (acesso a pedir): por ora, só o nome. */
export type Caso = { nome: string; vezes?: number; causa?: string; solucao?: string };
export type Rodada = { inicio: string; fim: string | null; resultado: Resultado; resumo: string };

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
  /** Grava no ERP: as etapas que gravam só rodam com o "Pode fazer". */
  grava?: boolean;
  dependeDe?: string[];
  /** A última rodada lida (sem ela, "sem leitura"). */
  atual: (Rodada & { naoRodou?: boolean; saidas: Saida[]; log: string[] }) | null;
  etapas: Etapa[];
  pendencia?: Pendencia;
  /** Rodadas anteriores conhecidas, da mais recente para a mais antiga. */
  historico: Rodada[];
  casos: Caso[];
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

export const resultadoDe = (a: Automacao): Resultado => a.atual?.resultado ?? 'sem_dados';
export const rotuloDe = (a: Automacao) => (a.atual?.naoRodou ? 'Não rodou' : RESULTADOS[resultadoDe(a)].rotulo);

/** A rodada atual e as anteriores conhecidas, da mais recente para a mais antiga. */
export const rodadasDe = (a: Automacao): Rodada[] => (a.atual ? [a.atual, ...a.historico] : [...a.historico]);

/** Erros primeiro, depois as que aguardam, as que deram certo e as ainda sem leitura; empate pelo nome. */
export const ordenarAutomacoes = (as: Automacao[]) =>
  [...as].sort((x, y) => RESULTADOS[resultadoDe(x)].ordem - RESULTADOS[resultadoDe(y)].ordem || x.nome.localeCompare(y.nome, 'pt-BR'));

export function contarPorResultado(as: Automacao[]): Record<Resultado, number> {
  const c: Record<Resultado, number> = { erro: 0, aguardando: 0, ok: 0, sem_dados: 0 };
  for (const a of as) c[resultadoDe(a)]++;
  return c;
}

/** Cor da etapa no tema do MUI (cinza: não rodou). */
export const corEtapa = (r: EtapaResultado) => (r === 'pulada' ? 'grey.400' : RESULTADOS[r].cor);

// ---------------------------------------------------------------- dados

const MAQUINA = 'Máquina do robô (acesso pelo RustDesk)';
/** A primeira volta real do vigia, instalado na máquina do robô em 10/12 às 17:01. */
export const PRIMEIRA_VOLTA = '2026-12-10T17:01';

export const AUTOMACOES: Automacao[] = [
  {
    id: 'conciliacao',
    nome: 'Conciliação no ERP',
    descricao: 'Baixa em lote dos títulos pagos e "Aceitar" dos movimentos no ERP; depois as transferências entre contas, os financiamentos e a conferência dos caixas. Começa depois do OFX.',
    tecnologia: 'Python + Playwright',
    agenda: [{ tipo: 'horarios', horas: ['07:20'], dias: DIAS_UTEIS }],
    maquina: MAQUINA,
    comando: 'rodar_diario',
    pasta: 'T:\\SAMUEL\\conciliacao\\playwright',
    relatorios: 'T:\\SAMUEL\\conciliacao\\rodadas',
    log: 'diario_AAAAMMDD_HHMM.log',
    grava: true,
    dependeDe: ['ofx'],
    atual: {
      inicio: '2026-12-10T07:20',
      fim: '2026-12-10T07:22',
      resultado: 'erro',
      resumo: 'Parou com problema: 21 de 22 movimentos conciliados; um Pix de R$ 15.000,00 ficou sem Aceitar',
      saidas: [
        { rotulo: 'Lotes baixados', valor: '1' },
        { rotulo: 'Títulos', valor: '19 (R$ 68.709,54)' },
        { rotulo: 'Aceitar clicados', valor: '21' },
        { rotulo: 'Conciliados', valor: '21 de 22' },
        { rotulo: 'Pendências', valor: '5' },
        { rotulo: 'Caixas: pontos para olhar', valor: '12' },
      ],
      log: [
        '[executa] Sessao salva ainda valida, login automatico.',
        '[executa] Lote 09/12/2026 BANRISUL ARTEBASE PAGAR - 19 titulo(s)',
        '[executa]   Recibo emitido: 19 titulo(s), total 68.709,54',
        '[executa]   BANRISUL LEDUR: 1 Aceitar clicado(s).',
        '[executa]   BANRISUL ARTEBASE: 20 Aceitar clicado(s).',
        'RESUMO 09/12/2026 a 09/12/2026 (gravado)',
        '  lotes baixados: 1',
        '    - 09/12/2026 BANRISUL ARTEBASE PAGAR',
        '  lotes pulados (fazer na mao, nada foi gravado neles): 0',
        '  Aceitar em BANRISUL ARTEBASE: 20 clicado(s)',
        '  Aceitar em BANRISUL LEDUR: 1 clicado(s)',
        '  CONFERENCIA PELA API: 21 de 22 movimento(s) CONCILIADO(s)',
        '    !!! AINDA NAO CONCILIADO: 09/12/2026 BANRISUL LEDUR 15.000,00 Pix - LEDUR ENGENHARIA E CONST',
        '  pendencias (ficam pro Samuel): 5',
        'Relatorio salvo em: T:\\SAMUEL\\conciliacao\\rodadas\\2026-12-10_0722_auto_2026-12-09.md',
        '!!! Conciliacao (baixa em lote) terminou com problema (codigo 1). As etapas seguintes NAO rodaram - ver o relatorio dela em rodadas\\ antes de rodar de novo.',
        '# Conferencia dos caixas (so leitura) (T:\\SAMUEL\\auditoria-erp\\caixas\\confere_caixas.py)',
        'FIM: 12 ponto(s) para olhar',
        'Relatorio: T:\\SAMUEL\\conciliacao\\rodadas\\2026-12-10_0722_caixas.md',
        'FIM 10/12/2026 07:22  |  PAROU COM PROBLEMA',
      ],
    },
    etapas: [
      { nome: 'Baixa em lote', script: 'executa.py', grava: true, resultado: 'erro', resumo: '21 de 22 conciliados; Pix sem Aceitar' },
      { nome: 'Transferências entre contas', script: 'entre_contas.py --confirmar', grava: true, resultado: 'pulada', resumo: 'Não rodou: a etapa anterior parou' },
      { nome: 'Financiamentos', script: 'financiamento.py --confirmar', grava: true, resultado: 'pulada', resumo: 'Não rodou: a etapa anterior parou' },
      { nome: 'Conferência dos caixas', script: 'auditoria-erp\\caixas\\confere_caixas.py', grava: false, resultado: 'aguardando', resumo: '12 pontos para olhar' },
    ],
    pendencia: {
      titulo: 'Pix entre contas do grupo fica sem Aceitar',
      causa: 'Provável, ainda não corrigida: o executa.py põe o Pix na lista "já baixado, falta Aceitar" porque existe um lançamento de mesmo valor com o sinal contrário no mesmo banco e dia (ex.: a transitória do resgate do CDB). O Aceitar vai para o resgate e o Pix fica sem par. O casamento do "falta Aceitar" olha o valor sem o sinal. Nada é gravado errado.',
      oQueFazer: [
        'Conciliar o Pix à mão (é transferência entre contas do grupo ou retirada).',
        'Rodar as etapas que ficaram de fora: entre_contas.py --confirmar e financiamento.py --confirmar em conciliacao\\playwright\\ (gravam no ERP: só com o "Pode fazer").',
        'Corrigir o executa.py (comparar o sinal no "falta Aceitar"): tarefa à parte.',
      ],
      comoConferir: 'A Query 33 do dia mostra o Pix conciliado; os relatórios de entre contas e financiamento do dia ficam em rodadas\\.',
      caso: 'Pix entre contas do grupo fica sem Aceitar (2 vezes)',
    },
    historico: [{ inicio: '2026-12-07T07:20', fim: null, resultado: 'erro', resumo: 'Pix entre contas do grupo fica sem Aceitar' }],
    casos: [{ nome: 'Pix entre contas do grupo fica sem Aceitar', vezes: 2 }],
  },
  {
    id: 'ponto',
    nome: 'Ponto — arquivos para a contabilidade',
    descricao: 'Gera os arquivos do ponto para a contabilidade e registra em log_ponto.txt.',
    tecnologia: 'Power Automate',
    agenda: [{ tipo: 'horarios', horas: ['13:55'], dias: DIAS_UTEIS }],
    maquina: MAQUINA,
    pasta: 'V:\\PONTOS_TXT',
    log: 'log_ponto.txt',
    atual: {
      inicio: '2026-12-10T13:55',
      fim: null,
      naoRodou: true,
      resultado: 'erro',
      resumo: 'Não rodou: o Windows recusou a tarefa às 13:55 (0x800710E0, provavelmente usuário desconectado)',
      saidas: [
        { rotulo: 'Registros de hoje no log', valor: '0' },
        { rotulo: 'Agendador', valor: '0x800710E0 (2147946720), estado Ready' },
      ],
      log: [
        'nenhum registro de hoje em V:\\PONTOS_TXT\\log_ponto.txt',
        'Agendador: ultima execucao 2026-12-10T13:55:55, resultado 2147946720, estado Ready',
      ],
    },
    etapas: [],
    pendencia: {
      titulo: 'Robô não rodou no horário',
      causa: 'Os motivos já vistos: máquina do robô desligada ou reiniciada sem ninguém logado (as tarefas só rodam com o usuário conectado); tarefa desabilitada; Power Automate parado no login. As tarefas não recuperam horário perdido (de propósito).',
      oQueFazer: [
        'Ver no Agendador a última execução e o resultado da tarefa.',
        'Se a máquina reiniciou: fazer o login no Windows pelo RustDesk.',
        'Rodar a tarefa à mão: Start-ScheduledTask "<nome da tarefa>".',
      ],
      comoConferir: 'A próxima volta do vigia mostra o robô como OK.',
      caso: 'Robô não rodou no horário',
    },
    historico: [],
    casos: [{ nome: 'Robô não rodou no horário' }, { nome: 'Power Automate parado no login depois de religar' }],
  },
  {
    id: 'vigia',
    nome: 'Vigia dos robôs',
    descricao: 'Lê o log de cada robô e o Agendador, classifica cada um (OK, falha, não rodou, rodando, aguardando) e põe os problemas novos na fila. Sem IA. Se ninguém pega um problema, avisa por e-mail.',
    tecnologia: 'Python (sem IA)',
    agenda: [
      { tipo: 'intervalo', minutos: 5, das: '07:30', ate: '18:00', dias: DIAS_UTEIS },
      { tipo: 'horarios', horas: ['18:15', '19:45'], dias: DIAS_UTEIS },
      { tipo: 'horarios', horas: ['12:30'], dias: FIM_DE_SEMANA },
    ],
    maquina: MAQUINA,
    tarefa: 'Central - Vigia',
    comando: 'python vigia.py',
    pasta: 'T:\\SAMUEL\\central-robos',
    atual: {
      inicio: PRIMEIRA_VOLTA,
      fim: PRIMEIRA_VOLTA,
      resultado: 'aguardando',
      resumo: 'Primeira volta: achou 2 problemas e 3 tarefas fora do cadastro; o aviso por e-mail ainda não foi conferido',
      saidas: [
        { rotulo: 'Problemas achados', valor: '2' },
        { rotulo: 'Tarefas incluídas no cadastro', valor: '3' },
      ],
      log: [],
    },
    etapas: [
      { nome: 'Ler logs e Agendador', script: 'leitores.py', grava: false, resultado: 'ok', resumo: 'Testados com os logs de 18/11, 01/12, 09/12 e 10/12' },
      { nome: 'Pôr os problemas na fila', script: 'vigia.py', grava: false, resultado: 'ok', resumo: '2 problemas' },
      { nome: 'Aviso por e-mail', script: 'vigia.py', grava: false, resultado: 'aguardando', resumo: 'Primeiro e-mail ainda não conferido' },
    ],
    pendencia: {
      titulo: 'Conferir o aviso por e-mail e o login do Claude',
      causa: 'Instalado em 10/12. O login do Claude na máquina do robô está vencido ("OAuth session expired"), e o primeiro e-mail de aviso ainda não foi conferido.',
      oQueFazer: ['Na máquina do robô, refazer o login do Claude: claude e depois /login.', 'Conferir se o primeiro e-mail de aviso chega.'],
      comoConferir: 'O e-mail chega com a lista de problemas e o passo a passo.',
    },
    historico: [],
    casos: [],
  },
  {
    id: 'ofx',
    nome: 'Extratos OFX dos bancos',
    descricao: 'Baixa os extratos OFX dos bancos e registra em log_bancos.txt; a conciliação só começa depois dele. Incluída no cadastro do vigia na primeira volta.',
    agenda: null,
    maquina: MAQUINA,
    log: 'log_bancos.txt',
    atual: null,
    etapas: [],
    historico: [],
    casos: [{ nome: 'Sicredi não preenche o usuário' }],
  },
  {
    id: 'sessao-erp',
    nome: 'Sessão do ERP',
    descricao: 'Tarefa da sessão do ERP usada pelos robôs. Incluída no cadastro do vigia na primeira volta; o que faz e o horário, a confirmar.',
    agenda: null,
    maquina: MAQUINA,
    atual: null,
    etapas: [],
    historico: [],
    casos: [{ nome: 'Sessão do ERP expirou na rodada' }],
  },
  {
    id: 'sessao-sieg',
    nome: 'Sessão do SIEG',
    descricao: 'Tarefa da sessão do SIEG. Incluída no cadastro do vigia na primeira volta; o que faz e o horário, a confirmar.',
    agenda: null,
    maquina: MAQUINA,
    atual: null,
    etapas: [],
    historico: [],
    casos: [],
  },
];

export const automacaoPorId = (id: string | undefined) => AUTOMACOES.find((a) => a.id === id) ?? null;
