import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  EntradaInvalida, cidadeDoLocal, diasNT, lerApoio, lerSemanaPrevisao, montarPrevisao, formatoChaveCronoObra, hashChaveCronoObra, lerFiltrosCronograma, lerNaoTrabalhados, montarCronograma, pessoaDaChaveCronoObra,
} from '../lib/cronoObraApiDominio.js';
import { responderMcp } from '../lib/fridayMcp.js';

const CHAVE = `encr_${'A1b2C3d4E5'.repeat(4)}`;

test('CronoObra key: format encr_ + 40 and SHA-256 equal to the browser hash', () => {
  assert.equal(formatoChaveCronoObra(CHAVE), true);
  assert.equal(formatoChaveCronoObra(`fri_${'a'.repeat(40)}`), false);
  assert.equal(formatoChaveCronoObra(`sis_${'a'.repeat(40)}`), false);
  assert.equal(formatoChaveCronoObra(`encr_${'a'.repeat(39)}`), false);
  assert.equal(formatoChaveCronoObra(undefined), false);
  assert.equal(hashChaveCronoObra(CHAVE), createHash('sha256').update(CHAVE).digest('hex'));
});

test('CronoObra key person: not revoked, active employee who sees the Engenharia area (or adm2)', () => {
  const registro = { uid: 'u1', nome: 'Robô', revogada_em: null };
  const engenharia = { ativo: true, nome: 'Samuel', areas: { engenharia: 'ver' } };
  assert.deepEqual(pessoaDaChaveCronoObra(registro, engenharia), { uid: 'u1', nome: 'Samuel', adm2: false });
  assert.deepEqual(pessoaDaChaveCronoObra(registro, { ativo: true, nome: 'Jorge', perfis: { adm2: true } }), { uid: 'u1', nome: 'Jorge', adm2: true });
  assert.equal(pessoaDaChaveCronoObra(registro, { ativo: true, nome: 'Outro', areas: { friday: 'editar' } }), null, 'sem a área Engenharia');
  assert.equal(pessoaDaChaveCronoObra({ ...registro, revogada_em: '2026-11-19 10:00:00' }, engenharia), null);
  assert.equal(pessoaDaChaveCronoObra(registro, { ...engenharia, ativo: false }), null);
  assert.equal(pessoaDaChaveCronoObra(registro, undefined), null);
  assert.equal(pessoaDaChaveCronoObra(undefined, engenharia), null);
});

test('filters: dates in both formats, de after ate refused, status list', () => {
  assert.deepEqual(lerFiltrosCronograma({ de: '01/11/2026', ate: '2026-11-30', status: ['Em andamento', 'Parada'] }),
    { de: '2026-11-01', ate: '2026-11-30', contrato: null, mestre: null, status: ['Em andamento', 'Parada'] });
  assert.deepEqual(lerFiltrosCronograma({ status: 'A,B' }).status, ['A', 'B']);
  assert.deepEqual(lerFiltrosCronograma(undefined), { de: null, ate: null, contrato: null, mestre: null, status: [] });
  assert.throws(() => lerFiltrosCronograma({ de: '31/02/2026' }), EntradaInvalida);
  assert.throws(() => lerFiltrosCronograma({ de: 'ontem' }), EntradaInvalida);
  assert.throws(() => lerFiltrosCronograma({ de: '2026-12-01', ate: '2026-11-01' }), EntradaInvalida);
});

test('NT copy: entries out of format ignored; only days inside the period count', () => {
  assert.deepEqual(lerNaoTrabalhados([{ inicio: '2026-11-03', dias: 2 }, { inicio: '2026-02-30', dias: 1 }, { inicio: '2026-11-10', dias: 0 }, null]),
    [{ inicio: '2026-11-03', dias: 2 }]);
  assert.equal(lerNaoTrabalhados([]), undefined);
  assert.equal(lerNaoTrabalhados('x'), undefined);
  assert.equal(diasNT({ inicio: '2026-11-01', tempoPlanejado: 5, naoTrabalhados: [{ inicio: '2026-11-04', dias: 4 }] }).size, 2);
});

const doc = (id, data) => ({ id, data });
const alocacao = (extra) => ({ contratoId: 'c1', mestreId: 'dine', inicio: '2026-11-02', tempoPlanejado: 10, criadoPorFuncionarioId: 'u1', ...extra });
function fontes() {
  return {
    obras: [
      doc('c1', {
        friday: { ok: true }, nomeObra: 'Ponte Arroio', siglaObra: 'PA', numeroContrato: '45/2025', empresa: 'Prefeitura', tipoObra: 'Pública', situacao: 'Em andamento',
        lotes: {
          l2: { nome: 'LOTE 2', status: 'Próxima a iniciar', ordem: 2, prioridade: 1 },
          l1: { nome: 'LOTE 1', status: 'Em andamento', ordem: 1 },
          l3: { nome: 'LOTE 3', status: 'Em andamento', ordem: 3, situacao: 'arquivado' },
        },
      }),
      doc('c2', { friday: { ok: true }, nomeObra: 'Escola Nova', numeroContrato: '10/2026', situacao: 'Não iniciada' }),
      doc('c3', { friday: { ok: false }, nomeObra: 'Fora do Friday', lotes: { l9: { nome: 'LOTE 9' } } }),
    ],
    mestres: [doc('dine', { nome: 'DINE', cor: '376f55' }), doc('antonio', { nome: 'ANTÔNIO', cor: '6a5136' }), doc('dup', { nome: 'DUP', cor: '376F55' }), doc('ruim', { nome: '', cor: '111111' })],
    alocacoes: [
      doc('a1', alocacao({ obraId: 'l1', naoTrabalhados: [{ inicio: '2026-11-05', dias: 2 }] })),
      doc('a2', alocacao({ obraId: 'l2', mestreId: 'antonio', inicio: '2026-12-01', tempoPlanejado: 3 })),
      doc('a3', alocacao({ contratoId: 'c2', mestreId: 'antonio', inicio: '2026-11-20', tempoPlanejado: 1 })),
      doc('fora-lote-arquivado', alocacao({ obraId: 'l3' })),
      doc('fora-lote-inexistente', alocacao({ obraId: 'nao-existe' })),
      doc('fora-contrato-sem-friday', alocacao({ contratoId: 'c3', obraId: 'l9' })),
      doc('fora-mestre-cor-repetida', alocacao({ obraId: 'l1', mestreId: 'dup' })),
      doc('fora-mestre-inexistente', alocacao({ obraId: 'l1', mestreId: 'ninguem' })),
      doc('fora-sem-autor', alocacao({ obraId: 'l1', criadoPorFuncionarioId: '' })),
      doc('fora-tempo-invalido', alocacao({ obraId: 'l1', tempoPlanejado: 0 })),
    ],
  };
}
const semFiltro = { de: null, ate: null, contrato: null, mestre: null, status: [] };

test('cronograma: only allocations the screen shows, with end, NT and worked days', () => {
  const r = montarCronograma(fontes(), semFiltro);
  assert.deepEqual(r.alocacoes.map((a) => a.alocacaoId), ['a1', 'a3', 'a2']);
  const a1 = r.alocacoes[0];
  assert.deepEqual(
    { contratoId: a1.contratoId, obra: a1.obra, sigla: a1.sigla, numeroContrato: a1.numeroContrato, loteId: a1.loteId, lote: a1.lote, statusLote: a1.statusLote, mestre: a1.mestre, inicio: a1.inicio, fim: a1.fim, dias: a1.dias, diasNT: a1.diasNT, diasTrabalhados: a1.diasTrabalhados },
    { contratoId: 'c1', obra: 'Ponte Arroio', sigla: 'PA', numeroContrato: '45/2025', loteId: 'l1', lote: 'LOTE 1', statusLote: 'Em andamento', mestre: 'DINE', inicio: '2026-11-02', fim: '2026-11-11', dias: 10, diasNT: 2, diasTrabalhados: 8 },
  );
  // Sem obraId: linha do contrato (sem LOTE), com o status do contrato.
  assert.deepEqual([r.alocacoes[1].loteId, r.alocacoes[1].lote, r.alocacoes[1].statusLote, r.alocacoes[1].fim], [null, null, 'Não iniciada', '2026-11-20']);
  assert.deepEqual(r.obras.map((o) => o.contratoId), ['c2', 'c1']);
  assert.deepEqual(r.obras[1].lotes.map((l) => [l.loteId, l.prioridade]), [['l1', null], ['l2', 1]]);
  assert.deepEqual(r.mestres.map((m) => m.id), ['dine', 'antonio']);
});

test('cronograma: apoio ("ajuda por fora") is marked with its origin and counts no worked days', () => {
  assert.deepEqual(lerApoio({ alocacaoId: 'a1', contratoId: 'c1', obraId: 'l1' }), { alocacaoId: 'a1', contratoId: 'c1', obraId: 'l1' });
  for (const ruim of [null, {}, { alocacaoId: 'a1' }, { alocacaoId: 'a1', contratoId: '' }, { alocacaoId: 'a1', contratoId: 'c1', obraId: 3 }]) assert.equal(lerApoio(ruim), undefined);
  const f = fontes();
  f.alocacoes.push(doc('ap1', alocacao({ contratoId: 'c2', mestreId: 'dine', inicio: '2026-11-06', tempoPlanejado: 2, apoio: { alocacaoId: 'a1', contratoId: 'c1', obraId: 'l1' } })));
  const r = montarCronograma(f, semFiltro);
  const ap = r.alocacoes.find((a) => a.alocacaoId === 'ap1');
  assert.deepEqual(ap.apoio, { alocacaoId: 'a1', contratoId: 'c1', obra: 'Ponte Arroio', loteId: 'l1', lote: 'LOTE 1' });
  assert.deepEqual([ap.contratoId, ap.dias, ap.diasNT, ap.diasTrabalhados, ap.naoTrabalhados], ['c2', 2, 0, 0, []]);
  assert.equal(r.alocacoes.find((a) => a.alocacaoId === 'a1').apoio, null);
});

test('cronograma filters: period touching the interval, contract, master without accents, LOTE status', () => {
  const ids = (f) => montarCronograma(fontes(), { ...semFiltro, ...f }).alocacoes.map((a) => a.alocacaoId);
  assert.deepEqual(ids({ de: '2026-11-11', ate: '2026-11-11' }), ['a1']);
  assert.deepEqual(ids({ de: '2026-11-12', ate: '2026-11-30' }), ['a3']);
  assert.deepEqual(ids({ ate: '2026-11-01' }), []);
  assert.deepEqual(ids({ contrato: '45/2025' }), ['a1', 'a2']);
  assert.deepEqual(ids({ contrato: 'escola' }), ['a3']);
  assert.deepEqual(ids({ mestre: 'antonio' }), ['a3', 'a2']);
  assert.deepEqual(ids({ mestre: 'dine' }), ['a1']);
  assert.deepEqual(ids({ status: ['próxima a iniciar', 'Não iniciada'] }), ['a3', 'a2']);
  assert.deepEqual(montarCronograma(fontes(), { ...semFiltro, contrato: 'c2' }).obras.map((o) => o.contratoId), ['c2']);
});

test('MCP with another server: its own tools, name and instructions', async () => {
  const ferramentas = [{ name: 'quem_sou_eu', title: 'Quem', description: 'x', inputSchema: { type: 'object', properties: {} }, escrita: false, annotations: { readOnlyHint: true, openWorldHint: false } }];
  const ctx = { escrita: false, ferramentas, servidor: { name: 'ledur-cronoobra', title: 'CronoObra Ledur' }, instrucoes: 'oi', executar: async (nome) => ({ nome }), mensagemDeErro: () => 'erro' };
  const init = await responderMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, ctx);
  assert.equal(init.result.serverInfo.name, 'ledur-cronoobra');
  assert.equal(init.result.instructions, 'oi');
  const lista = await responderMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, ctx);
  assert.deepEqual(lista.result.tools.map((t) => t.name), ['quem_sou_eu']);
  const chamada = await responderMcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'quem_sou_eu' } }, ctx);
  assert.match(chamada.result.content[0].text, /quem_sou_eu/);
  const desconhecida = await responderMcp({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'buscar_itens' } }, ctx);
  assert.equal(desconhecida.error.code, -32602);
});

test('previsao: city from the contract Local, only contracts with a LOTE "Em andamento", sem_local for an empty or CORRIGIR Local', () => {
  assert.deepEqual(cidadeDoLocal('Doutor Maurício Cardoso - RS'), { local: 'Doutor Maurício Cardoso - RS', nome: 'Doutor Maurício Cardoso', uf: 'RS', slug: 'doutor-mauricio-cardoso' });
  assert.equal(cidadeDoLocal('Porto Mauá').slug, 'porto-maua');
  assert.equal(cidadeDoLocal('CORRIGIR'), null);
  assert.equal(cidadeDoLocal('  '), null);
  const contrato = (id, local, lotes, extra = {}) => ({ id, data: { friday: { ok: true }, nomeObra: `OBRA ${id}`, numeroContrato: id, local, lotes, ...extra } });
  const r = montarPrevisao({ obras: [
    contrato('a', 'Ibirubá - RS', { l1: { nome: 'LOTE 1', status: 'Em andamento', ordem: 0 }, l2: { nome: 'LOTE 2', status: 'Parada', ordem: 1 } }),
    contrato('b', 'ibirubá - rs', { l1: { nome: 'LOTE 1', status: 'EM ANDAMENTO' } }),
    contrato('c', 'Ibarama - RS', { l1: { nome: 'LOTE 1', status: 'Finalizado' } }),
    contrato('d', 'Seberi - RS', { l1: { nome: 'LOTE 1', status: 'Em andamento', situacao: 'arquivado' } }),
    contrato('e', 'CORRIGIR', { l1: { nome: 'LOTE 1', status: 'Em andamento' } }),
    contrato('f', 'Arroio do Tigre - RS', { l1: { nome: 'LOTE 1', status: 'Em andamento' } }, { friday: { ok: false } }),
  ] });
  assert.deepEqual(r.cidades.map((c) => [c.slug, c.contratos.map((x) => x.contratoId)]), [['ibiruba', ['a', 'b']]]);
  assert.deepEqual(r.cidades[0].contratos[0].lotes, [{ loteId: 'l1', nome: 'LOTE 1', status: 'Em andamento', mestres: [] }]);
  assert.equal(r.semana, null);
  assert.deepEqual(r.sem_local.map((x) => [x.contratoId, x.local]), [['e', 'CORRIGIR']]);
});

test('previsao with the week: also the LOTEs with a master allocated in it, whatever the status', () => {
  const contrato = (id, local, lotes) => ({ id, data: { friday: { ok: true }, nomeObra: `OBRA ${id}`, numeroContrato: id, local, lotes } });
  const obras = [
    contrato('a', 'Ibirubá - RS', { a1: { nome: 'LOTE 1', status: 'Em andamento' } }),
    contrato('b', 'Ibirapuitã - RS', { b1: { nome: 'LOTE 1', status: 'Próxima a Iniciar' }, b2: { nome: 'LOTE 2', status: 'Não iniciada' } }),
    contrato('c', 'Seberi - RS', { c1: { nome: 'LOTE 1', status: 'Próxima a Iniciar' } }),
    contrato('d', 'CORRIGIR', { d1: { nome: 'LOTE 1', status: 'Não iniciada' } }),
    contrato('e', 'Alegria - RS', { e1: { nome: 'LOTE 1', status: 'Não iniciada' } }),
  ];
  const mestres = [{ id: 'm1', data: { nome: 'VANDERLEI', cor: '2f6b5e' } }, { id: 'm2', data: { nome: 'DINE', cor: '6b4a2f' } }];
  const periodo = (id, contratoId, obraId, mestreId, inicio, tempoPlanejado) => ({ id, data: { contratoId, ...(obraId ? { obraId } : {}), mestreId, inicio, tempoPlanejado, criadoPorFuncionarioId: 'u' } });
  const alocacoes = [
    periodo('1', 'b', 'b1', 'm1', '2026-12-14', 9),
    periodo('2', 'c', 'c1', 'm1', '2026-12-01', 13), // ends on 13/12, the day before the week
    periodo('3', 'd', 'd1', 'm2', '2026-12-20', 2), // starts on the last day of the week
    periodo('4', 'e', null, 'm2', '2026-12-15', 1), // on the contract, with no LOTE
  ];
  const semana = lerSemanaPrevisao({ de: '2026-12-14', ate: '20/12/2026' });
  assert.deepEqual(semana, { de: '2026-12-14', ate: '2026-12-20' });
  const r = montarPrevisao({ obras, mestres, alocacoes }, semana);
  assert.deepEqual(r.cidades.map((c) => c.slug), ['alegria', 'ibirapuita', 'ibiruba']);
  assert.deepEqual(r.cidades[0].contratos[0].lotes, []);
  assert.deepEqual(r.cidades[0].contratos[0].mestres, ['DINE']);
  assert.deepEqual(r.cidades[1].contratos[0].lotes, [{ loteId: 'b1', nome: 'LOTE 1', status: 'Próxima a Iniciar', mestres: ['VANDERLEI'] }]);
  assert.deepEqual(r.sem_local.map((x) => x.contratoId), ['d']);
  assert.deepEqual(montarPrevisao({ obras, mestres, alocacoes }).cidades.map((c) => c.slug), ['ibiruba']);
  assert.equal(lerSemanaPrevisao({}), null);
  assert.throws(() => lerSemanaPrevisao({ de: '2026-12-14' }), EntradaInvalida);
});
