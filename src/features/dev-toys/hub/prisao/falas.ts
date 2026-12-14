// Prisão do HUB do DEV (2026-12-11; antes, /automacoes/retro): o que cada um diz ao guarda. Os presos contam o card deles (situação, última e
// próxima rodada, depoimento, saídas, o que espera alguém); o diretor (o vigia) conta a ronda. Só texto, sem React.
import {
  agendaTexto, contarPorResultado, dataHoraBr, duracaoTexto, proximaExecucao, resultadoDe, rotuloDe, type Automacao, type Resultado,
} from '../../../automacoes/automacoes';
import { rostoDe, type Rosto } from '../../../automacoes/rostosLed';

export type Retrato = { tipo: 'preso'; resultado: Resultado; rosto: Rosto } | { tipo: 'diretor'; resultado: Resultado } | { tipo: 'nenhum' };
export type Opcao = { rotulo: string; ficha?: string; sair?: boolean };
export type Conversa = { falante: string; retrato: Retrato; paginas: string[]; opcoes: Opcao[] };

const VOLTAR: Opcao = { rotulo: 'Voltar à ronda' };

/** Nome curto para a placa da cela e para o diálogo. */
export const apelido = (a: Automacao) => a.nome;
export const dormindo = (a: Automacao) => Boolean(a.atual?.naoRodou);

function abertura(a: Automacao): string[] {
  const r = resultadoDe(a);
  if (r === 'sem_dados') {
    return [
      '. . . . . .',
      '(Está escuro demais aqui dentro. Ninguém acendeu a luz desta cela: o vigia ainda não trouxe nenhuma leitura deste detento.)',
    ];
  }
  if (dormindo(a)) return ['Zzz... zzz... hã?! Quem tá aí?', '...Ah, é o senhor, guarda. Eu dormi na hora de rodar. De novo. Mas foi o Windows que não me acordou, juro!'];
  if (r === 'erro') return ['*bzzzt* Seu guarda! Seu guarda! Eu sou inocente! *krrk*', 'Eu tava fazendo o meu serviço direitinho e aí... aí deu ruim. Mas a culpa é do sistema!'];
  if (r === 'aguardando') return ['Psiu... guarda. Chega mais.', 'Fiz metade do serviço e travei esperando alguém. Não é greve, não. É processo.'];
  return ['Tudo nos conformes, chefe! Rodei redondinho, nem um parafuso fora do lugar.'];
}

/** O preso conta o card dele, em páginas. */
export function conversaDoPreso(a: Automacao, agora: string): Conversa {
  const r = resultadoDe(a);
  const atual = a.atual;
  const proxima = proximaExecucao(a.agenda, agora);
  const paginas = [...abertura(a)];

  paginas.push([
    `FICHA DO DETENTO — ${a.nome}`,
    `Situação: ${rotuloDe(a)}`,
    `Última rodada: ${atual ? `${dataHoraBr(atual.inicio)} (${atual.naoRodou ? 'nem começou' : duracaoTexto(atual.inicio, atual.fim)})` : 'nenhuma lida ainda'}`,
    `Próxima: ${proxima ? dataHoraBr(proxima) : '—'} · ${agendaTexto(a.agenda)}`,
  ].join('\n'));

  if (atual) paginas.push(`Meu depoimento: "${atual.resumo}."`);
  if (atual?.saidas.length) {
    paginas.push(`Pros autos: ${atual.saidas.slice(0, 4).map((s) => `${s.rotulo}: ${s.valor}`).join(' · ')}.`);
  }
  const etapasPuladas = a.etapas.filter((e) => e.resultado === 'pulada');
  if (etapasPuladas.length) {
    paginas.push(`E o pior: ${etapasPuladas.map((e) => minuscula(e.nome)).join(' e ')} ficaram de fora. Ninguém me deixou terminar!`);
  }
  if (a.pendencia) {
    paginas.push(`Tem coisa esperando o senhor: ${a.pendencia.titulo}.\nPrimeiro passo: ${a.pendencia.oQueFazer[0] ?? a.pendencia.comoConferir}`);
  }
  if (r === 'sem_dados') {
    paginas.push(`(Na plaquinha da cela: ${a.nome}. Agenda: ${minuscula(agendaTexto(a.agenda))}. Quando o robos.json chegar, a luz acende.)`);
  } else if (r === 'ok') {
    paginas.push('Se o diretor perguntar, diz que eu sou o detento modelo, hein?');
  }

  return {
    falante: r === 'sem_dados' ? '???' : apelido(a),
    retrato: { tipo: 'preso', resultado: r, rosto: rostoDe(a) },
    paginas,
    opcoes: [{ rotulo: 'Ver a ficha completa', ficha: a.id }, VOLTAR],
  };
}

/** Só a primeira letra em minúscula ("Conferir … do Claude" → "conferir … do Claude"). */
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * O diretor (o vigia) conta a ronda: a última volta, os detentos por cor e, se o vigia também estiver no cadastro (id
 * "vigia"), o que ele mesmo está devendo. Sem sinal, ele confessa.
 */
export function conversaDoDiretor(presos: Automacao[], ultimaVolta: string | null, semSinal: boolean, vigia: Automacao | null = null): Conversa {
  const c = contarPorResultado(presos);
  const paginas = [
    'Ah, o guarda da ronda. Entre, entre. Eu sou o Diretor Vigia.',
    'Conto os detentos a cada 5 minutos, de segunda a sexta. No fim de semana, só às 12:30, que ninguém é de ferro. ...Bem, eu sou de ferro. Mas mesmo assim.',
  ];
  if (semSinal) {
    paginas.push(ultimaVolta
      ? `...Confesso, guarda: não conto ninguém desde ${dataHoraBr(ultimaVolta)}. Será que desligaram a máquina do robô? Ou ninguém fez login nela?`
      : '...Confesso, guarda: ainda não consegui contar ninguém. A máquina do robô está ligada?');
  }
  paginas.push([
    ultimaVolta ? `Última contagem: ${dataHoraBr(ultimaVolta)}.` : 'Ainda não fiz nenhuma contagem.',
    `${plural(presos.length, 'detento', 'detentos')} no pavilhão:`,
    `${plural(c.erro, 'encrenqueiro', 'encrenqueiros')} (luz vermelha), ${plural(c.aguardando, 'esperando alguém', 'esperando alguém')} (amarela),`,
    `${plural(c.ok, 'comportado', 'comportados')} (verde) e ${plural(c.sem_dados, 'que eu nem consigo enxergar', 'que eu nem consigo enxergar')}.`,
  ].join('\n'));
  if (vigia?.pendencia) {
    paginas.push(`Cá entre nós, guarda: ${minuscula(vigia.pendencia.titulo)}. ${vigia.pendencia.oQueFazer[0] ?? ''}`);
  }
  paginas.push('Ande pelo corredor e fale com eles pelas grades. Comece pelos de luz vermelha: são os que mais choram.');
  const resultado = semSinal ? 'erro' : vigia ? resultadoDe(vigia) : ultimaVolta ? 'ok' : 'sem_dados';
  return {
    falante: 'Diretor Vigia',
    retrato: { tipo: 'diretor', resultado },
    paginas,
    opcoes: vigia ? [{ rotulo: 'Ver a ficha do Diretor', ficha: vigia.id }, VOLTAR] : [VOLTAR],
  };
}

export function conversaDaCelaVazia(): Conversa {
  return {
    falante: 'Cela vazia',
    retrato: { tipo: 'nenhum' },
    paginas: ['Ninguém aqui. Uma cama arrumada e um vaso limpo.', 'Reservada para os robôs que ainda não chegaram no cadastro. O Samuel tem uns 15; aqui só entraram os que a gente conhece.'],
    opcoes: [],
  };
}

export function conversaDoObjeto(tipo: 'placa' | 'portao' | 'arquivo' | 'planta'): Conversa {
  const nenhum: Retrato = { tipo: 'nenhum' };
  if (tipo === 'placa') {
    return {
      falante: 'Placa',
      retrato: nenhum,
      paginas: ['PENITENCIÁRIA DE SEGURANÇA MÁXIMA PARA ROBÔS\nDiretor: Vigia · Turno: a cada 5 minutos', 'Visitas: nunca. Banho de sol: só no fim de semana, às 12:30.\nTentativas de fuga: só por Ctrl+C.'],
      opcoes: [],
    };
  }
  if (tipo === 'portao') {
    return {
      falante: 'Portão', retrato: nenhum, paginas: ['O portão dá para a praça do HUB. Acabou a ronda?'],
      opcoes: [{ rotulo: 'Voltar ao HUB', sair: true }, { rotulo: 'Ficar na ronda' }],
    };
  }
  if (tipo === 'arquivo') {
    return {
      falante: 'Arquivo',
      retrato: nenhum,
      paginas: ['"CADERNO DE CASOS — CONFIDENCIAL". Trancado.', 'A chave está com o Samuel. O pedido de acesso ao acervo já foi feito.'],
      opcoes: [],
    };
  }
  return { falante: 'Samambaia', retrato: nenhum, paginas: ['Uma samambaia de plástico.', 'Rodou 100% das vezes, nunca deu erro, nunca pediu nada. A única aqui dentro.'], opcoes: [] };
}

/** A cor do estado, para a luz da cela e o retrato. */
export const corDoEstado: Record<Resultado, string> = { erro: '#e5675f', aguardando: '#f0ae45', ok: '#3fbf8a', sem_dados: '#8a96a3' };
