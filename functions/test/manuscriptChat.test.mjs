import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpsError } from 'firebase-functions/v2/https';
import { answerManuscriptQuestion, hojeEmBrasilia, validateChatInput } from '../lib/manuscriptChat.js';

const usage = { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 7, cache_read_input_tokens: 3 };
const source = {
  catalog: async () => '01_FIRESTORE/COLECOES/bombas.md | colecao | vigente | bombas | Estado da bomba.',
  search: async () => [{ path: '01_FIRESTORE/COLECOES/bombas.md', title: 'bombas', snippet: 'estoqueAtual' }],
  read: async (path) => { if (path !== '01_FIRESTORE/COLECOES/bombas.md') throw new HttpsError('not-found', 'MANUSCRIPT_DOCUMENT_NOT_FOUND'); return '# bombas\n\nTexto.'; },
  relations: async (id) => `${id} --define--> colecao:bombas`,
  neighbors: async () => ['01_FIRESTORE/COLECOES/bombas.md'],
};

function fakeClient(responses) {
  const calls = [];
  return { calls, create: async (params) => { calls.push(structuredClone(params)); return responses.shift(); } };
}

test('chat input accepts alternating text history and rejects anything else', () => {
  assert.deepEqual(validateChatInput([{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }], ' c '), { history: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }], question: 'c' });
  assert.deepEqual(validateChatInput(undefined, 'pergunta').history, []);
  for (const [history, question] of [[[], ''], [[{ role: 'user', text: 'a' }], 'q'], [[{ role: 'assistant', text: 'a' }, { role: 'user', text: 'b' }], 'q'], [[{ role: 'user', text: 'a' }, { role: 'assistant', content: [] }], 'q'], ['x', 'q'], [[], 'x'.repeat(8001)]]) {
    assert.throws(() => validateChatInput(history, question), (error) => error instanceof HttpsError && error.code === 'invalid-argument');
  }
});

test('chat runs read-only tools, keeps the turn append-only and reports consulted documents', async () => {
  const client = fakeClient([
    { stop_reason: 'tool_use', usage, content: [
      { type: 'tool_use', id: 't1', name: 'ler_documento', input: { caminho: '01_FIRESTORE/COLECOES/bombas.md' } },
      { type: 'tool_use', id: 't2', name: 'ler_documento', input: { caminho: 'nao-existe.md' } },
      { type: 'tool_use', id: 't3', name: 'relacoes', input: { id: 'colecao:bombas' } },
    ] },
    { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: 'Grava em [bombas](01_FIRESTORE/COLECOES/bombas.md).' }] },
  ]);
  const events = [];
  // 2026-12-01 01:30 UTC ainda é 30/11 em Brasília.
  const answer = await answerManuscriptQuestion(client, source, [{ role: 'user', text: 'oi' }, { role: 'assistant', text: 'olá' }], 'Quem grava em bombas?', (evento) => events.push(evento), new Date('2026-12-01T01:30:00Z'));
  // A tela acende no mapa só o que foi de fato lido ou seguido; leitura que falhou não gera aviso.
  assert.deepEqual(events, [
    { tipo: 'leitura', id: '01_FIRESTORE/COLECOES/bombas.md' },
    { tipo: 'relacoes', id: 'colecao:bombas', vizinhos: ['01_FIRESTORE/COLECOES/bombas.md'] },
  ]);
  assert.equal(answer.resposta, 'Grava em [bombas](01_FIRESTORE/COLECOES/bombas.md).');
  assert.deepEqual(answer.consultados, ['01_FIRESTORE/COLECOES/bombas.md']);
  assert.deepEqual(answer.uso, { entrada: 20, cacheGravado: 14, cacheLido: 6, saida: 10 });
  assert.equal(client.calls.length, 2);
  const [first, second] = client.calls;
  assert.equal(first.model, 'claude-opus-5-5');
  assert.equal(first.fallbacks, 'default');
  assert.deepEqual(first.messages, [{ role: 'user', content: 'oi' }, { role: 'assistant', content: 'olá' }, { role: 'user', content: [{ type: 'text', text: 'Quem grava em bombas?' }, { type: 'text', text: '(Hoje em Brasília: segunda-feira, 30/11/2026 (2026-11-30).)' }] }]);
  // A segunda chamada só acrescenta: a resposta do modelo e os resultados das ferramentas.
  assert.deepEqual(second.messages.slice(0, 3), first.messages);
  assert.deepEqual(second.system, first.system);
  assert.deepEqual(second.tools, first.tools);
  const results = second.messages[4].content;
  assert.equal(results[0].content, '# bombas\n\nTexto.');
  assert.equal(results[1].is_error, true);
  assert.match(results[2].content, /colecao:bombas/);
  assert.ok(first.system[0].text.includes('Estado da bomba.'));
  // Perguntas sobre a equipe: só 00_EQUIPE.md e o aviso no fim (pedido do responsável, 2026-11-10).
  assert.ok(first.system[0].text.includes('00_EQUIPE.md'));
  assert.ok(first.system[0].text.includes('Se mantenha apenas em perguntas de uso real.'));
});

test('chat stops on refusal and on the round limit', async () => {
  const refused = await answerManuscriptQuestion(fakeClient([{ stop_reason: 'refusal', usage, content: [] }]), source, [], 'x');
  assert.match(refused.resposta, /recusada/);
  const looping = Array.from({ length: 12 }, () => ({ stop_reason: 'tool_use', usage, content: [{ type: 'tool_use', id: 't', name: 'buscar_documentos', input: { consulta: 'bombas' } }] }));
  const searches = [];
  const capped = await answerManuscriptQuestion(fakeClient(looping), source, [], 'x', (evento) => searches.push(evento));
  assert.deepEqual(searches[0], { tipo: 'busca', ids: ['01_FIRESTORE/COLECOES/bombas.md'] });
  assert.match(capped.resposta, /limite de etapas/);
});

test('fleet tools need the Logística area and light up the collections they read', async () => {
  assert.equal(hojeEmBrasilia(new Date('2026-12-07T15:00:00Z')), 'segunda-feira, 07/12/2026 (2026-12-07)');
  const chamadas = [];
  const frota = {
    buscarVeiculo: async (texto) => { chamadas.push(['busca', texto]); return JSON.stringify([{ id: 'm1', nome: 'MICRO-ÔNIBUS' }]); },
    indicadores: async (id, inicio, fim) => { chamadas.push(['indicadores', id, inicio, fim]); return JSON.stringify({ kmRodado: 900 }); },
  };
  const passos = [
    { stop_reason: 'tool_use', usage, content: [{ type: 'tool_use', id: 'v', name: 'buscar_veiculo', input: { texto: 'Micro' } }] },
    { stop_reason: 'tool_use', usage, content: [{ type: 'tool_use', id: 'k', name: 'indicadores_do_veiculo', input: { veiculo_id: 'm1', inicio: '2026-12-01', fim: '2026-12-31' } }] },
    { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: '900 km.' }] },
  ];
  const events = [];
  const client = fakeClient(structuredClone(passos));
  const answer = await answerManuscriptQuestion(client, { ...source, frota }, [], 'Quantos KM o Micro fez esse mês?', (evento) => events.push(evento));
  assert.equal(answer.resposta, '900 km.');
  assert.deepEqual(chamadas, [['busca', 'Micro'], ['indicadores', 'm1', '2026-12-01', '2026-12-31']]);
  assert.deepEqual(events, [
    { tipo: 'busca', ids: ['colecao:veiculos-v2'] },
    ...['colecao:atividades', 'colecao:03-combustivel', 'colecao:manutencoes', 'colecao:erp-veiculos'].map((id) => ({ tipo: 'leitura', id })),
  ]);
  assert.equal(client.calls[2].messages.at(-1).content[0].content, JSON.stringify({ kmRodado: 900 }));
  assert.ok(client.calls[0].system[0].text.includes('Número só sai dessas ferramentas'));
  assert.ok(client.calls[0].tools.some((tool) => tool.name === 'indicadores_do_veiculo'));

  // Sem a área Logística, a ferramenta responde que não há acesso e nada é lido.
  const semArea = fakeClient(structuredClone(passos));
  const negado = [];
  await answerManuscriptQuestion(semArea, source, [], 'Quantos KM o Micro fez esse mês?', (evento) => negado.push(evento));
  const resultado = semArea.calls[1].messages.at(-1).content[0];
  assert.equal(resultado.is_error, true);
  assert.match(resultado.content, /área Logística/);
  assert.deepEqual(negado, []);
  // As ferramentas são as mesmas com ou sem área (o cache do prompt não muda).
  assert.deepEqual(semArea.calls[0].tools, client.calls[0].tools);
});
