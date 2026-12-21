import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DdaInvalido, conferirDda, formatoChaveEscritorio, hashChaveEscritorio, pessoaDaChaveEscritorio,
} from '../lib/escritorioDominio.js';
import { ddaParaTela } from '../lib/escritorio.js';

// Escritório › DDA (2026-12-21): o retrato que o robô do Financeiro envia (versão 1) e quem lê. Dados sintéticos.

const boleto = (extra = {}) => ({
  id: '0123456789abcdef', fornecedor: { nome: 'Fornecedor Sintético A', documento: '12345678000199' }, sacador: null,
  valor: 1234.56, vencimento: '2026-12-28', numero: 'NF 123/1', ...extra,
});

export const dda = (extra = {}, empresa = {}) => ({
  versao: 1, geradoEm: '2026-12-22T04:16:10-03:00',
  empresas: [{
    nome: 'Empresa A', convenio: 'AB12', arquivo: 'AB12202612220000.TXT', dia: '2026-12-22', anterior: '2026-12-21',
    boletos: [boleto(), boleto({ id: 'fedcba9876543210', sacador: { nome: 'Intermediador Sintético', documento: '98765432000188' }, valor: 10 })],
    saiu: [boleto({ id: '00000000000000aa', vencimento: '2026-12-20' })],
    ...empresa,
  }],
  ...extra,
});

test('chave do Escritório: escr_ + 40 letras e números; o banco guarda o SHA-256', () => {
  assert.equal(formatoChaveEscritorio(`escr_${'a'.repeat(40)}`), true);
  assert.equal(formatoChaveEscritorio(`cmpr_${'a'.repeat(40)}`), false);
  assert.equal(formatoChaveEscritorio(`escr_${'a'.repeat(39)}`), false);
  assert.match(hashChaveEscritorio(`escr_${'a'.repeat(40)}`), /^[0-9a-f]{64}$/);
});

test('a chave vale pela pessoa ativa que vê a área Escritório (ou adm2), enquanto não é revogada', () => {
  const registro = { uid: 'u1', nome: 'Robô', revogada_em: null };
  assert.deepEqual(pessoaDaChaveEscritorio(registro, { ativo: true, nome: 'Pessoa', perfis: {}, areas: { escritorio: 'editar' } }), { uid: 'u1', nome: 'Pessoa', adm2: false });
  assert.equal(pessoaDaChaveEscritorio(registro, { ativo: true, perfis: {}, areas: { compras: 'editar' } }), null);
  assert.equal(pessoaDaChaveEscritorio(registro, { ativo: false, perfis: {}, areas: { escritorio: 'editar' } }), null);
  assert.equal(pessoaDaChaveEscritorio({ ...registro, revogada_em: '2026-12-21 10:00:00' }, { ativo: true, perfis: { adm2: true } }), null);
  assert.equal(pessoaDaChaveEscritorio(registro, { ativo: true, perfis: { adm2: true } }).adm2, true);
});

test('retrato do DDA na versão 1 é aceito, com as contagens (sem valores) para o log e o robô', () => {
  assert.deepEqual(conferirDda(dda()), { versao: 1, geradoEm: '2026-12-22T04:16:10-03:00', empresas: 1, boletos: 2, saiu: 1 });
  assert.doesNotThrow(() => conferirDda(dda({}, { anterior: null, saiu: [] })));
  assert.doesNotThrow(() => conferirDda(dda({}, { boletos: [boleto({ fornecedor: { nome: 'Pessoa física', documento: 'CPF oculto' }, numero: '' })] })));
  assert.doesNotThrow(() => conferirDda(dda({ geradoEm: '2026-12-22T07:16:10Z' })));
  assert.doesNotThrow(() => conferirDda(dda({}, { boletos: [boleto({ valor: 0 })] })), 'boleto sem valor fixo no DDA');
});

test('retrato fora do contrato é recusado com o motivo, e nada é gravado', () => {
  const ruins = [
    [null, /objeto/],
    [dda({ versao: 2 }), /versao/],
    [dda({ geradoEm: '2026-12-22T04:16:10' }), /fuso/],
    [dda({ empresas: [] }), /empresas/],
    [dda({ empresas: [dda().empresas[0], dda().empresas[0]] }), /repetida/],
    [dda({}, { convenio: 'ab' }), /convenio/],
    [dda({}, { dia: '22/12/2026' }), /dia/],
    [dda({}, { anterior: '2026-12-22' }), /anterior/],
    [dda({}, { anterior: null }), /saiu/],
    [dda({}, { boletos: [boleto({ id: 'xyz' })] }), /id/],
    [dda({}, { boletos: [boleto(), boleto()] }), /repetido/],
    [dda({}, { boletos: [boleto({ fornecedor: { nome: 'P', documento: '12345678901' } })] }), /CPF oculto/],
    [dda({}, { boletos: [boleto({ fornecedor: { nome: 'P', documento: '12.345.678/0001-99' } })] }), /CNPJ/],
    [dda({}, { boletos: [boleto({ sacador: { nome: '', documento: '12345678000199' } })] }), /nome/],
    [dda({}, { boletos: [boleto({ valor: -1 })] }), /valor/],
    [dda({}, { boletos: [boleto({ valor: 10.005 })] }), /valor/],
    [dda({}, { boletos: [boleto({ valor: '10' })] }), /valor/],
    [dda({}, { boletos: [boleto({ vencimento: '2026-02-30' })] }), /vencimento/],
    [dda({}, { boletos: [boleto({ numero: 'x'.repeat(31) })] }), /numero/],
  ];
  for (const [r, motivo] of ruins) assert.throws(() => conferirDda(r), (e) => e instanceof DdaInvalido && motivo.test(e.message), String(motivo));
});

test('código de barras ou linha digitável em qualquer campo derruba o retrato inteiro', () => {
  const barras = '7'.repeat(44);
  const linha = '74891.12345 12345.678901 23456.789012 1 99990000012345';
  assert.throws(() => conferirDda(dda({}, { boletos: [boleto({ barras })] })), /código de barras/);
  assert.throws(() => conferirDda(dda({}, { boletos: [boleto({ numero: '1', linhaDigitavel: linha })] })), /linha digitável/);
});

test('a tela: só quem edita a área Escritório recebe o DDA (quem só vê o Controle não); sem retrato, not-found', async () => {
  const pessoas = {
    edita: { ativo: true, perfis: {}, areas: { escritorio: 'editar' } },
    soVe: { ativo: true, perfis: {}, areas: { escritorio: 'ver' } },
    adm2: { ativo: true, perfis: { adm2: true } },
    compras: { ativo: true, perfis: {}, areas: { compras: 'editar' } },
  };
  let leituras = 0;
  const deps = (lido) => ({
    async funcionario(uid) { return pessoas[uid]; },
    async ler() { leituras += 1; return lido; },
  });
  const guardado = { conteudo: Buffer.from(JSON.stringify(dda())), enviadoEm: '2026-12-22 04:16:12' };
  await assert.rejects(ddaParaTela(undefined, deps(guardado)), { code: 'unauthenticated' });
  await assert.rejects(ddaParaTela('compras', deps(guardado)), { code: 'permission-denied' });
  await assert.rejects(ddaParaTela('ninguem', deps(guardado)), { code: 'permission-denied' });
  await assert.rejects(ddaParaTela('soVe', deps(guardado)), { code: 'permission-denied' });
  assert.equal(leituras, 0, 'sem editar a área, o Storage não é lido');
  const lido = await ddaParaTela('edita', deps(guardado));
  assert.equal(lido.versao, 1);
  assert.equal(lido.enviadoEm, '2026-12-22 04:16:12');
  assert.equal((await ddaParaTela('adm2', deps(guardado))).empresas[0].boletos.length, 2);
  await assert.rejects(ddaParaTela('edita', deps(null)), { code: 'not-found' });
});
