import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PULSO_PARADO_MS, confirmacao, conversaDoDocumento, cotacoesCitadas, estadoDoNumero, filtrarConversas, formatarNumero, mensagemDoDocumento,
  nomeDaConversa, quando, saidaDoDocumento, situacaoSaida, validarResposta, type Sessao,
} from '../src/features/compras/cotacoes/whatsapp';

// WhatsApp das Cotações (/compras/cotacoes, aba Conversas; The Manuscript, whatsapp-conversas.md): o que a tela faz com o que a
// ponte grava.
const ts = (iso: string) => ({ toMillis: () => Date.parse(iso) });
const agora = Date.parse('2026-12-16T20:00:00Z'); // 17:00 em Brasília
const sessao = (extra: Partial<Sessao> = {}): Sessao =>
  ({ estado: 'WORKING', estadoEm: agora - 3_600_000, pulso: agora - 60_000, numero: '5551999998888', nome: 'Ledur Compras', motor: 'GOWS', ...extra });

test('cotacoes-whatsapp: the number state follows WAHA while the bridge pulse is fresh', () => {
  assert.deepEqual(
    { ...estadoDoNumero(sessao(), agora), detalhe: undefined },
    { rotulo: 'Conectado', cor: 'success', conectado: true, detalhe: undefined },
  );
  assert.equal(estadoDoNumero(sessao({ estado: 'SCAN_QR_CODE' }), agora).rotulo, 'Aguardando o QR Code');
  assert.equal(estadoDoNumero(sessao({ estado: 'SEM_SESSAO' }), agora).conectado, false);
  assert.equal(estadoDoNumero(sessao({ estado: 'ALGO_NOVO' }), agora).rotulo, 'ALGO_NOVO');
  assert.equal(estadoDoNumero(null, agora).rotulo, 'Ponte nunca conectou');
});

test('cotacoes-whatsapp: a stale pulse beats the last saved state (the PC stopped)', () => {
  const parado = estadoDoNumero(sessao({ pulso: agora - PULSO_PARADO_MS - 1 }), agora);
  assert.equal(parado.rotulo, 'Sem sinal do PC');
  assert.equal(parado.conectado, false);
  // 12/12 15:07 em Brasília, como estava em produção.
  const dias = estadoDoNumero(sessao({ pulso: Date.parse('2026-12-12T18:07:55Z') }), agora);
  assert.match(dias.detalhe, /12\/12 15:07/);
  assert.equal(estadoDoNumero(sessao({ pulso: agora - PULSO_PARADO_MS + 1000 }), agora).conectado, true);
});

test('cotacoes-whatsapp: times are shown in Brasília, with the day when not today', () => {
  assert.equal(quando(Date.parse('2026-12-16T13:05:00Z'), agora), '10:05');
  assert.equal(quando(Date.parse('2026-12-16T02:30:00Z'), agora), '15/12 23:30');
  assert.equal(quando(null, agora), '');
});

test('cotacoes-whatsapp: Brazilian numbers are formatted, others keep the plus sign', () => {
  assert.equal(formatarNumero('5551999998888'), '+55 (51) 99999-8888');
  assert.equal(formatarNumero('555133334444'), '+55 (51) 3333-4444');
  assert.equal(formatarNumero('14155550100'), '+14155550100');
  assert.equal(formatarNumero(null), '');
  assert.equal(nomeDaConversa({ nome: null, numero: '5551999998888' }), '+55 (51) 99999-8888');
  assert.equal(nomeDaConversa({ nome: null, numero: null }), 'Contato sem número');
});

test('cotacoes-whatsapp: documents are read defensively', () => {
  const c = conversaDoDocumento('5551999998888@c.us', { numero: '5551999998888', nome: '', cotacao: 'COT-0418', ultimaTexto: 'oi', ultimaDe: 'nos', ultimaEm: ts('2026-12-16T12:00:00Z') });
  assert.equal(c.nome, null);
  assert.equal(c.ultimaDe, 'nos');
  assert.equal(c.ultimaEm, Date.parse('2026-12-16T12:00:00Z'));
  const m = mensagemDoDocumento('m1', {
    de: 'nos', texto: 'segue', em: ts('2026-12-16T12:00:00Z'), origem: 'api', ack: 3,
    midia: { caminho: 'whatsapp/5551999998888@c.us/m1.pdf', tipo: 'application/pdf', nome: null, tamanho: 2048 },
  });
  assert.equal(m.origem, 'api');
  assert.equal(m.midia?.tipo, 'application/pdf');
  assert.equal(mensagemDoDocumento('m2', { de: 'x', origem: 'outra' }).de, 'fornecedor');
  assert.equal(mensagemDoDocumento('m2', { de: 'x', origem: 'outra' }).origem, null);
  assert.equal(saidaDoDocumento('s1', { estado: 'erro', erro: 'caiu' }).estado, 'erro');
  assert.equal(saidaDoDocumento('s1', { estado: '???', criadaEm: null }).estado, 'pendente');
});

test('cotacoes-whatsapp: search by name, quote, text or digits; newest first', () => {
  const lista = [
    conversaDoDocumento('1@c.us', { numero: '5551911112222', nome: 'Depósito Serra', cotacao: 'COT-0418', ultimaTexto: 'Preço do cimento', ultimaEm: ts('2026-12-16T10:00:00Z') }),
    conversaDoDocumento('2@c.us', { numero: '5551933334444', nome: 'Aços Pampa', cotacao: 'COT-0417', ultimaTexto: 'Vergalhão', ultimaEm: ts('2026-12-16T11:00:00Z') }),
    conversaDoDocumento('3@lid', { numero: null, nome: null, cotacao: null, ultimaTexto: 'bom dia', ultimaEm: ts('2026-12-16T09:00:00Z') }),
  ];
  assert.deepEqual(filtrarConversas(lista, '', null).map((c) => c.id), ['2@c.us', '1@c.us', '3@lid']);
  assert.deepEqual(filtrarConversas(lista, 'deposito', null).map((c) => c.id), ['1@c.us']);
  assert.deepEqual(filtrarConversas(lista, 'vergalhao', null).map((c) => c.id), ['2@c.us']);
  assert.deepEqual(filtrarConversas(lista, '3333', null).map((c) => c.id), ['2@c.us']);
  assert.deepEqual(filtrarConversas(lista, '', 'COT-0418').map((c) => c.id), ['1@c.us']);
  assert.deepEqual(cotacoesCitadas(lista), ['COT-0418', 'COT-0417']);
});

test('cotacoes-whatsapp: replies need 1 to 4096 characters, and the queue says where they stand', () => {
  assert.equal(validarResposta('  '), 'Escreva a mensagem.');
  assert.match(validarResposta('x'.repeat(4097)) ?? '', /4096/);
  assert.equal(validarResposta('Bom dia!'), null);
  const s = saidaDoDocumento('s', { chatId: '1@c.us', texto: 'oi', estado: 'pendente' });
  assert.equal(situacaoSaida(s, true), 'Na fila');
  assert.match(situacaoSaida(s, false), /quando o número voltar/);
  assert.equal(situacaoSaida({ ...s, estado: 'erro', erro: 'sem sessão' }, true), 'Não saiu: sem sessão');
  assert.equal(confirmacao(3)?.lida, true);
  assert.equal(confirmacao(null), null);
});
