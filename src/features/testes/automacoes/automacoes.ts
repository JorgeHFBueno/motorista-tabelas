// /testes/automacoes (2026-12-10): regras e dados fictícios da Central dos robôs (em memória; nada lê nem grava no Firestore).
// O ponto de partida é o quadro "Central dos robôs" do Friday (/friday/quadros/1796929614072924), onde o vigia do outro
// desenvolvedor abre um item quando um robô para: os dois casos de lá (Conciliação e Ponto) estão aqui com os textos reais;
// as demais automações são exemplos até chegar a lista dele. Datas como AAAA-MM-DDTHH:MM, no horário de Brasília.

/** Vermelho = erro (parou ou não rodou); amarelo = rodou em partes; verde = tudo certo. A lista mostra nessa ordem. */
export type Resultado = 'erro' | 'parcial' | 'ok';
export const RESULTADOS: Record<Resultado, { rotulo: string; cor: 'error' | 'warning' | 'success'; ordem: number }> = {
  erro: { rotulo: 'Erro', cor: 'error', ordem: 0 },
  parcial: { rotulo: 'Rodou em partes', cor: 'warning', ordem: 1 },
  ok: { rotulo: 'Tudo certo', cor: 'success', ordem: 2 },
};
const LETRA: Record<string, Resultado> = { e: 'erro', p: 'parcial', o: 'ok' };

export type Agenda =
  | { tipo: 'diario'; hora: string; diasUteis?: boolean }
  | { tipo: 'semanal'; diaSemana: number; hora: string }
  | { tipo: 'intervalo'; minutos: number; das: string; ate: string; diasUteis?: boolean };

export type EtapaResultado = Resultado | 'pulada';
export type Etapa = { nome: string; script: string; grava: boolean; resultado: EtapaResultado; resumo: string };
export type Saida = { rotulo: string; valor: string };
export type Pendencia = {
  titulo: string;
  /** Precisa de alguém: autorizar o que grava no ERP ("Pode fazer") ou agir à mão. */
  aguardandoVoce: boolean;
  causa: string;
  oQueFazer: string[];
  comoConferir: string;
  caso?: string;
};
export type Caso = { nome: string; vezes: number; causa: string; solucao: string };

export type Automacao = {
  id: string;
  nome: string;
  descricao: string;
  tecnologia: string;
  agenda: Agenda;
  duracaoMin: number;
  maquina: string;
  tarefa: string;
  comando: string;
  pasta: string;
  relatorios?: string;
  /** Grava no ERP: as etapas que gravam só rodam com o "Pode fazer". */
  grava: boolean;
  dependeDe?: string[];
  atual: { resultado: Resultado; naoRodou?: boolean; resumo: string; saidas: Saida[]; log: string[] };
  etapas: Etapa[];
  pendencia?: Pendencia;
  /** Rodadas anteriores, da mais recente para a mais antiga: o (tudo certo), p (em partes), e (erro). */
  historico: string;
  casos: Caso[];
};

export type Rodada = { inicio: string; fim: string | null; resultado: Resultado; resumo: string };

// ---------------------------------------------------------------- datas

const emMin = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13) || 0, +iso.slice(14, 16) || 0) / 60000;
const deMin = (m: number) => new Date(m * 60000).toISOString().slice(0, 16);
const diaSemana = (iso: string) => new Date(emMin(iso.slice(0, 10)) * 60000).getUTCDay();
const util = (iso: string) => diaSemana(iso) !== 0 && diaSemana(iso) !== 6;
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

/** Os horários em que a agenda roda num dia (vazio se não roda nesse dia). */
function horariosDoDia(a: Agenda, dia: string): string[] {
  if (a.tipo === 'diario') return !a.diasUteis || util(dia) ? [`${dia}T${a.hora}`] : [];
  if (a.tipo === 'semanal') return diaSemana(dia) === a.diaSemana ? [`${dia}T${a.hora}`] : [];
  if (a.diasUteis && !util(dia)) return [];
  const r: string[] = [];
  for (let m = emMin(`${dia}T${a.das}`); m <= emMin(`${dia}T${a.ate}`); m += a.minutos) r.push(deMin(m));
  return r;
}

/** As últimas `n` execuções previstas até `agora`, da mais recente para a mais antiga. */
export function ultimasExecucoes(a: Agenda, agora: string, n: number): string[] {
  const r: string[] = [];
  for (let d = 0; r.length < n && d < 400; d++) {
    const dia = somarDias(agora.slice(0, 10), -d);
    r.push(...horariosDoDia(a, dia).filter((h) => h <= agora).reverse());
  }
  return r.slice(0, n);
}

export function proximaExecucao(a: Agenda, agora: string): string | null {
  for (let d = 0; d < 400; d++) {
    const h = horariosDoDia(a, somarDias(agora.slice(0, 10), d)).find((x) => x > agora);
    if (h) return h;
  }
  return null;
}

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export function agendaTexto(a: Agenda): string {
  if (a.tipo === 'diario') return `${a.diasUteis ? 'Dias úteis' : 'Todo dia'} às ${a.hora}`;
  if (a.tipo === 'semanal') return `Toda ${DIAS[a.diaSemana]} às ${a.hora}`;
  return `A cada ${a.minutos} min, das ${a.das} às ${a.ate}${a.diasUteis ? ' (dias úteis)' : ''}`;
}

// ---------------------------------------------------------------- regras

/** As rodadas da automação: a atual (com o resultado de agora) e as anteriores do histórico. */
export function rodadasDe(a: Automacao, agora: string): Rodada[] {
  const horarios = ultimasExecucoes(a.agenda, agora, a.historico.length + 1);
  return horarios.map((inicio, i) => {
    if (i === 0) {
      return { inicio, fim: a.atual.naoRodou ? null : deMin(emMin(inicio) + a.duracaoMin), resultado: a.atual.resultado, resumo: a.atual.resumo };
    }
    const resultado = LETRA[a.historico[i - 1]] ?? 'ok';
    const caso = a.casos[(i - 1) % Math.max(1, a.casos.length)];
    return {
      inicio,
      fim: deMin(emMin(inicio) + a.duracaoMin + ((i * 7) % 3)),
      resultado,
      resumo: resultado === 'ok' || !caso ? 'Tudo certo' : caso.nome,
    };
  });
}

/** Erros primeiro, depois as que rodaram em partes, depois as que deram certo; empate pelo nome. */
export const ordenarAutomacoes = (as: Automacao[]) =>
  [...as].sort((x, y) => RESULTADOS[x.atual.resultado].ordem - RESULTADOS[y.atual.resultado].ordem || x.nome.localeCompare(y.nome, 'pt-BR'));

export function contarPorResultado(as: Automacao[]): Record<Resultado, number> {
  const c: Record<Resultado, number> = { erro: 0, parcial: 0, ok: 0 };
  for (const a of as) c[a.atual.resultado]++;
  return c;
}

/** Cor da etapa no tema do MUI (cinza: não rodou). */
export const corEtapa = (r: EtapaResultado) => (r === 'pulada' ? 'grey.400' : `${RESULTADOS[r].cor}.main`);

/** Quantas das últimas rodadas deram certo (para a faixa do card). */
export const taxaDeAcerto = (rodadas: Rodada[]) => (rodadas.length ? rodadas.filter((r) => r.resultado === 'ok').length / rodadas.length : 0);

/** Troca {data} e {ontem} (DD/MM/AAAA) pelos dias da rodada, nos textos e no log do exemplo. */
export function preencher(texto: string, inicio: string): string {
  const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const dia = inicio.slice(0, 10);
  let ontem = somarDias(dia, -1);
  while (!util(ontem)) ontem = somarDias(ontem, -1);
  return texto.replaceAll('{data}', br(dia)).replaceAll('{ontem}', br(ontem)).replaceAll('{hora}', inicio.slice(11, 16));
}

// ---------------------------------------------------------------- dados de exemplo

const PC = 'PC de automações (acesso pelo RustDesk)';
const PASTA = 'T:\\SAMUEL';

export const AUTOMACOES: Automacao[] = [
  {
    id: 'conciliacao',
    nome: 'Conciliação no ERP',
    descricao: 'Baixa em lote dos títulos pagos e "Aceitar" dos movimentos no ERP, depois as transferências entre contas, os financiamentos e a conferência dos caixas.',
    tecnologia: 'Python + Playwright',
    agenda: { tipo: 'diario', hora: '07:20', diasUteis: true },
    duracaoMin: 2,
    maquina: PC,
    tarefa: 'Conciliacao - rodar_diario',
    comando: 'python rodar_diario.py --auto',
    pasta: `${PASTA}\\conciliacao\\playwright`,
    relatorios: `${PASTA}\\conciliacao\\rodadas`,
    grava: true,
    dependeDe: ['ofx'],
    atual: {
      resultado: 'erro',
      resumo: 'Parou com problema: 21 de 22 movimentos conciliados; um Pix de R$ 15.000,00 ficou sem par',
      saidas: [
        { rotulo: 'Lotes baixados', valor: '1' },
        { rotulo: 'Títulos', valor: '19 (R$ 68.709,54)' },
        { rotulo: 'Aceitar clicados', valor: '21' },
        { rotulo: 'Conciliados', valor: '21 de 22' },
        { rotulo: 'Pendências', valor: '5' },
      ],
      log: [
        '[executa] Sessao salva ainda valida, login automatico.',
        '[executa] Lote {ontem} BANRISUL ARTEBASE PAGAR - 19 titulo(s)',
        '[executa]   Recibo emitido: 19 titulo(s), total 68.709,54',
        '[executa]   BANRISUL LEDUR: 1 Aceitar clicado(s).',
        '[executa]   BANRISUL ARTEBASE: 20 Aceitar clicado(s).',
        'RESUMO {ontem} a {ontem} (gravado)',
        '  lotes baixados: 1',
        '  CONFERENCIA PELA API: 21 de 22 movimento(s) CONCILIADO(s)',
        '    !!! AINDA NAO CONCILIADO: {ontem} BANRISUL LEDUR 15.000,00 Pix - LEDUR ENGENHARIA E CONST',
        '  pendencias (ficam pro Samuel): 5',
        '!!! Conciliacao (baixa em lote) terminou com problema (codigo 1). As etapas seguintes NAO rodaram.',
        '# Conferencia dos caixas (so leitura)',
        'FIM: 12 ponto(s) para olhar',
        'FIM {data} 07:22  |  PAROU COM PROBLEMA',
      ],
    },
    etapas: [
      { nome: 'Baixa em lote', script: 'executa.py', grava: true, resultado: 'erro', resumo: '21 de 22 conciliados; Pix sem Aceitar' },
      { nome: 'Transferências entre contas', script: 'entre_contas.py --confirmar', grava: true, resultado: 'pulada', resumo: 'Não rodou: a etapa anterior parou' },
      { nome: 'Financiamentos', script: 'financiamento.py --confirmar', grava: true, resultado: 'pulada', resumo: 'Não rodou: a etapa anterior parou' },
      { nome: 'Conferência dos caixas', script: 'auditoria-erp\\caixas\\confere_caixas.py', grava: false, resultado: 'parcial', resumo: '12 pontos para olhar' },
    ],
    pendencia: {
      titulo: 'Pix entre contas do grupo fica sem Aceitar',
      aguardandoVoce: true,
      causa: 'Provável, ainda não corrigida: o executa.py põe o Pix na lista "já baixado, falta Aceitar" porque existe um lançamento de mesmo valor com o sinal contrário no mesmo banco e dia (ex.: a transitória do resgate do CDB). O Aceitar vai para o resgate e o Pix fica sem par. O casamento do "falta Aceitar" olha o valor sem o sinal. Nada é gravado errado.',
      oQueFazer: [
        'Conciliar o Pix à mão (é transferência entre contas do grupo ou retirada).',
        'Rodar as etapas que ficaram de fora: entre_contas.py --confirmar e financiamento.py --confirmar em conciliacao\\playwright\\ (gravam no ERP: só com o "Pode fazer").',
        'Corrigir o executa.py (comparar o sinal no "falta Aceitar"): tarefa à parte.',
      ],
      comoConferir: 'A Query 33 do dia mostra o Pix conciliado; os relatórios de entre contas e financiamento do dia ficam em rodadas\\.',
      caso: 'Pix entre contas do grupo fica sem Aceitar (2 vezes)',
    },
    historico: 'ooooeooooooo',
    casos: [
      { nome: 'Pix entre contas do grupo fica sem Aceitar', vezes: 2, causa: 'Lançamento de mesmo valor e sinal contrário no mesmo banco e dia.', solucao: 'Conciliar à mão e rodar entre_contas e financiamento com o "Pode fazer".' },
      { nome: 'Sessão do ERP expirada', vezes: 3, causa: 'A sessão salva do Playwright venceu durante a noite.', solucao: 'Rodar de novo: o login automático refaz a sessão.' },
    ],
  },
  {
    id: 'ponto',
    nome: 'Ponto — arquivos para a contabilidade',
    descricao: 'Gera os arquivos do ponto do dia e deixa na pasta da contabilidade, registrando em log_ponto.txt.',
    tecnologia: 'Power Automate',
    agenda: { tipo: 'diario', hora: '13:55', diasUteis: true },
    duracaoMin: 6,
    maquina: PC,
    tarefa: 'Ponto - arquivos contabilidade',
    comando: 'Power Automate: fluxo "Ponto contabilidade"',
    pasta: 'V:\\PONTOS_TXT',
    grava: false,
    atual: {
      resultado: 'erro',
      naoRodou: true,
      resumo: 'Não rodou no horário: nenhum registro de hoje em log_ponto.txt',
      saidas: [
        { rotulo: 'Registros hoje', valor: '0' },
        { rotulo: 'Agendador', valor: 'resultado 2147946720, estado Ready' },
      ],
      log: [
        'nenhum registro de hoje em V:\\PONTOS_TXT\\log_ponto.txt',
        'Agendador: ultima execucao {data} 13:55:55, resultado 2147946720, estado Ready',
      ],
    },
    etapas: [
      { nome: 'Exportar o ponto', script: 'fluxo Ponto contabilidade', grava: false, resultado: 'erro', resumo: 'Não começou' },
      { nome: 'Copiar para a contabilidade', script: 'fluxo Ponto contabilidade', grava: false, resultado: 'pulada', resumo: 'Não rodou' },
    ],
    pendencia: {
      titulo: 'Robô não rodou no horário',
      aguardandoVoce: true,
      causa: 'Os motivos já vistos: máquina do robô desligada ou reiniciada sem ninguém logado (as tarefas só rodam com o usuário conectado); tarefa desabilitada; Power Automate parado no login. As tarefas não recuperam horário perdido (de propósito).',
      oQueFazer: [
        'Ver no Agendador a última execução e o resultado da tarefa (o vigia já traz isso quando roda na máquina do robô).',
        'Se a máquina reiniciou: fazer o login no Windows pelo RustDesk.',
        'Rodar a tarefa à mão: Start-ScheduledTask "<nome da tarefa>".',
      ],
      comoConferir: 'O próximo ciclo do vigia mostra o robô como OK.',
      caso: 'Robô não rodou no horário (primeira vez)',
    },
    historico: 'oooooooooooo',
    casos: [
      { nome: 'Robô não rodou no horário', vezes: 0, causa: 'Máquina reiniciada sem login, tarefa desabilitada ou Power Automate parado no login.', solucao: 'Login pelo RustDesk e Start-ScheduledTask.' },
    ],
  },
  {
    id: 'tarifas',
    nome: 'Tarifas bancárias no ERP',
    descricao: 'Lê as tarifas dos extratos e prepara os lançamentos no ERP; o lançamento só acontece com o "Pode fazer".',
    tecnologia: 'Python + Playwright',
    agenda: { tipo: 'diario', hora: '08:10', diasUteis: true },
    duracaoMin: 3,
    maquina: PC,
    tarefa: 'Tarifas - lancar',
    comando: 'python tarifas.py --preparar',
    pasta: `${PASTA}\\tarifas`,
    relatorios: `${PASTA}\\tarifas\\rodadas`,
    grava: true,
    dependeDe: ['ofx'],
    atual: {
      resultado: 'parcial',
      resumo: 'Rodou em partes: 7 tarifas preparadas (R$ 312,40), esperando o "Pode fazer" para lançar',
      saidas: [
        { rotulo: 'Tarifas lidas', valor: '7' },
        { rotulo: 'Valor', valor: 'R$ 312,40' },
        { rotulo: 'Lançadas', valor: '0 de 7' },
      ],
      log: ['[tarifas] 4 banco(s) lidos de log_bancos.txt', '[tarifas] 7 tarifa(s) preparadas, total 312,40', '[tarifas] Lancamento aguardando "Pode fazer"'],
    },
    etapas: [
      { nome: 'Ler as tarifas dos extratos', script: 'tarifas.py --preparar', grava: false, resultado: 'ok', resumo: '7 tarifas' },
      { nome: 'Lançar no ERP', script: 'tarifas.py --confirmar', grava: true, resultado: 'pulada', resumo: 'Esperando o "Pode fazer"' },
    ],
    pendencia: {
      titulo: '7 tarifas esperando o "Pode fazer"',
      aguardandoVoce: true,
      causa: 'Lançar no ERP grava dados: o robô prepara e espera a autorização.',
      oQueFazer: ['Conferir a lista no relatório do dia.', 'Dar o "Pode fazer": o robô lança e confere pela API.'],
      comoConferir: 'O relatório do dia em rodadas\\ mostra 7 de 7 lançadas.',
    },
    historico: 'oopooopooooo',
    casos: [{ nome: 'Esperando o "Pode fazer"', vezes: 9, causa: 'Etapa que grava no ERP.', solucao: 'Autorizar depois de conferir o relatório.' }],
  },
  {
    id: 'vigia',
    nome: 'Vigia dos robôs',
    descricao: 'Confere cada robô (Agendador, logs e relatórios), monta o diagnóstico com o caderno de casos e o Claude e abre o item no Friday quando algo para.',
    tecnologia: 'Python + Claude',
    agenda: { tipo: 'intervalo', minutos: 30, das: '06:00', ate: '20:00' },
    duracaoMin: 1,
    maquina: PC,
    tarefa: 'Vigia dos robos',
    comando: 'python vigia.py',
    pasta: `${PASTA}\\vigia`,
    grava: false,
    atual: {
      resultado: 'parcial',
      resumo: 'Rodou em partes: 15 robôs conferidos, mas o diagnóstico saiu só do caderno (sessão do Claude expirada)',
      saidas: [
        { rotulo: 'Robôs conferidos', valor: '15' },
        { rotulo: 'Problemas abertos', valor: '2' },
        { rotulo: 'Diagnóstico', valor: 'só o caderno' },
      ],
      log: [
        '[vigia] 15 robo(s) conferidos, 2 com problema',
        '[vigia] resposta do Claude sem JSON (codigo 1): Failed to authenticate: OAuth session expired and could not be refreshed',
        '[vigia] resposta montada so com o caderno',
      ],
    },
    etapas: [
      { nome: 'Conferir os robôs', script: 'vigia.py', grava: false, resultado: 'ok', resumo: '15 conferidos' },
      { nome: 'Diagnóstico com o Claude', script: 'vigia.py (claude -p)', grava: false, resultado: 'erro', resumo: 'Sessão OAuth expirada' },
      { nome: 'Abrir itens no Friday', script: 'fridayApi', grava: false, resultado: 'ok', resumo: '2 itens' },
    ],
    pendencia: {
      titulo: 'Sessão do Claude expirada no PC de automações',
      aguardandoVoce: true,
      causa: 'A sessão OAuth do Claude na máquina do robô venceu e não renovou sozinha. O vigia segue funcionando, mas o diagnóstico sai só do caderno de casos, e o erro inteiro vai junto no texto do Friday.',
      oQueFazer: ['Entrar no PC de automações pelo RustDesk e refazer o login do Claude.', 'No vigia, não copiar a resposta de erro do Claude para o texto do Friday.'],
      comoConferir: 'O próximo ciclo traz o diagnóstico sem "Resposta montada só com o caderno".',
    },
    historico: 'oooooooooooo',
    casos: [{ nome: 'Sessão do Claude expirada', vezes: 1, causa: 'OAuth vencido na máquina do robô.', solucao: 'Refazer o login do Claude.' }],
  },
  {
    id: 'ofx',
    nome: 'Extratos OFX dos bancos',
    descricao: 'Baixa os extratos OFX de cada banco e registra em log_bancos.txt; a conciliação só começa depois dele.',
    tecnologia: 'Python + Playwright',
    agenda: { tipo: 'diario', hora: '07:00', diasUteis: true },
    duracaoMin: 9,
    maquina: PC,
    tarefa: 'Conciliacao - OFX',
    comando: 'python baixa_ofx.py',
    pasta: `${PASTA}\\conciliacao\\ofx`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 4 bancos, 214 movimentos',
      saidas: [{ rotulo: 'Bancos', valor: '4' }, { rotulo: 'Movimentos', valor: '214' }],
      log: ['[ofx] BANRISUL LEDUR ok', '[ofx] BANRISUL ARTEBASE ok', '[ofx] SICREDI ok', '[ofx] ITAU ok', '[ofx] log_bancos.txt gravado'],
    },
    etapas: [{ nome: 'Baixar os OFX', script: 'baixa_ofx.py', grava: false, resultado: 'ok', resumo: '4 bancos' }],
    historico: 'ooooooeooooo',
    casos: [{ nome: 'Token do banco pediu confirmação', vezes: 1, causa: 'O banco pediu o token no celular.', solucao: 'Confirmar o token e rodar de novo.' }],
  },
  {
    id: 'notas',
    nome: 'Notas fiscais da Expedição',
    descricao: 'Pega a fila "Ag. NF" do Cronograma Logístico pela cronoLogApi e gera a nota pela Expedição do ERP.',
    tecnologia: 'Python + Playwright',
    agenda: { tipo: 'intervalo', minutos: 10, das: '07:00', ate: '18:00', diasUteis: true },
    duracaoMin: 2,
    maquina: PC,
    tarefa: 'Notas - fila CronoLog',
    comando: 'python notas_expedicao.py',
    pasta: `${PASTA}\\notas`,
    grava: true,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: fila vazia; 4 notas geradas hoje',
      saidas: [{ rotulo: 'Notas hoje', valor: '4' }, { rotulo: 'Na fila', valor: '0' }],
      log: ['[notas] fila Ag. NF: 0 item(ns)'],
    },
    etapas: [{ nome: 'Ler a fila Ag. NF', script: 'cronoLogApi', grava: false, resultado: 'ok', resumo: 'Vazia' }, { nome: 'Gerar a nota', script: 'notas_expedicao.py', grava: true, resultado: 'ok', resumo: 'Nada a gerar' }],
    historico: 'oooooooooooo',
    casos: [{ nome: 'Expedição sem transportadora', vezes: 2, causa: 'A carga foi sem transportadora no ERP.', solucao: 'O erro vira observação marcando o ADMINISTRATIVO.' }],
  },
  {
    id: 'plannix',
    nome: 'Sincronização do Plannix',
    descricao: 'Atende a fila de sincronização dos pré-fabricados e PDFs pedida pela página da obra.',
    tecnologia: 'Python',
    agenda: { tipo: 'intervalo', minutos: 5, das: '07:00', ate: '19:00', diasUteis: true },
    duracaoMin: 1,
    maquina: PC,
    tarefa: 'Plannix - fila',
    comando: 'python plannix_fila.py',
    pasta: `${PASTA}\\plannix`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 2 pedidos atendidos hoje',
      saidas: [{ rotulo: 'Atendidos hoje', valor: '2' }, { rotulo: 'Na fila', valor: '0' }],
      log: ['[plannix] fila vazia'],
    },
    etapas: [{ nome: 'Atender a fila', script: 'plannix_fila.py', grava: false, resultado: 'ok', resumo: 'Vazia' }],
    historico: 'oooooooooooo',
    casos: [],
  },
  {
    id: 'cotacoes-email',
    nome: 'E-mails de cotação',
    descricao: 'Manda o pedido de cotação por e-mail aos fornecedores de cada categoria.',
    tecnologia: 'Python',
    agenda: { tipo: 'diario', hora: '09:00', diasUteis: true },
    duracaoMin: 4,
    maquina: PC,
    tarefa: 'Cotacoes - emails',
    comando: 'python cotacoes_email.py',
    pasta: `${PASTA}\\cotacoes`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 3 cotações, 148 e-mails enviados',
      saidas: [{ rotulo: 'Cotações', valor: '3' }, { rotulo: 'E-mails', valor: '148' }, { rotulo: 'Devolvidos', valor: '0' }],
      log: ['[cotacoes] 3 cotacao(oes), 148 email(s) enviados'],
    },
    etapas: [{ nome: 'Enviar os e-mails', script: 'cotacoes_email.py', grava: false, resultado: 'ok', resumo: '148 enviados' }],
    historico: 'ooooopoooooo',
    casos: [{ nome: 'E-mails devolvidos', vezes: 1, causa: 'Endereço do fornecedor desatualizado.', solucao: 'Corrigir o cadastro do fornecedor.' }],
  },
  {
    id: 'whatsapp',
    nome: 'WhatsApp das cotações (WAHA)',
    descricao: 'Mantém a sessão do WhatsApp no ar e passa as conversas para a ponte das cotações.',
    tecnologia: 'WAHA (Docker)',
    agenda: { tipo: 'intervalo', minutos: 15, das: '00:00', ate: '23:45' },
    duracaoMin: 1,
    maquina: PC,
    tarefa: 'WAHA - verificar sessao',
    comando: 'docker compose ps waha',
    pasta: `${PASTA}\\waha`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: sessão conectada há 3 dias',
      saidas: [{ rotulo: 'Sessão', valor: 'conectada' }, { rotulo: 'Mensagens hoje', valor: '37' }],
      log: ['[waha] sessao WORKING'],
    },
    etapas: [{ nome: 'Verificar a sessão', script: 'docker compose ps', grava: false, resultado: 'ok', resumo: 'WORKING' }],
    historico: 'oooooooooooo',
    casos: [{ nome: 'Sessão desconectada', vezes: 1, causa: 'O celular ficou sem internet.', solucao: 'Ler o QR de novo.' }],
  },
  {
    id: 'extracao-360',
    nome: 'Puxada do 360 (Financeiro)',
    descricao: 'Extrai as tabelas do Financeiro do 360 para a migração do ERP próprio.',
    tecnologia: 'PowerShell',
    agenda: { tipo: 'diario', hora: '05:30' },
    duracaoMin: 18,
    maquina: PC,
    tarefa: 'Extrair 360 - financeiro',
    comando: '.\\extrair-360.ps1 -Modulo financeiro',
    pasta: `${PASTA}\\extracao-360`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 34 tabelas extraídas',
      saidas: [{ rotulo: 'Tabelas', valor: '34' }, { rotulo: 'Tamanho', valor: '412 MB' }],
      log: ['[extrair-360] 34 tabela(s) ok'],
    },
    etapas: [{ nome: 'Extrair as tabelas', script: 'extrair-360.ps1', grava: false, resultado: 'ok', resumo: '34 tabelas' }],
    historico: 'oooooooooooo',
    casos: [],
  },
  {
    id: 'boletos',
    nome: 'Boletos do DDA',
    descricao: 'Lê os boletos do DDA e casa cada um com o título a pagar do ERP.',
    tecnologia: 'Python',
    agenda: { tipo: 'diario', hora: '08:30', diasUteis: true },
    duracaoMin: 3,
    maquina: PC,
    tarefa: 'DDA - boletos',
    comando: 'python dda.py',
    pasta: `${PASTA}\\dda`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 26 boletos, todos com título',
      saidas: [{ rotulo: 'Boletos', valor: '26' }, { rotulo: 'Sem título', valor: '0' }],
      log: ['[dda] 26 boleto(s), 26 casados'],
    },
    etapas: [{ nome: 'Casar boletos e títulos', script: 'dda.py', grava: false, resultado: 'ok', resumo: '26 de 26' }],
    historico: 'oopoooooopoo',
    casos: [{ nome: 'Boleto sem título', vezes: 2, causa: 'O título ainda não foi lançado no ERP.', solucao: 'Avisar o Financeiro para lançar.' }],
  },
  {
    id: 'xml-entrada',
    nome: 'XML das notas de entrada',
    descricao: 'Baixa os XML das notas emitidas contra a empresa e guarda para a escrituração.',
    tecnologia: 'Python',
    agenda: { tipo: 'diario', hora: '06:30' },
    duracaoMin: 5,
    maquina: PC,
    tarefa: 'XML entrada',
    comando: 'python xml_entrada.py',
    pasta: `${PASTA}\\xml-entrada`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 23 XML baixados',
      saidas: [{ rotulo: 'XML', valor: '23' }],
      log: ['[xml] 23 arquivo(s) baixados'],
    },
    etapas: [{ nome: 'Baixar os XML', script: 'xml_entrada.py', grava: false, resultado: 'ok', resumo: '23' }],
    historico: 'oooooooooooo',
    casos: [],
  },
  {
    id: 'caixa-email',
    nome: 'Resumo do caixa por e-mail',
    descricao: 'Manda à diretoria o saldo dos bancos e o que vence no dia.',
    tecnologia: 'Python',
    agenda: { tipo: 'diario', hora: '08:00', diasUteis: true },
    duracaoMin: 1,
    maquina: PC,
    tarefa: 'Caixa - email',
    comando: 'python resumo_caixa.py',
    pasta: `${PASTA}\\caixa`,
    grava: false,
    dependeDe: ['ofx'],
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: e-mail enviado a 3 pessoas',
      saidas: [{ rotulo: 'Destinatários', valor: '3' }],
      log: ['[caixa] email enviado'],
    },
    etapas: [{ nome: 'Montar e enviar', script: 'resumo_caixa.py', grava: false, resultado: 'ok', resumo: 'Enviado' }],
    historico: 'oooooooooooo',
    casos: [],
  },
  {
    id: 'certidoes',
    nome: 'Certidões negativas',
    descricao: 'Emite as certidões negativas (federal, estadual, municipal, FGTS e trabalhista) e avisa as que vencem.',
    tecnologia: 'Python + Playwright',
    agenda: { tipo: 'semanal', diaSemana: 1, hora: '06:00' },
    duracaoMin: 12,
    maquina: PC,
    tarefa: 'Certidoes',
    comando: 'python certidoes.py',
    pasta: `${PASTA}\\certidoes`,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 5 certidões válidas',
      saidas: [{ rotulo: 'Válidas', valor: '5 de 5' }, { rotulo: 'Vencem em 30 dias', valor: '1' }],
      log: ['[certidoes] 5 certidao(oes) ok'],
    },
    etapas: [{ nome: 'Emitir as certidões', script: 'certidoes.py', grava: false, resultado: 'ok', resumo: '5' }],
    historico: 'oooopooooooo',
    casos: [{ nome: 'Site da prefeitura fora do ar', vezes: 1, causa: 'Instabilidade do site.', solucao: 'Roda de novo na semana seguinte; emitir à mão se vencer antes.' }],
  },
  {
    id: 'copia',
    nome: 'Cópia das pastas dos robôs',
    descricao: 'Copia as pastas dos robôs (scripts, relatórios e logs) para o servidor.',
    tecnologia: 'Robocopy',
    agenda: { tipo: 'diario', hora: '22:00' },
    duracaoMin: 7,
    maquina: PC,
    tarefa: 'Copia pastas',
    comando: 'robocopy T:\\SAMUEL \\\\servidor\\robos /MIR',
    pasta: PASTA,
    grava: false,
    atual: {
      resultado: 'ok',
      resumo: 'Tudo certo: 1.284 arquivos conferidos',
      saidas: [{ rotulo: 'Arquivos', valor: '1.284' }, { rotulo: 'Copiados', valor: '37' }],
      log: ['[copia] robocopy codigo 1 (arquivos copiados)'],
    },
    etapas: [{ nome: 'Copiar', script: 'robocopy', grava: false, resultado: 'ok', resumo: '37 copiados' }],
    historico: 'oooooooooooo',
    casos: [],
  },
];

export const automacaoPorId = (id: string | undefined) => AUTOMACOES.find((a) => a.id === id) ?? null;
