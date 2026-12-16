import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RetratoInvalido, UID_PONTE_WHATSAPP, conferirRetrato, formatoChaveCompras, hashChaveCompras, marcasPonteWhatsapp, pessoaDaChaveCompras,
} from '../lib/comprasDominio.js';
import { retratoParaTela } from '../lib/compras.js';

// Compras da Gestão (2026-12-03): o retrato que o robô do Financeiro envia (formato 2) e quem lê. Dados sintéticos.

export const retrato = (extra = {}) => ({
  versao: 2, geradoEm: '2026-12-03', dadosAte: '2026-12-02',
  meses: [202601, 202602, 202603], mesesPreco: [202512, 202601, 202602, 202603], mesParcial: 202603, ultimoMesFechado: 202602,
  empresas: ['Márcia', 'Ledur', 'Artebase'], tiposGasto: ['Material', 'Máquinas e veículos'],
  regimes: ['Normal', 'Simples', 'MEI', 'CPF'], categorias: ['Aço', 'Cimento'],
  fornecedores: [
    { nome: 'Fornecedor Sintético A', documento: '12345678000199', uf: 'RS', regime: 0, fonteRegime: 'CRT da nota' },
    { nome: 'Pessoa física', documento: 'CPF oculto', uf: 'RS', regime: 3, fonteRegime: '' },
  ],
  produtos: [{ nome: 'Vergalhão 10 mm', unidade: 'KG', categoria: 0 }, { nome: 'Cimento CP-II', unidade: 'SC', categoria: 1 }],
  itens: [[202601, 0, 0, 0, 0, 0, 1000.5, 200, 3], [202602, 1, 1, 1, 0, 1, 300, 10, 1]],
  precos: [[0, 0, 0, 202512, 100, 480], [0, 0, 0, 202601, 200, 1000.5]],
  notas: ['Valores sintéticos.'],
  ...extra,
});

test('chave de Compras: cmpr_ + 40 letras e números; o banco guarda o SHA-256', () => {
  assert.equal(formatoChaveCompras(`cmpr_${'a'.repeat(40)}`), true);
  assert.equal(formatoChaveCompras(`lgcr_${'a'.repeat(40)}`), false);
  assert.equal(formatoChaveCompras(`cmpr_${'a'.repeat(39)}`), false);
  assert.match(hashChaveCompras(`cmpr_${'a'.repeat(40)}`), /^[0-9a-f]{64}$/);
});

test('a chave vale pela pessoa ativa que vê a área Compras (ou adm2), enquanto não é revogada', () => {
  const registro = { uid: 'u1', nome: 'Robô', revogada_em: null };
  assert.deepEqual(pessoaDaChaveCompras(registro, { ativo: true, nome: 'Samuel', perfis: {}, areas: { compras: 'editar' } }), { uid: 'u1', nome: 'Samuel', adm2: false });
  assert.equal(pessoaDaChaveCompras(registro, { ativo: true, perfis: {}, areas: { faturamento: 'editar' } }), null);
  assert.equal(pessoaDaChaveCompras(registro, { ativo: false, perfis: {}, areas: { compras: 'editar' } }), null);
  assert.equal(pessoaDaChaveCompras({ ...registro, revogada_em: '2026-12-03 10:00:00' }, { ativo: true, perfis: { adm2: true } }), null);
  assert.equal(pessoaDaChaveCompras(registro, { ativo: true, perfis: { adm2: true } }).adm2, true);
});

test('ponte do WhatsApp: um uid só dela, com a marca e o hash da chave que as Rules conferem', () => {
  const hash = hashChaveCompras(`cmpr_${'b'.repeat(40)}`);
  assert.equal(UID_PONTE_WHATSAPP, 'whatsapp-ponte');
  assert.deepEqual(marcasPonteWhatsapp(hash), { whatsappPonte: true, chave: hash });
});

test('retrato no formato 2 é aceito, com as contagens (sem valores) para o log e o robô', () => {
  assert.deepEqual(conferirRetrato(retrato()), {
    versao: 2, geradoEm: '2026-12-03', dadosAte: '2026-12-02', meses: 3, empresas: 3, categorias: 2, fornecedores: 2, produtos: 2, itens: 2, precos: 2,
  });
  assert.doesNotThrow(() => conferirRetrato(retrato({ mesParcial: null, fornecedores: [{ nome: 'X', documento: 'AB12CD34000199', uf: null, regime: 1, fonteRegime: null }, { nome: 'Y', documento: 'CPF oculto', regime: 3 }] })));
});

test('retrato fora do contrato é recusado com o motivo, e nada é gravado', () => {
  const ruins = [
    [null, /objeto/],
    [retrato({ versao: 1 }), /versao/],
    [retrato({ geradoEm: '03/12/2026' }), /geradoEm/],
    [retrato({ meses: [202602, 202601] }), /crescente/],
    [retrato({ meses: [202613] }), /AAAAMM/],
    [retrato({ mesParcial: 202612 }), /mesParcial/],
    [retrato({ ultimoMesFechado: 202501 }), /ultimoMesFechado/],
    [retrato({ tiposGasto: ['Serviço'] }), /Material/],
    [retrato({ empresas: [] }), /empresas/],
    [retrato({ fornecedores: [{ nome: 'P', documento: '12345678901', uf: 'RS', regime: 3, fonteRegime: '' }] }), /CPF oculto/],
    [retrato({ fornecedores: [{ nome: 'P', documento: '12.345.678/0001-99', uf: 'RS', regime: 0, fonteRegime: '' }] }), /CNPJ/],
    [retrato({ fornecedores: [{ nome: 'P', documento: 'CPF oculto', uf: 'RS', regime: 9, fonteRegime: '' }] }), /regime/],
    [retrato({ produtos: [{ nome: 'X', unidade: 'UN', categoria: 5 }] }), /categoria/],
    [retrato({ itens: [] }), /itens/],
    [retrato({ itens: [[202604, 0, 0, 0, 0, 0, 1, 1, 1]] }), /itens\[0\]/],
    [retrato({ itens: [[202601, 0, 0, 7, 0, 0, 1, 1, 1]] }), /itens\[0\]/],
    [retrato({ itens: [[202601, 0, 0, 0, 0, 0, '1', 1, 1]] }), /itens\[0\]/],
    [retrato({ itens: [[202601, 0, 0, 0, 0, 0, 1, 1]] }), /itens\[0\]/],
    [retrato({ precos: [[0, 0, 0, 202512, 0, 10]] }), /precos\[0\]/],
    [retrato({ precos: [[0, 0, 0, 202401, 1, 10]] }), /precos\[0\]/],
  ];
  for (const [r, motivo] of ruins) assert.throws(() => conferirRetrato(r), (e) => e instanceof RetratoInvalido && motivo.test(e.message), String(motivo));
});

test('a tela: só quem edita a área Compras recebe o retrato (2026-12-16: ver é só Meus pedidos); sem retrato, not-found', async () => {
  const pessoas = {
    ver: { ativo: true, perfis: {}, areas: { compras: 'editar' } },
    soVer: { ativo: true, perfis: {}, areas: { compras: 'ver' } },
    adm2: { ativo: true, perfis: { adm2: true } },
    faturamento: { ativo: true, perfis: {}, areas: { faturamento: 'editar' } },
  };
  let leituras = 0;
  const deps = (conteudo) => ({
    async funcionario(uid) { return pessoas[uid]; },
    async ler() { leituras += 1; return conteudo; },
  });
  const guardado = Buffer.from(JSON.stringify(retrato()));
  await assert.rejects(retratoParaTela(undefined, deps(guardado)), { code: 'unauthenticated' });
  await assert.rejects(retratoParaTela('faturamento', deps(guardado)), { code: 'permission-denied' });
  await assert.rejects(retratoParaTela('ninguem', deps(guardado)), { code: 'permission-denied' });
  await assert.rejects(retratoParaTela('soVer', deps(guardado)), { code: 'permission-denied' });
  assert.equal(leituras, 0, 'sem a área, o Storage não é lido');
  assert.equal((await retratoParaTela('ver', deps(guardado))).versao, 2);
  assert.equal((await retratoParaTela('adm2', deps(guardado))).fornecedores[0].documento, '12345678000199');
  await assert.rejects(retratoParaTela('ver', deps(null)), { code: 'not-found' });
});
