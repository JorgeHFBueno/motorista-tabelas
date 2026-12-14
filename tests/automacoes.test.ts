import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DIAS_UTEIS, FIM_DE_SEMANA, agendaTexto, contarPorResultado, ordenarAutomacoes, proximaExecucao, resultadoDe, rodadasDe, rotuloDe,
  type AgendaParte, type Automacao,
} from '../src/features/automacoes/automacoes';
import { linkDaFicha, notasDoRobo, semLinksDoObsidian } from '../src/features/automacoes/acervo';
import { comDetalhe, montarCentral, resultadoDoEstado, rodadaDoDoc, semRodada, vigiaSemSinal } from '../src/features/automacoes/adaptar';
import { conversaDoDiretor, conversaDoPreso, dormindo } from '../src/features/dev-toys/hub/prisao/falas';
import { alvoNaFrente, livre, montarMapa } from '../src/features/dev-toys/hub/prisao/mapa';
import { COLUNAS, LINHAS, ROSTOS, corDoRosto, rostoDe, rostoNoInstante } from '../src/features/automacoes/rostosLed';
import { AUTOMACOES } from './automacoes-exemplo';

// Central dos robôs (/automacoes; esqueleto em 2026-12-10, real em 2026-12-11): regras, adaptador do Firestore e Retro. 2026-12-10 é uma quinta-feira.
const porId = (id: string) => AUTOMACOES.find((a) => a.id === id) as Automacao;

test('automacoes: errors first, then waiting, then all good, then without a reading', () => {
  const ordem = ordenarAutomacoes(AUTOMACOES).map(resultadoDe);
  const peso = { erro: 0, aguardando: 1, ok: 2, sem_dados: 3 };
  assert.deepEqual(ordem, [...ordem].sort((x, y) => peso[x] - peso[y]));
  assert.deepEqual(contarPorResultado(AUTOMACOES), { erro: 2, aguardando: 1, ok: 0, sem_dados: 3 });
});

test('automacoes: ids are unique and dependencies exist', () => {
  assert.equal(new Set(AUTOMACOES.map((a) => a.id)).size, AUTOMACOES.length);
  for (const a of AUTOMACOES) for (const d of a.dependeDe ?? []) assert.ok(AUTOMACOES.some((x) => x.id === d), `${a.id} → ${d}`);
});

test('automacoes: the vigia schedule (every 5 min on weekdays, 18:15 and 19:45, 12:30 on weekends)', () => {
  const vigia = porId('vigia').agenda as AgendaParte[];
  assert.equal(proximaExecucao(vigia, '2026-12-10T07:00'), '2026-12-10T07:30');
  assert.equal(proximaExecucao(vigia, '2026-12-10T17:01'), '2026-12-10T17:05');
  assert.equal(proximaExecucao(vigia, '2026-12-10T18:00'), '2026-12-10T18:15');
  assert.equal(proximaExecucao(vigia, '2026-12-11T19:45'), '2026-12-12T12:30');
  assert.equal(proximaExecucao(vigia, '2026-12-13T12:30'), '2026-12-14T07:30');
  assert.equal(agendaTexto(vigia), 'Seg–sex a cada 5 min, das 07:30 às 18:00; Seg–sex às 18:15 e 19:45; Sáb e dom às 12:30');
});

test('automacoes: daily on weekdays skips the weekend; no schedule means "a confirmar"', () => {
  const a: AgendaParte[] = [{ tipo: 'horarios', horas: ['07:20'], dias: DIAS_UTEIS }];
  assert.equal(proximaExecucao(a, '2026-12-11T08:00'), '2026-12-14T07:20');
  assert.equal(proximaExecucao([{ tipo: 'horarios', horas: ['10:00'], dias: FIM_DE_SEMANA }], '2026-12-10T08:00'), '2026-12-12T10:00');
  assert.equal(proximaExecucao(null, '2026-12-10T08:00'), null);
  assert.equal(agendaTexto(null), 'Horário a confirmar');
});

test('automacoes: current run first; an automation without a reading has no runs', () => {
  const conc = rodadasDe(porId('conciliacao'));
  assert.deepEqual(conc.map((r) => r.inicio), ['2026-12-10T07:20', '2026-12-07T07:20']);
  assert.equal(rotuloDe(porId('ponto')), 'Não rodou');
  assert.equal(porId('ponto').atual?.fim, null);
  assert.deepEqual(rodadasDe(porId('ofx')), []);
  assert.equal(rotuloDe(porId('ofx')), 'Sem leitura');
});

// /automacoes/retro (2026-12-11): o mapa da prisão e as falas.
test('automacoes retro: one cell per prisoner (the vigia is the warden), worst first near the entrance', () => {
  const presos = ordenarAutomacoes(AUTOMACOES.filter((a) => a.id !== 'vigia'));
  const m = montarMapa(presos, dormindo);
  const ocupadas = m.celas.filter((c) => c.robo).map((c) => c.robo!.id);
  assert.deepEqual([...ocupadas].sort(), presos.map((a) => a.id).sort());
  const pertoDaEntrada = m.celas.reduce((a, b) => (b.x0 > a.x0 || (b.x0 === a.x0 && b.topo) ? b : a));
  assert.equal(pertoDaEntrada.robo?.id, presos[0].id);
  assert.ok(livre(m, m.inicio[0], m.inicio[1]));
  // O preso que não rodou começa na cama.
  const ponto = m.celas.find((c) => c.robo?.id === 'ponto')!;
  assert.deepEqual(ponto.inicio, ponto.cama);
});

test('automacoes retro: talking through the bars, to the warden and to the objects', () => {
  const presos = ordenarAutomacoes(AUTOMACOES.filter((a) => a.id !== 'vigia'));
  const m = montarMapa(presos, dormindo);
  const cela = m.celas.find((c) => c.robo?.id === 'conciliacao')!;
  const alvo = alvoNaFrente(m, cela.x0 + 1, cela.topo ? 5 : 7, cela.topo ? 'cima' : 'baixo');
  assert.equal(alvo?.tipo === 'cela' && alvo.cela.robo?.id, 'conciliacao');
  assert.equal(alvoNaFrente(m, cela.x0 + 1, 6, 'esquerda'), null);
  assert.deepEqual(alvoNaFrente(m, m.diretor[0], m.diretor[1] + 2, 'cima'), { tipo: 'diretor' });
  assert.deepEqual(alvoNaFrente(m, m.inicio[0], m.inicio[1], 'direita'), { tipo: 'portao' });
  assert.ok(!livre(m, cela.x0 + 1, cela.grades));
});

test('automacoes retro: each prisoner tells its card; the warden counts the round', () => {
  const conc = conversaDoPreso(porId('conciliacao'), '2026-12-11T08:00');
  const texto = conc.paginas.join('\n');
  assert.match(texto, /Situação: Erro/);
  assert.match(texto, /Última rodada: 10\/12 07:20 \(2 min\)/);
  assert.match(texto, /Próxima: 14\/12 07:20/);
  assert.match(texto, /Pix entre contas do grupo fica sem Aceitar/);
  assert.deepEqual(conc.opcoes[0], { rotulo: 'Ver a ficha completa', ficha: 'conciliacao' });
  assert.match(conversaDoPreso(porId('ponto'), '2026-12-11T08:00').paginas.join('\n'), /dormi na hora de rodar/);
  assert.equal(conversaDoPreso(porId('ofx'), '2026-12-11T08:00').falante, '???');
  const presos = AUTOMACOES.filter((a) => a.id !== 'vigia');
  assert.match(conversaDoDiretor(presos, '2026-12-10T17:01', false, porId('vigia')).paginas.join('\n'), /Última contagem: 10\/12 17:01\.\n5 detentos no pavilhão:\n2 encrenqueiros/);
  const semSinal = conversaDoDiretor(presos, '2026-12-10T17:01', true);
  assert.match(semSinal.paginas.join('\n'), /não conto ninguém desde 10\/12 17:01/);
  assert.equal(semSinal.retrato.tipo === 'diretor' && semSinal.retrato.resultado, 'erro');
});

// O que o vigia grava (automacoes/cadastro, automacoes/estado, automacoes-problemas) no modelo das telas.
const ts = (iso: string) => ({ toDate: () => new Date(iso) });
const cadastro = {
  versao: 'abc',
  robos: [
    { id: 'conciliacao', nome: 'Conciliação no ERP', agenda: [{ tipo: 'horarios', horas: ['07:20'], dias: DIAS_UTEIS }], grava: true,
      etapas: [{ id: 'baixa', nome: 'Baixa em lote', script: 'executa.py', grava: true }, { id: 'entre_contas', nome: 'Entre contas', grava: true }] },
    { id: 'ponto', nome: 'Ponto', agenda: [{ tipo: 'horarios', horas: ['12:00'], dias: DIAS_UTEIS }] },
    { id: 'sessao-sieg', nome: 'Sessão do SIEG', agenda: null },
    { id: 'ofx_fluxo', nome: 'OFX (Power Automate)', agenda: null },
    { id: 'antigo', nome: 'Robô antigo', ativo: false },
  ],
};
const estado = {
  voltaEm: ts('2026-12-10T20:01:12Z'), vigia: { maquina: 'DESKTOP-MH1GKCV' },
  robos: {
    conciliacao: { estado: 'falha', rodada: 'conciliacao_20261210T0720', inicio: ts('2026-12-10T10:20:00Z'), fim: ts('2026-12-10T10:22:00Z'), resumo: null,
      etapas: [{ id: 'baixa', estado: 'falha' }, { id: 'entre_contas', estado: 'pulada' }], saidas: [] },
    ponto: { estado: 'nao_rodou', rodada: 'ponto_20261210T1200', inicio: ts('2026-12-10T15:00:00Z'), fim: null },
    'sessao-sieg': { estado: 'fora_do_dia', rodada: null },
    ofx_fluxo: { estado: 'rodando', anterior: 'ok', rodada: 'ofx_fluxo_20261210T1700', inicio: ts('2026-12-10T20:00:00Z'), fim: null },
  },
};
const abertos = [
  { id: 'p-velho', data: { robo: 'conciliacao', titulo: 'Velho', status: 'aberto', abertoEm: ts('2026-12-09T10:00:00Z') } },
  { id: 'p-novo', data: { robo: 'conciliacao', titulo: 'Pix sem Aceitar', status: 'aberto', abertoEm: ts('2026-12-10T10:23:00Z'), causa: 'Sinal', oQueFazer: ['Conciliar à mão'],
    diagnostico: { texto: 'O Pix casou com o resgate do CDB.', por: { nome: 'Samuel' } } } },
];

test('central: the eight vigia states become the screen colors and labels; running keeps the color of before', () => {
  assert.deepEqual(['ok', 'falha', 'nao_rodou', 'aguardando', 'fora_do_dia', 'sem_dados', 'desligado'].map((e) => resultadoDoEstado(e)),
    ['ok', 'erro', 'erro', 'aguardando', 'sem_dados', 'sem_dados', 'sem_dados']);
  assert.equal(resultadoDoEstado('rodando', 'falha'), 'erro');
  const { automacoes, ultimaVolta, maquina } = montarCentral(cadastro, estado, abertos);
  assert.equal(ultimaVolta, '2026-12-10T17:01');
  assert.equal(maquina, 'DESKTOP-MH1GKCV');
  const por = (id: string) => automacoes.find((a) => a.id === id)!;
  assert.equal(resultadoDe(por('conciliacao')), 'erro');
  assert.equal(por('conciliacao').atual?.inicio, '2026-12-10T07:20');
  assert.deepEqual(por('conciliacao').etapas.map((e) => [e.nome, e.resultado]), [['Baixa em lote', 'erro'], ['Entre contas', 'pulada']]);
  assert.equal(por('conciliacao').pendencia?.titulo, 'Pix sem Aceitar', 'o problema mais recente');
  assert.equal(por('conciliacao').pendencia?.diagnostico?.texto, 'O Pix casou com o resgate do CDB.');
  assert.equal(por('conciliacao').problemasAbertos, 2);
  assert.equal(rotuloDe(por('ponto')), 'Não rodou');
  assert.equal(rotuloDe(por('sessao-sieg')), 'Não roda hoje');
  assert.equal(resultadoDe(por('sessao-sieg')), 'sem_dados');
  assert.deepEqual([rotuloDe(por('ofx_fluxo')), resultadoDe(por('ofx_fluxo'))], ['Rodando', 'ok']);
  assert.equal(por('antigo').ativo, false);
  assert.deepEqual(ordenarAutomacoes(automacoes).map((a) => a.id), ['conciliacao', 'ponto', 'ofx_fluxo', 'sessao-sieg', 'antigo']);
  assert.deepEqual(montarCentral(undefined, undefined, []).automacoes, [], 'antes do primeiro envio');
});

test('central detail: the current round brings log and outputs; the others become the history', () => {
  const { automacoes } = montarCentral(cadastro, estado, abertos);
  const conc = automacoes.find((a) => a.id === 'conciliacao')!;
  const rodadas = [
    rodadaDoDoc('conciliacao_20261210T0720', { estado: 'falha', inicio: ts('2026-12-10T10:20:00Z'), fim: ts('2026-12-10T10:22:00Z'), log: 'linha 1\nlinha 2', saidas: [{ rotulo: 'Conciliados', valor: '21 de 22' }], etapas: [{ id: 'baixa', estado: 'falha' }] }),
    rodadaDoDoc('conciliacao_20261209T0720', { estado: 'ok', inicio: ts('2026-12-09T10:20:00Z'), fim: ts('2026-12-09T10:21:00Z') }),
  ];
  const d = comDetalhe(conc, rodadas, [{ id: 'pix', nome: 'Pix sem Aceitar', ocorrencias: 2, conserto: 'Conciliar à mão' }, { id: 'velha', nome: 'Velha', arquivada: true }], cadastro.robos[0]);
  assert.deepEqual(d.atual?.log, ['linha 1', 'linha 2']);
  assert.equal(d.atual?.saidas[0].valor, '21 de 22');
  assert.deepEqual(d.historico.map((r) => r.resultado), ['ok']);
  assert.deepEqual(rodadasDe(d).map((r) => r.inicio), ['2026-12-10T07:20', '2026-12-09T07:20']);
  assert.deepEqual(d.casos.map((c) => [c.nome, c.vezes, c.solucao]), [['Pix sem Aceitar', 2, 'Conciliar à mão']]);
});

test('central: before today\'s time the robot keeps the color and the data of its last round; yellow is only for a partial round', () => {
  const volta = { voltaEm: ts('2026-12-14T11:55:00Z'), robos: {
    subcentro: { estado: 'aguardando', rodada: null, inicio: null },
    cno: { estado: 'aguardando', rodada: null, inicio: null },
    ponto: { estado: 'aguardando', rodada: null, inicio: null },
    novo: { estado: 'aguardando', rodada: null, inicio: null },
    parcial: { estado: 'aguardando', rodada: 'parcial_1', inicio: ts('2026-12-14T10:20:00Z') },
    varredura: { estado: 'ok', rodada: null, inicio: null },
    sieg: { estado: 'fora_do_dia', rodada: null, inicio: null },
    compras: { estado: 'desligado', rodada: null, inicio: null },
  } };
  assert.deepEqual(semRodada(volta), ['cno', 'compras', 'novo', 'ponto', 'sieg', 'subcentro', 'varredura']);
  assert.deepEqual(semRodada(undefined), []);
  const rodada = (robo: string, estado_: string) => rodadaDoDoc(`${robo}_1`, { estado: estado_, inicio: ts('2026-12-11T21:00:00Z'), fim: ts('2026-12-11T21:01:00Z') });
  const ultimas = { subcentro: rodada('subcentro', 'ok'), cno: rodada('cno', 'falha'), ponto: rodada('ponto', 'nao_rodou'), varredura: rodada('varredura', 'ok'), sieg: rodada('sieg', 'ok') };
  const cad = { robos: [...Object.keys(volta.robos).map((id) => ({ id, nome: id, ativo: id !== 'compras' })), { id: 'saiu', nome: 'saiu', ativo: false }] };
  const { automacoes } = montarCentral(cad, volta, [], ultimas);
  assert.deepEqual(Object.fromEntries(automacoes.map((a) => [a.id, [resultadoDe(a), rotuloDe(a), a.atual?.inicio ?? null]])), {
    subcentro: ['ok', 'Aguarda o horário', '2026-12-11T18:00'],
    cno: ['erro', 'Erro', '2026-12-11T18:00'],
    ponto: ['erro', 'Não rodou', '2026-12-11T18:00'],
    novo: ['sem_dados', 'Aguarda o horário', null],
    parcial: ['aguardando', 'Aguardando', '2026-12-14T07:20'],
    varredura: ['ok', 'Tudo certo', '2026-12-11T18:00'],
    sieg: ['sem_dados', 'Não roda hoje', '2026-12-11T18:00'],
    compras: ['sem_dados', 'Desligado', null],
    saiu: ['sem_dados', 'Fora do cadastro', null],
  });
  // O detalhe chega ao mesmo resultado pelas rodadas que ele já lê, sem repetir a última no histórico.
  const semUltimas = montarCentral(cad, volta, []).automacoes.find((a) => a.id === 'subcentro')!;
  const d = comDetalhe(semUltimas, [ultimas.subcentro], [], undefined);
  assert.deepEqual([resultadoDe(d), d.atual?.resumo, rodadasDe(d).length], ['ok', 'Tudo certo', 1]);
});

test('central: vigia without signal only in its hours (weekdays 07:30–18:00), after 15 minutes', () => {
  assert.equal(vigiaSemSinal('2026-12-10T10:00', '2026-12-10T10:14'), false);
  assert.equal(vigiaSemSinal('2026-12-10T10:00', '2026-12-10T10:16'), true);
  assert.equal(vigiaSemSinal('2026-12-10T17:55', '2026-12-10T19:00'), false, 'fora do horário');
  assert.equal(vigiaSemSinal('2026-12-11T17:55', '2026-12-12T11:00'), false, 'sábado');
  assert.equal(vigiaSemSinal(null, '2026-12-10T10:00'), true);
});

test('acervo: links to the note of each robot and to the case file; Obsidian links become plain names', () => {
  const base = 'https://github.com/samuelnogueiraledur-ctrl/acervo-ledur/blob/main/';
  const caminhos = (id: string) => notasDoRobo(id).map((n) => decodeURIComponent(n.link.slice(base.length)));
  assert.deepEqual(caminhos('cno'), ['01 Projetos/Solicitação de CNO das obras.md', '01 Projetos/Solicitação de CND das obras.md']);
  assert.deepEqual(notasDoRobo('robo_novo'), []);
  assert.equal(linkDaFicha('ERP não abriu a tempo'), `${base}03%20Recursos/Casos%20dos%20rob%C3%B4s/ERP%20n%C3%A3o%20abriu%20a%20tempo.md`);
  assert.equal(semLinksDoObsidian('ver [[SIEG]] e [[Robô de OFX|o robô]]'), 'ver SIEG e o robô');
});

// Os rostos de LED (2026-12-14): a mesma grade no painel, no monitor e nos robôs da Prisão.
test('rostosLed: every face fills the 12 x 8 grid', () => {
  for (const [nome, { quadros }] of Object.entries(ROSTOS)) {
    for (const q of quadros) {
      assert.equal(q.length, LINHAS, nome);
      for (const linha of q) assert.match(linha, new RegExp(`^[.#osf]{${COLUNAS}}$`), nome);
    }
  }
});

test('rostosLed: the running robot is blue and the one that did not run sleeps, in the color of its card', () => {
  const conc = porId('conciliacao');
  assert.equal(rostoDe(conc), 'erro');
  assert.equal(rostoDe({ ...conc, rotulo: 'Rodando' }), 'rodando');
  assert.notEqual(corDoRosto('rodando', 'ok'), corDoRosto('ok', 'ok'));
  assert.equal(rostoDe(porId('ponto')), 'dorme');
  assert.equal(corDoRosto('dorme', 'erro'), corDoRosto('erro', 'erro'));
  assert.equal(rostoDe(porId('ofx')), 'sem_dados');
});

test('rostosLed: without a reading, the dots go 1, 2, 3 and then blink "..." twice more', () => {
  const pontos = Array.from({ length: 9 }, (_, i) => (rostoNoInstante('sem_dados', i * 500 + 1)[3].match(/##/g) ?? []).length);
  assert.deepEqual(pontos, [1, 2, 3, 0, 3, 0, 3, 0, 1]);
});
