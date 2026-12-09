import assert from 'node:assert/strict';
import test from 'node:test';
import {
  conversaDoEvento, cotacaoNoTexto, estadoValido, idDaMensagem, idDoc, mensagemDoEvento, motorDe, nomeDoArquivo, nomeDoContato,
  numeroDoChat, numeroDoMe, resumo, tempoDigitando,
} from './dominio.mjs';

// Eventos no formato do WAHA (https://waha.devlike.pro/docs/how-to/events/), com números fictícios.
const recebida = {
  id: 'false_5551999990000@c.us_3EB0AAA', timestamp: 1765280000, from: '5551999990000@c.us', fromMe: false, to: '5551999991111@c.us',
  body: 'Bom dia, sobre a COT-0418: saco a R$ 35,40', hasMedia: false, ack: 1, _data: { notifyName: '  Depósito Sintético ' },
};

test('conversa do evento: quem mandou ou para quem mandamos; grupos, canais e status ficam de fora', () => {
  assert.equal(conversaDoEvento(recebida), '5551999990000@c.us');
  assert.equal(conversaDoEvento({ ...recebida, fromMe: true, from: '5551999991111@c.us', to: '123456789012345@lid' }), '123456789012345@lid');
  assert.equal(conversaDoEvento({ ...recebida, from: '120363000000000000@g.us' }), null);
  assert.equal(conversaDoEvento({ ...recebida, from: 'status@broadcast' }), null);
  assert.equal(conversaDoEvento({ ...recebida, from: '1234@newsletter' }), null);
  assert.equal(conversaDoEvento({}), null);
});

test('mensagem: fornecedor ou nós (pelo celular ou pela API), texto, hora e confirmação só das nossas', () => {
  assert.deepEqual(mensagemDoEvento(recebida), {
    id: recebida.id, de: 'fornecedor', texto: recebida.body, emMs: 1765280000000, origem: null, ack: null,
  });
  const nossa = mensagemDoEvento({ ...recebida, fromMe: true, source: 'api', ack: 2 });
  assert.equal(nossa.de, 'nos');
  assert.equal(nossa.origem, 'api');
  assert.equal(nossa.ack, 2);
  assert.equal(mensagemDoEvento({ ...recebida, fromMe: true, source: 'app', ack: 9 }).origem, 'celular');
  assert.equal(mensagemDoEvento({ ...recebida, fromMe: true, ack: 9 }).ack, null);
  assert.equal(mensagemDoEvento({ ...recebida, body: 'x'.repeat(20000) }).texto.length, 10000);
  assert.equal(idDaMensagem({ _serialized: 'true_x' }), 'true_x');
  assert.equal(idDaMensagem(undefined), '');
});

test('ids de documento e arquivo: só caracteres que as Rules aceitam', () => {
  assert.equal(idDoc('false_5551999990000@c.us_3EB0AAA'), 'false_5551999990000@c.us_3EB0AAA');
  assert.equal(idDoc('a/b c#d'), 'a_b_c_d');
  assert.equal(idDoc('x'.repeat(300)).length, 150);
  assert.equal(nomeDoArquivo('m1', 'image/jpeg', null), 'm1.jpg');
  assert.equal(nomeDoArquivo('m1', 'audio/ogg; codecs=opus', null), 'm1.ogg');
  assert.equal(nomeDoArquivo('m1', 'application/octet-stream', 'Orçamento.PDF'), 'm1.pdf');
  assert.equal(nomeDoArquivo('m1', 'application/zip', 'pacote'), 'm1.bin');
  assert.match(nomeDoArquivo(idDoc('x'.repeat(300)), 'image/jpeg'), /^[A-Za-z0-9_@.-]{1,170}$/);
});

test('cotação citada, número, nome e resumo da conversa', () => {
  assert.equal(cotacaoNoTexto(recebida.body), 'COT-0418');
  assert.equal(cotacaoNoTexto('cot 418'), 'COT-0418');
  assert.equal(cotacaoNoTexto('COT0419 por favor'), 'COT-0419');
  assert.equal(cotacaoNoTexto('cotação de cimento'), null);
  assert.equal(numeroDoChat('5551999990000@c.us'), '5551999990000');
  assert.equal(numeroDoChat('123456789012345@lid'), null);
  assert.equal(nomeDoContato(recebida), 'Depósito Sintético');
  assert.equal(nomeDoContato({ _data: { Info: { PushName: 'Ferragem' } } }), 'Ferragem');
  assert.equal(nomeDoContato({}), null);
  assert.equal(resumo('  Saco\n a   35 ', false), 'Saco a 35');
  assert.equal(resumo('', true), '[arquivo]');
});

test('estado, número e motor da sessão; tempo digitando', () => {
  assert.equal(estadoValido('WORKING'), 'WORKING');
  assert.equal(estadoValido('working'), 'DESCONHECIDO');
  assert.equal(numeroDoMe({ id: '5551999991111@c.us' }), '5551999991111');
  assert.equal(numeroDoMe({ id: '5551999991111:12@s.whatsapp.net' }), '5551999991111');
  assert.equal(numeroDoMe(null), null);
  assert.equal(motorDe('GOWS'), 'GOWS');
  assert.equal(motorDe({ engine: 'WEBJS' }), 'WEBJS');
  assert.equal(motorDe('x y'), null);
  assert.equal(tempoDigitando(''), 1500);
  assert.equal(tempoDigitando('x'.repeat(50)), 3500);
  assert.equal(tempoDigitando('x'.repeat(1000)), 8000);
});
