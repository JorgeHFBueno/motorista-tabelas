import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  EntradaInvalida, avisoDoGerente, avisoDoProblema, avisoDoRobo, avisoDoVigia, avisoSemTextos, textosDoAviso, conferirAviso, conferirProcessos, destinatariosDoRobo, idAvisoDoRobo,
  idDoProcesso, marcaDoProcesso, mesclarMensagens, processoDoAviso, processoSemTextos, avulsaPodeGravar, cadastroComOsQueSairam, conferirCadastro, conferirCasos, conferirCorrecao,
  conferirDiagnostico, conferirRevisao, conferirRodadaAvulsa, conferirVolta, destinatariosDoAviso, quemEditaDoAviso, estadoComAvulsa, estadoDosRobos, expiraEm,
  formatoChaveAutomacoes, gerenteNoEstado, hashChaveAutomacoes, idAvisoDoProblema,
  marcaDoCaso, pessoaDaChaveAutomacoes, problemasParaAvisar, semTextos, vigiaParaAvisar, voltaPodeGravar,
} from '../lib/automacoesApiDominio.js';

// Central dos robôs (2026-12-11): a API pela qual o vigia do Samuel envia cadastro, voltas, caderno e diagnósticos.
const CHAVE = `auto_${'A1b2C3d4E5'.repeat(4)}`;

test('Automacoes key: format auto_ + 40 and SHA-256 equal to the browser hash', () => {
  assert.equal(formatoChaveAutomacoes(CHAVE), true);
  assert.equal(formatoChaveAutomacoes(`lgcr_${'a'.repeat(40)}`), false);
  assert.equal(formatoChaveAutomacoes(`auto_${'a'.repeat(39)}`), false);
  assert.equal(hashChaveAutomacoes(CHAVE), createHash('sha256').update(CHAVE).digest('hex'));
});

test('Automacoes key person: not revoked, active employee who sees the Central dos robôs area (or adm2)', () => {
  const registro = { uid: 'u1', nome: 'Vigia', revogada_em: null };
  assert.deepEqual(pessoaDaChaveAutomacoes(registro, { ativo: true, nome: 'Samuel', perfis: { adm2: true } }), { uid: 'u1', nome: 'Samuel', adm2: true });
  assert.deepEqual(pessoaDaChaveAutomacoes(registro, { ativo: true, nome: 'Ana', areas: { automacoes: 'ver' } }), { uid: 'u1', nome: 'Ana', adm2: false });
  assert.equal(pessoaDaChaveAutomacoes(registro, { ativo: true, areas: { logistica: 'editar' } }), null, 'sem a área');
  assert.equal(pessoaDaChaveAutomacoes({ ...registro, revogada_em: '2026-12-11 10:00:00' }, { ativo: true, perfis: { adm2: true } }), null);
  assert.equal(pessoaDaChaveAutomacoes(registro, { ativo: false, perfis: { adm2: true } }), null);
});

const robo = (extra = {}) => ({
  id: 'conciliacao', nome: 'Conciliação no ERP', agenda: [{ tipo: 'horarios', horas: ['07:20'], dias: [5, 1, 2, 3, 4] }],
  etapas: [{ id: 'baixa', nome: 'Baixa em lote', script: 'executa.py', grava: true }], acoes: [{ id: 'entre_contas_confirmar', nome: 'Entre contas', grava: true }],
  ...extra,
});

test('cadastro: robots validated, unknown fields ignored and reported, agenda normalized, missing ones kept as inactive', () => {
  const r = conferirCadastro({ formato: 1, versao: 'abc', robos: [robo({ cor: 'azul' }), { id: 'sessao-erp', nome: 'Sessão do ERP', agenda: null, sensivel: false }], extra: 1 });
  assert.equal(r.versao, 'abc');
  assert.deepEqual(r.camposIgnorados, ['cadastro.extra', 'robos[0].cor']);
  assert.deepEqual(r.robos[0].agenda, [{ tipo: 'horarios', horas: ['07:20'], dias: [1, 2, 3, 4, 5] }]);
  assert.equal(r.robos[1].agenda, null);
  assert.equal(r.robos[0].ativo, true);
  const todos = cadastroComOsQueSairam(r.robos, [{ id: 'ponto', nome: 'Ponto', ativo: true }, { id: 'conciliacao', nome: 'Velho' }]);
  assert.deepEqual(todos.map((x) => [x.id, x.ativo]), [['conciliacao', true], ['sessao-erp', true], ['ponto', false]]);
  assert.throws(() => conferirCadastro({ formato: 2, versao: 'a', robos: [] }), EntradaInvalida);
  assert.throws(() => conferirCadastro({ formato: 1, versao: 'a', robos: [robo(), robo()] }), /repetido/);
  assert.throws(() => conferirCadastro({ formato: 1, versao: 'a', robos: [robo({ id: 'tem espaço' })] }), /id inválido/);
  assert.throws(() => conferirCadastro({ formato: 1, versao: 'a', robos: [robo({ agenda: [{ tipo: 'horarios', horas: ['7:20'], dias: [1] }] })] }), /HH:MM/);
  assert.throws(() => conferirCadastro({ formato: 1, versao: 'a', robos: [robo({ agenda: [{ tipo: 'intervalo', minutos: 5, das: '18:00', ate: '07:30', dias: [1] }] })] }), /depois/);
});

const volta = (extra = {}) => ({
  formato: 1, voltaEm: '2026-12-10T17:01:12-03:00', vigia: { versao: '1.0', maquina: 'DESKTOP-MH1GKCV' }, cadastroVersao: 'abc',
  robos: [
    { id: 'conciliacao', estado: 'falha', rodada: 'conciliacao_20261210T0720' },
    { id: 'ponto', estado: 'nao_rodou', rodada: 'ponto_20261210T1200' },
    { id: 'sessao-sieg', estado: 'fora_do_dia' },
  ],
  rodadas: [{
    id: 'conciliacao_20261210T0720', robo: 'conciliacao', inicio: '2026-12-10T07:20:00-03:00', fim: '2026-12-10T07:22:00-03:00', estado: 'falha',
    etapas: [{ id: 'baixa', estado: 'falha' }, { id: 'entre_contas', estado: 'pulada', resumo: 'A etapa anterior parou' }],
    agendador: { ultimaExecucao: '2026-12-10T07:20:01-03:00', resultado: 0, estadoTarefa: 'Ready' },
  }],
  problemas: [{ id: 'conciliacao_20261210T0720_pix', robo: 'conciliacao', rodada: 'conciliacao_20261210T0720', titulo: 'Pix sem Aceitar', acoes: ['entre_contas_confirmar'] }],
  ...extra,
});

test('volta: the eight vigia states, optional resumo/log/causa, ISO times with zone, unknown fields ignored', () => {
  const v = conferirVolta(volta({ novidade: true }));
  assert.deepEqual(v.robos.map((r) => r.estado), ['falha', 'nao_rodou', 'fora_do_dia']);
  assert.equal(v.rodadas[0].inicio.toISOString(), '2026-12-10T10:20:00.000Z');
  assert.equal(v.rodadas[0].resumo, null);
  assert.equal(v.rodadas[0].log, null);
  assert.equal(v.problemas[0].causa, null);
  assert.deepEqual(v.problemas[0].oQueFazer, []);
  assert.deepEqual(v.camposIgnorados, ['volta.novidade']);
  assert.throws(() => conferirVolta(volta({ voltaEm: '2026-12-10T17:01:12' })), /fuso/);
  assert.throws(() => conferirVolta(volta({ robos: [{ id: 'x', estado: 'quebrado' }] })), /um de/);
  assert.throws(() => conferirVolta(volta({ rodadas: [{ ...volta().rodadas[0], log: 'x'.repeat(8001) }] })), /8000/);
});

test('robot state: the round data when it came; while running, the color of before; a new round clears the old data', () => {
  const v1 = conferirVolta(volta());
  const e1 = estadoDosRobos(v1, {});
  assert.equal(e1.conciliacao.estado, 'falha');
  assert.equal(e1.conciliacao.inicio.toISOString(), '2026-12-10T10:20:00.000Z');
  assert.equal(e1['sessao-sieg'].rodada, null);
  const v2 = conferirVolta(volta({ robos: [{ id: 'conciliacao', estado: 'rodando', rodada: 'conciliacao_20261211T0720' }], rodadas: [], problemas: [] }));
  const e2 = estadoDosRobos(v2, e1);
  assert.equal(e2.conciliacao.anterior, 'falha');
  assert.equal(e2.conciliacao.inicio, null, 'outra rodada: os dados da anterior não passam');
  const e3 = estadoDosRobos(v2, e2);
  assert.equal(e3.conciliacao.anterior, 'falha', 'continua rodando');
  const v4 = conferirVolta(volta({ robos: [{ id: 'conciliacao', estado: 'falha', rodada: 'conciliacao_20261210T0720' }], rodadas: [], problemas: [] }));
  assert.equal(estadoDosRobos(v4, e1).conciliacao.inicio.toISOString(), '2026-12-10T10:20:00.000Z', 'mesma rodada: mantém');
  assert.deepEqual(e1.conciliacao.etapas.map((e) => e.estado), ['falha', 'pulada']);
  const comSaidas = conferirVolta(volta({ rodadas: [{ ...volta().rodadas[0], resumo: '21 de 22', saidas: [{ rotulo: 'Conciliados', valor: '21 de 22' }] }] }));
  assert.equal(estadoDosRobos(comSaidas, {}).conciliacao.saidas.length, 1);
  const sensivel = estadoDosRobos(comSaidas, {}, new Set(['conciliacao'])).conciliacao;
  assert.deepEqual([sensivel.resumo, sensivel.saidas], [null, []], 'robô sensível: só estado e horário');
  assert.equal(expiraEm(new Date('2026-12-10T10:20:00Z')).toISOString(), '2027-03-10T10:20:00.000Z');
});

// Fluxo novo (2026-12-14): o robô registra a própria execução (PUT /rodadas/{id}).
const R = 'conciliacao_20261215T072003';
const avulsa = (extra = {}) => ({ formato: 1, robo: 'conciliacao', prevista: 'conciliacao_20261215T0720', inicio: '2026-12-15T07:20:03-03:00', estado: 'rodando', origem: 'registro', maquina: 'PC', ...extra });
const FIM = { fim: '2026-12-15T07:22:41-03:00', estado: 'falha', codigo: 1, erro: 'TimeoutError:\n  a tela não abriu', resumo: 'Parou na baixa' };
const rodadaDe = (extra) => conferirRodadaAvulsa(R, avulsa(extra)).rodada;
const voltaDe = (voltaEm, robos, rodadas = []) => conferirVolta({ formato: 1, voltaEm, robos, rodadas });

test('single round: new fields, id from the address, one-line error, unknown fields reported', () => {
  const { rodada, camposIgnorados } = conferirRodadaAvulsa(R, avulsa({ ...FIM, duracaoS: 158 }));
  assert.deepEqual([rodada.id, rodada.origem, rodada.prevista, rodada.codigo, rodada.erro, rodada.maquina],
    [R, 'registro', 'conciliacao_20261215T0720', 1, 'TimeoutError: a tela não abriu', 'PC']);
  assert.deepEqual(camposIgnorados, ['rodada.duracaoS']);
  assert.equal(conferirRodadaAvulsa(R, avulsa({ id: R })).rodada.id, R);
  assert.throws(() => conferirRodadaAvulsa(R, avulsa({ id: 'outra' })), /diferente/);
  assert.throws(() => conferirRodadaAvulsa(R, avulsa({ formato: undefined })), /formato/);
  assert.throws(() => conferirRodadaAvulsa(R, avulsa({ origem: 'chat' })), /origem/);
  assert.throws(() => conferirRodadaAvulsa(R, avulsa({ codigo: '1' })), /número inteiro/);
  assert.throws(() => conferirRodadaAvulsa(R, []), EntradaInvalida);
  assert.equal(conferirVolta(volta()).rodadas[0].origem, 'vigia', 'a volta de hoje continua valendo');
});

test('did not run: the reason; an unknown type becomes "desconhecido" instead of refusing the whole volta', () => {
  const naoRodou = (motivo, estado = 'nao_rodou') => voltaDe('2026-12-15T07:45:00-03:00', [], [{ id: 'x', robo: 'x', inicio: '2026-12-15T07:20:00-03:00', estado, motivo }]);
  assert.deepEqual(naoRodou({ tipo: 'sem_logon', texto: 'Ninguém logado.' }).rodadas[0].motivo, { tipo: 'sem_logon', texto: 'Ninguém logado.' });
  const novo = naoRodou({ tipo: 'sem_rede', texto: 'Sem rede.' });
  assert.deepEqual([novo.rodadas[0].motivo, novo.camposIgnorados], [{ tipo: 'desconhecido', texto: 'Sem rede.' }, ['rodadas[0].motivo.tipo']]);
  const ok = naoRodou({ tipo: 'sem_logon' }, 'ok');
  assert.deepEqual([ok.rodadas[0].motivo, ok.camposIgnorados], [null, ['rodadas[0].motivo']]);
});

test('running color: the robot waiting for its time keeps the color of its last round, not yellow', () => {
  const passos = [
    ['2026-12-11T08:00:00-03:00', 'ok', 'c_11'], ['2026-12-12T12:30:00-03:00', 'fora_do_dia', null], ['2026-12-14T06:00:00-03:00', 'aguardando', null],
  ];
  let e = {};
  for (const [em, estado, rodada] of passos) e = estadoDosRobos(voltaDe(em, [{ id: 'conciliacao', estado, rodada }]), e);
  assert.equal(estadoComAvulsa(rodadaDe({}), e.conciliacao).anterior, 'ok');
  assert.equal(estadoDosRobos(voltaDe('2026-12-14T07:21:00-03:00', [{ id: 'conciliacao', estado: 'rodando', rodada: 'c_14' }]), e).conciliacao.anterior, 'ok');
  const parcial = estadoDosRobos(voltaDe('2026-12-11T08:00:00-03:00', [{ id: 'conciliacao', estado: 'aguardando', rodada: 'c_11' }]), {});
  assert.equal(estadoComAvulsa(rodadaDe({}), parcial.conciliacao).anterior, 'aguardando', 'rodou em partes: o amarelo é de verdade');
});

test('single round and volta do not run over each other', () => {
  const rodando = { conciliacao: estadoComAvulsa(rodadaDe({}), { estado: 'aguardando', rodada: null, anterior: 'ok' }, new Date('2026-12-15T10:15:00Z')) };
  assert.deepEqual([rodando.conciliacao.estado, rodando.conciliacao.rodada], ['rodando', R]);
  const semRodada = [{ id: 'conciliacao', estado: 'aguardando' }];
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T07:20:00-03:00', semRodada), rodando).conciliacao.estado, 'rodando', 'a volta leu antes de a rodada começar');
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T07:20:00-03:00', []), rodando).conciliacao.estado, 'rodando', 'nem quando o robô não veio na volta');
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T07:25:00-03:00', semRodada), rodando).conciliacao.estado, 'aguardando', 'a volta mais nova vale');
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T07:25:00-03:00', []), rodando).conciliacao, undefined);

  const fim = { conciliacao: estadoComAvulsa(rodadaDe({ ...FIM, estado: 'sem_dados', codigo: 0, erro: undefined }), rodando.conciliacao) };
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T07:22:30-03:00', [{ id: 'conciliacao', estado: 'rodando', rodada: R }]), fim).conciliacao.estado, 'sem_dados', 'terminada não volta a rodar');
  const { id, ...corpo } = { id: R, ...avulsa({ ...FIM, estado: 'ok', resumo: '22 de 22' }) };
  delete corpo.formato;
  const conferida = estadoDosRobos(voltaDe('2026-12-15T07:22:30-03:00', [{ id: 'conciliacao', estado: 'ok', rodada: R }], [{ id, ...corpo }]), fim).conciliacao;
  assert.deepEqual([conferida.estado, conferida.resumo], ['ok', '22 de 22'], 'a mesma rodada, conferida pelo vigia, vale');
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T07:30:00-03:00', [{ id: 'conciliacao', estado: 'ok', rodada: R }]), { conciliacao: conferida }).conciliacao.resumo, '22 de 22');
});

test('late messages: an older round only goes to the history; a late "rodando" or a round already checked by the vigia is kept', () => {
  const dez = { estado: 'ok', rodada: 'conciliacao_20261215T101200', inicio: new Date('2026-12-15T13:12:00Z'), fim: new Date('2026-12-15T13:15:00Z') };
  assert.equal(estadoComAvulsa(rodadaDe(FIM), dez), null);
  assert.equal(estadoComAvulsa(rodadaDe(FIM), { estado: 'aguardando', rodada: null }, new Date('2026-12-16T10:00:00Z')), null, 'a de ontem, depois da volta de hoje');
  const terminada = { origem: 'registro', via: 'avulsa', estado: 'falha', fim: new Date() };
  assert.equal(avulsaPodeGravar(undefined, rodadaDe({})), true);
  assert.equal(avulsaPodeGravar(terminada, rodadaDe({})), false);
  assert.equal(avulsaPodeGravar(terminada, rodadaDe(FIM)), true, 'repetir o fim só atualiza');
  assert.equal(avulsaPodeGravar({ ...terminada, via: 'volta' }, rodadaDe(FIM)), false);
  assert.equal(avulsaPodeGravar({ origem: 'registro', via: 'volta', estado: 'rodando', fim: null }, rodadaDe(FIM)), true);
  assert.equal(voltaPodeGravar(terminada, rodadaDe({})), false);
  assert.equal(voltaPodeGravar({ ...terminada, origem: 'vigia' }, { ...rodadaDe({}), origem: 'vigia' }), true, 'sem registro, a refeita usa o id do horário e volta a rodar');
});

test('sensitive robot: no text anywhere, not even in the steps, the error or the reason', () => {
  const r = semTextos(rodadaDe({ ...FIM, log: 'NOME', saidas: [{ rotulo: 'a', valor: 'NOME' }], etapas: [{ id: 'e', estado: 'ok', resumo: 'NOME' }] }));
  assert.doesNotMatch(JSON.stringify([r, estadoComAvulsa(r)]), /NOME|Timeout|Parou/);
  const v = voltaDe('2026-12-15T12:05:00-03:00', [{ id: 'ponto', estado: 'nao_rodou', rodada: 'p' }],
    [{ id: 'p', robo: 'ponto', inicio: '2026-12-15T12:00:00-03:00', estado: 'nao_rodou', motivo: { tipo: 'sem_logon', texto: 'NOME' }, etapas: [{ id: 'e', estado: 'ok', resumo: 'NOME' }] }]);
  const e = estadoDosRobos(v, {}, new Set(['ponto'])).ponto;
  assert.doesNotMatch(JSON.stringify(e), /NOME/);
  assert.equal(e.motivo.tipo, 'sem_logon');
});

test('review: confirms or says what was wrong; the note is required only when it does not match', () => {
  assert.deepEqual(conferirRevisao({ formato: 1, confere: true }).revisao, { confere: true, nota: null });
  const r = conferirRevisao({ formato: 1, confere: false, nota: 'Faltou o extrato.', por: 'chat' });
  assert.deepEqual([r.revisao.nota, r.camposIgnorados], ['Faltou o extrato.', ['revisao.por']]);
  assert.throws(() => conferirRevisao({ formato: 1, confere: false }), /nota: obrigatório/);
  assert.throws(() => conferirRevisao({ formato: 1 }), /confere/);
  assert.throws(() => conferirRevisao({ formato: 1, confere: true, nota: 'x'.repeat(501) }), /500/);
});

test('fix: commit linked to the repository of its owner; unknown repository stays without a link', () => {
  const c = (extra = {}) => conferirCorrecao({ formato: 1, robos: ['conlicitacao'], repositorio: 'central-robos', commit: 'BEE6A58', descricao: 'Mostra o erro real.', em: '2026-12-14T14:05:00-03:00', ...extra }).correcao;
  assert.equal(c().link, 'https://github.com/samuelnogueiraledur-ctrl/central-robos/commit/bee6a58');
  assert.match(c({ repositorio: 'AutConC' }).link, /JorgeHFBueno\/AutConC/);
  assert.deepEqual([c({ repositorio: 'outro' }).link, c({ repositorio: 'constructor' }).link, c().problema], [null, null, null]);
  for (const ruim of [{ robos: [] }, { commit: 'abc' }, { commit: '../../x' }, { descricao: '' }, { em: '2026-12-14T14:05:00' }, { repositorio: 'a/b' }]) assert.throws(() => c(ruim), EntradaInvalida, JSON.stringify(ruim));
});

test('manager offline: one bell per outage, after 30 minutes, only in the vigia hours', () => {
  const g = (voltaEm, gerente, antes) => gerenteNoEstado(conferirVolta({ formato: 1, voltaEm, robos: [], gerente }), antes);
  const fora = { vivo: false, desde: '2026-12-15T09:40:00-03:00' };
  assert.deepEqual(g('2026-12-15T10:00:00-03:00', undefined), { gerente: null, avisar: false }, 'o vigia de hoje não manda');
  assert.equal(g('2026-12-15T10:05:00-03:00', fora).avisar, false, '25 minutos');
  const avisou = g('2026-12-15T10:10:00-03:00', fora);
  assert.deepEqual([avisou.avisar, avisou.gerente.avisadoEm.toISOString()], [true, '2026-12-15T13:10:00.000Z']);
  const depois = g('2026-12-15T10:15:00-03:00', fora, avisou.gerente);
  assert.deepEqual([depois.avisar, depois.gerente.avisadoEm.toISOString()], [false, '2026-12-15T13:10:00.000Z'], 'a mesma queda não repete');
  assert.deepEqual(g('2026-12-15T10:20:00-03:00', { vivo: true, desde: '2026-12-15T10:18:00-03:00' }, depois.gerente).gerente, { vivo: true, desde: null, avisadoEm: null });
  assert.equal(g('2026-12-15T12:00:00-03:00', { vivo: false, desde: '2026-12-15T11:00:00-03:00' }, avisou.gerente).avisar, true, 'outra queda');
  assert.equal(g('2026-12-15T19:45:00-03:00', fora).avisar, false, 'à noite não avisa');
  assert.equal(g('2026-12-16T07:30:00-03:00', fora).avisar, true, 'e avisa na primeira volta da manhã');
  assert.equal(g('2026-12-19T12:30:00-03:00', fora).avisar, false, 'sábado');
  assert.throws(() => g('2026-12-15T10:00:00-03:00', { vivo: false }), /gerente.desde/);
  assert.throws(() => g('2026-12-15T10:00:00-03:00', { vivo: 'sim' }), /gerente.vivo/);
  const { id, aviso } = avisoDoGerente(new Date('2026-12-15T12:40:00Z'));
  assert.match(aviso.mensagem, /desde 15\/12 09:40/);
  assert.match(id, /^aut_gerente_\d+$/);
});

test('vigia without signal: more than 15 minutes, only in its hours, once per outage', () => {
  const t = (iso) => ({ toDate: () => new Date(iso) });
  const avisa = (agora, voltaEm, avisada) => vigiaParaAvisar({ voltaEm: voltaEm && t(voltaEm), vigiaAvisadaVolta: avisada && t(avisada) }, new Date(agora))?.toISOString() ?? null;
  const ultima = '2026-12-15T13:00:00.000Z'; // terça, 10:00
  assert.equal(avisa('2026-12-15T10:15:00-03:00', ultima), null, '15 minutos ainda não');
  assert.equal(avisa('2026-12-15T10:30:00-03:00', ultima), ultima);
  assert.equal(avisa('2026-12-15T10:45:00-03:00', ultima, ultima), null, 'a mesma queda não repete');
  assert.equal(avisa('2026-12-16T09:00:00-03:00', ultima, ultima), null, 'nem no dia seguinte');
  assert.equal(avisa('2026-12-15T15:00:00-03:00', '2026-12-15T14:30:00-03:00', ultima), '2026-12-15T17:30:00.000Z', 'voltou e caiu: outra queda');
  const noite = '2026-12-15T19:45:00-03:00';
  assert.equal(avisa('2026-12-15T20:30:00-03:00', noite), null, 'à noite as voltas são raras');
  assert.equal(avisa('2026-12-16T07:30:00-03:00', noite), null, 'a primeira volta é às 07:30');
  assert.equal(avisa('2026-12-16T07:45:00-03:00', noite), '2026-12-15T22:45:00.000Z', 'não voltou de manhã');
  assert.equal(avisa('2026-12-15T18:15:00-03:00', '2026-12-15T17:55:00-03:00'), null, 'fora do horário');
  assert.equal(avisa('2026-12-19T10:00:00-03:00', ultima), null, 'sábado');
  assert.equal(avisa('2026-12-15T10:30:00-03:00', undefined), null, 'antes da primeira volta');
  assert.equal(vigiaParaAvisar(undefined, new Date('2026-12-15T13:30:00Z')), null);
  const { id, aviso } = avisoDoVigia(new Date(ultima));
  assert.match(aviso.mensagem, /foi em 15\/12 10:00\./);
  assert.equal(id, `aut_vigia_${Date.parse(ultima)}`);
});

test('casos: autonomy sugerir/sozinho/nunca, content mark changes with the content', () => {
  const c = conferirCasos({ formato: 1, casos: [{ id: 'pix-entre-contas-sem-aceitar', nome: 'Pix sem Aceitar', robos: ['conciliacao'], autonomia: 'sugerir', ocorrencias: 2 }] });
  assert.equal(c.casos[0].autonomia, 'sugerir');
  const m1 = marcaDoCaso(c.casos[0]);
  assert.notEqual(m1, marcaDoCaso({ ...c.casos[0], ocorrencias: 3 }));
  assert.throws(() => conferirCasos({ formato: 1, casos: [{ id: 'x', nome: 'X', autonomia: 'sugere' }] }), /autonomia/);
});

test('diagnosis (phase 1.5): text or explanation, nothing empty', () => {
  assert.equal(conferirDiagnostico({ formato: 1, texto: 'O Pix ficou sem par.' }).diagnostico.texto, 'O Pix ficou sem par.');
  assert.deepEqual(conferirDiagnostico({ formato: 1, oQueFazer: ['Conciliar à mão'] }).diagnostico.oQueFazer, ['Conciliar à mão']);
  assert.throws(() => conferirDiagnostico({ formato: 1 }), /ao menos/);
});

test('bell: open problems 30 minutes old not yet notified, to who edits the area (who only sees gets none, 2026-12-15)', () => {
  const agora = new Date('2026-12-10T21:00:00Z');
  const p = (min, extra = {}) => ({ id: `p${min}`, data: { status: 'aberto', avisadoEm: null, abertoEm: new Date(agora.getTime() - min * 60000), robo: 'ponto', titulo: 'Não rodou', ...extra } });
  assert.deepEqual(problemasParaAvisar([p(31), p(10), p(45, { avisadoEm: new Date() }), p(60, { status: 'fechado' })], agora).map((x) => x.id), ['p31']);
  assert.deepEqual(destinatariosDoAviso([
    { id: 'a', data: { ativo: true, perfis: { adm2: true } } }, { id: 'b', data: { ativo: true, areas: { automacoes: 'ver' } } },
    { id: 'c', data: { ativo: false, perfis: { adm2: true } } }, { id: 'a', data: { ativo: true, perfis: { adm2: true } } },
  ]), ['a', 'b']);
  assert.deepEqual(quemEditaDoAviso([
    { id: 'a', data: { ativo: true, perfis: { adm2: true } } }, { id: 'b', data: { ativo: true, areas: { automacoes: 'ver' } } },
    { id: 'e', data: { ativo: true, areas: { automacoes: 'editar' } } }, { id: 'c', data: { ativo: false, areas: { automacoes: 'editar' } } },
  ]), ['a', 'e'], 'quem só vê (b) não recebe problemas nem o "sem sinal"');
  const aviso = avisoDoProblema('p31', p(31).data, 'Ponto');
  assert.equal(aviso.rota, '/automacoes/ponto');
  assert.equal(aviso.area, 'automacoes');
  assert.match(idAvisoDoProblema('p31', 'a'), /^aut_[0-9a-f]{28}$/);
});

test('robot notice (PUT /avisos/{id}, 2026-12-15): Samuel\'s body, id from the path, https link, up to 20 messages', () => {
  const id = 'portal_compras_525794_37355';
  const corpo = (extra = {}) => ({
    formato: 1, id, robo: 'portal_compras', tipo: 'licitacao_chat', em: '2026-12-15T11:50:04-03:00',
    titulo: 'Chat novo na licitação 118/2026 Humaitá-RS', texto: '15/12/2026 10:13:17 - Agente de Contratação - Segue a conferência',
    link: 'https://operacao.portaldecompraspublicas.com.br/4/SessaoPublica/?ttCD_CHAVE=525794',
    processo: { numero: '118/2026', municipio: 'Humaitá', uf: 'RS', chavePortal: '525794' },
    mensagens: [
      { id: 37355, em: '2026-12-15T10:13:17-03:00', autor: 'Agente de Contratação', texto: 'Segue a conferência…' },
      { id: 37345, em: '2026-12-14T12:20:06-03:00', autor: 'Agente de Contratação', texto: 'Bom dia!' },
    ],
    ...extra,
  });
  const { aviso, camposIgnorados } = conferirAviso(id, corpo({ extra: 1 }));
  assert.equal(aviso.robo, 'portal_compras');
  assert.equal(aviso.em.toISOString(), '2026-12-15T14:50:04.000Z');
  assert.deepEqual(aviso.processo, { numero: '118/2026', municipio: 'Humaitá', uf: 'RS', chavePortal: '525794' });
  assert.deepEqual(aviso.mensagens.map((m) => m.id), ['37355', '37345']);
  assert.deepEqual(camposIgnorados, ['aviso.extra']);
  assert.equal(conferirAviso(id, corpo({ id: undefined, processo: { chavePortal: 525794 } })).aviso.processo.chavePortal, '525794');
  assert.throws(() => conferirAviso(id, corpo({ id: 'outro' })), /diferente/);
  assert.throws(() => conferirAviso(id, corpo({ link: 'http://exemplo.com' })), /https/);
  assert.throws(() => conferirAviso(id, corpo({ link: 'javascript:alert(1)' })), /https/);
  assert.throws(() => conferirAviso(id, corpo({ titulo: '' })), /titulo/);
  assert.throws(() => conferirAviso(id, corpo({ texto: 'x'.repeat(1001) })), /1000/);
  assert.throws(() => conferirAviso(id, corpo({ mensagens: Array.from({ length: 21 }, (_, i) => ({ id: i })) })), /20/);
  assert.throws(() => conferirAviso(id, corpo({ formato: 2 })), /formato/);

  const sino = avisoDoRobo(aviso);
  assert.equal(sino.rota, '/automacoes/portal_compras', 'o sino só abre caminhos da WEB; o link do portal fica na página do robô');
  assert.equal(sino.tipo, 'automacoes_aviso');
  assert.equal(sino.titulo, 'Humaitá-RS · 118/2026 (+1)', 'título curto: o processo primeiro e quantas mensagens a mais');
  assert.equal(sino.mensagem, 'Agente de Contratação: Segue a conferência…', 'a mensagem mais nova, sem data e hora, com o autor');
  assert.match(idAvisoDoRobo(id, 'u1'), /^ava_[0-9a-f]{28}$/);
  assert.equal(idAvisoDoRobo(id, 'u1'), idAvisoDoRobo(id, 'u1'));
  assert.notEqual(idAvisoDoRobo(id, 'u1'), idAvisoDoRobo(id, 'u2'));

  const sensivel = avisoSemTextos(aviso);
  assert.equal(sensivel.texto, null);
  assert.equal(sensivel.titulo, aviso.titulo);
  assert.ok(sensivel.mensagens.every((m) => m.texto === null && m.autor === null));
});

test('notice texts for the bell and push (2026-12-16): short title from the process, newest message without date, "Sistema" hidden', () => {
  const base = { id: 'x', robo: 'portal_compras', tipo: 'licitacao_chat', em: new Date(), titulo: 'Chat novo na licitação 006/2026 Boqueirão do Leão-RS',
    texto: '16/12/2026 09:53:18 - Sistema - O lote 0001 foi encerrado.', link: null,
    processo: { numero: '006/2026', municipio: 'Boqueirão do Leão', uf: 'RS', chavePortal: '528056' } };
  const m = (id, hora, autor, texto) => ({ id, em: new Date(`2026-12-16T${hora}-03:00`), autor, texto });
  assert.deepEqual(textosDoAviso({ ...base, mensagens: [m('3797643', '09:53:18', 'Sistema', 'O lote 0001 teve como arrematante X.')] }),
    { titulo: 'Boqueirão do Leão-RS · 006/2026', mensagem: 'O lote 0001 teve como arrematante X.' });
  assert.equal(textosDoAviso({ ...base, mensagens: [m('3797644', '10:10:15', 'Agente de Contratação', 'Em análise jurídica.')] }).mensagem,
    'Agente de Contratação: Em análise jurídica.');
  const varias = textosDoAviso({ ...base, mensagens: [m('3797639', '09:03:11', 'Sistema', 'velha'), m('3797641', '09:03:16', 'Sistema', 'nova'), m('3797640', '09:03:16', 'Sistema', 'meio')] });
  assert.deepEqual(varias, { titulo: 'Boqueirão do Leão-RS · 006/2026 (+2)', mensagem: 'nova' }, 'a mais nova pela hora e, na mesma hora, pelo id');
  assert.deepEqual(textosDoAviso({ ...base, processo: null, mensagens: [] }), { titulo: base.titulo, mensagem: base.texto }, 'sem processo, vale o texto do robô');
  assert.deepEqual(textosDoAviso(avisoSemTextos({ ...base, mensagens: [m('1', '09:00:00', 'Sistema', 'segredo')] })),
    { titulo: 'Boqueirão do Leão-RS · 006/2026', mensagem: '' }, 'robô sensível: nada do texto');
});

test('trecho (2026-12-15): robots without a fixed time send one round per run of the same state, with the count in the volta item', () => {
  const T = { desde: '2026-12-15T08:10:00-03:00', ultima: '2026-12-15T09:45:00-03:00', execucoes: 20 };
  const rodadaNotas = { id: 'notas_logistica_20261215T081000', robo: 'notas_logistica', inicio: '2026-12-15T08:10:00-03:00', fim: '2026-12-15T08:10:20-03:00', estado: 'ok' };
  const v = conferirVolta({ formato: 1, voltaEm: '2026-12-15T09:47:00-03:00', robos: [{ id: 'notas_logistica', estado: 'ok', rodada: rodadaNotas.id, trecho: { ...T, cor: 1 } }], rodadas: [rodadaNotas] });
  assert.deepEqual(v.robos[0].trecho, { desde: new Date('2026-12-15T11:10:00Z'), ultima: new Date('2026-12-15T12:45:00Z'), execucoes: 20 });
  assert.deepEqual(v.camposIgnorados, ['robos[0].trecho.cor']);
  assert.equal(v.rodadas[0].trecho, null, 'a rodada que abre o trecho vem sem ele');
  const e = estadoDosRobos(v, {});
  assert.equal(e.notas_logistica.trecho.execucoes, 20);
  assert.equal(e.notas_logistica.rodada, rodadaNotas.id);
  // Volta seguinte, o trecho continua: sem rodada nova, o estado guarda o que tinha e o trecho novo.
  const v2 = conferirVolta({ formato: 1, voltaEm: '2026-12-15T09:52:00-03:00', robos: [{ id: 'notas_logistica', estado: 'ok', rodada: rodadaNotas.id, trecho: { ...T, ultima: '2026-12-15T09:50:00-03:00', execucoes: 21 } }] });
  const e2 = estadoDosRobos(v2, e);
  assert.deepEqual([e2.notas_logistica.trecho.execucoes, e2.notas_logistica.inicio], [21, e.notas_logistica.inicio]);
  // A volta que abre o trecho seguinte manda a rodada do que fechou, com o trecho final.
  const fechada = conferirVolta({ formato: 1, voltaEm: '2026-12-15T09:57:00-03:00', robos: [], rodadas: [{ ...rodadaNotas, trecho: { ...T, execucoes: 22 } }] });
  assert.equal(fechada.rodadas[0].trecho.execucoes, 22);
  // Robô com horário: sem trecho, como hoje.
  assert.equal(estadoDosRobos(voltaDe('2026-12-15T09:00:00-03:00', [{ id: 'conciliacao', estado: 'ok', rodada: null }]), {}).conciliacao.trecho, null);
  const ruim = (t, extra = {}) => () => conferirVolta({ formato: 1, voltaEm: '2026-12-15T09:47:00-03:00', robos: [{ id: 'notas_logistica', estado: 'ok', rodada: rodadaNotas.id, trecho: t, ...extra }] });
  assert.throws(ruim({ ...T, desde: T.ultima, ultima: T.desde }), /desde depois/);
  assert.throws(ruim({ ...T, execucoes: 0 }), /execucoes/);
  assert.throws(ruim({ ...T, execucoes: 2.5 }), /execucoes/);
  assert.throws(ruim({ ...T, desde: '2026-12-15T08:10:00' }), /fuso/);
  assert.throws(ruim(T, { rodada: null }), /precisa da rodada/);
});

test('followed processes (PUT /processos/{robo}, 2026-12-15): whole list, situations, kept messages, mark without the read time', () => {
  const proc = (extra = {}) => ({
    chave: '528056', numero: '006/2026', municipio: 'Boqueirão do Leão', uf: 'RS', abertura: '2026-12-16',
    link: 'https://operacao.portaldecompraspublicas.com.br/4/SessaoPublica/?ttCD_CHAVE=528056', situacao: 'lido', lidoEm: '2026-12-15T14:30:02-03:00',
    mensagens: [{ id: 3797635, em: '2026-12-15T13:56:56-03:00', autor: 'Sistema', texto: 'Errata' }], ...extra,
  });
  const ler = (processos, extra = {}) => conferirProcessos({ formato: 1, em: '2026-12-15T14:30:05-03:00', processos, ...extra });
  const { processos, camposIgnorados } = ler([proc({ x: 1 }), proc({ chave: 525794, situacao: 'vazio', mensagens: [{ id: 1 }] }), proc({ chave: 'braga', situacao: 'erro', mensagens: undefined })]);
  assert.deepEqual(processos.map((p) => [p.chave, p.situacao, p.mensagens?.length ?? null]), [['528056', 'lido', 1], ['525794', 'vazio', 0], ['braga', 'erro', null]]);
  assert.equal(processos[0].mensagens[0].id, '3797635');
  assert.deepEqual(camposIgnorados, ['processos.processos[0].x']);
  assert.equal(idDoProcesso('portal_compras', '528056'), 'portal_compras_528056');
  assert.throws(() => ler([proc(), proc()]), /repetida/);
  assert.throws(() => ler([proc({ situacao: 'novo' })]), /situacao/);
  assert.throws(() => ler([proc({ abertura: '16/12/2026' })]), /AAAA-MM-DD/);
  assert.throws(() => ler([proc({ link: 'http://x.com' })]), /https/);
  assert.throws(() => ler(Array.from({ length: 31 }, (_, i) => proc({ chave: `p${i}` }))), /30/);
  assert.throws(() => ler([proc()], { em: undefined }), /em/);
  const [a] = ler([proc()]).processos;
  const [b] = ler([proc({ lidoEm: '2026-12-15T14:40:02-03:00' })]).processos;
  const [c] = ler([proc({ mensagens: [{ id: 3797640, em: '2026-12-15T14:35:00-03:00', texto: 'nova' }] })]).processos;
  assert.equal(marcaDoProcesso(a), marcaDoProcesso(b), 'só a hora da leitura mudou: não regrava');
  assert.notEqual(marcaDoProcesso(a), marcaDoProcesso(c));
  assert.ok(processoSemTextos(a).mensagens.every((m) => m.texto === null && m.autor === null));
});

test('robot notice also updates its process card; recipients chosen per robot, among who sees the Central', () => {
  const { aviso } = conferirAviso('portal_compras_528056_3797640', {
    formato: 1, robo: 'portal_compras', tipo: 'licitacao_chat', em: '2026-12-15T14:40:00-03:00', titulo: 'Chat novo',
    link: 'https://operacao.portaldecompraspublicas.com.br/4/SessaoPublica/?ttCD_CHAVE=528056', processo: { numero: '006/2026', chavePortal: 528056 },
    mensagens: [{ id: 3797640, em: '2026-12-15T14:35:00-03:00', autor: 'Agente', texto: 'nova' }],
  });
  assert.deepEqual(processoDoAviso(aviso), { chave: '528056', numero: '006/2026', municipio: null, uf: null, link: aviso.link });
  assert.equal(processoDoAviso({ ...aviso, processo: null }), null);
  const guardadas = [{ id: '3797635', em: new Date('2026-12-15T16:56:56Z'), autor: 'Sistema', texto: 'Errata' }, { id: '3797640', em: null, texto: 'velha' }];
  const m = mesclarMensagens(guardadas, aviso.mensagens);
  assert.deepEqual(m.map((x) => [x.id, x.texto]), [['3797640', 'nova'], ['3797635', 'Errata']], 'a do aviso vale; mais nova primeiro');
  assert.equal(mesclarMensagens(undefined, Array.from({ length: 25 }, (_, i) => ({ id: String(i), em: null, autor: null, texto: null }))).length, 20);
  assert.equal(mesclarMensagens(undefined, [{ id: '9', em: null }, { id: '10', em: null }])[0].id, '10', 'sem hora, pelo id');

  assert.deepEqual(destinatariosDoRobo(['diego'], ['adm', 'diego', 'samuel'], ['adm', 'samuel']), ['diego']);
  assert.deepEqual(destinatariosDoRobo(['saiu'], ['adm', 'samuel'], ['adm', 'samuel']), ['adm', 'samuel'], 'escolhido que não vê mais: vai para quem edita');
  assert.deepEqual(destinatariosDoRobo(undefined, ['adm', 'diego'], ['adm']), ['adm'], 'sem escolha: quem edita, não quem só vê');
  assert.deepEqual(destinatariosDoRobo(['diego', 'diego', 3], ['diego'], []), ['diego']);
});
