import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createErpNotaXmlService } from '../lib/erpNotaXml.js';

const CHAVE = '4'.repeat(44);
const pessoas = {
  adm: { ativo: true, perfis: { adm2: true } }, inativo: { ativo: false, perfis: { adm2: true } },
  comercial: { ativo: true, perfis: {}, areas: { erp: 'ver', 'erp-comercial': 'editar', 'erp-financeiro': 'editar' } },
};
const montar = (nota) => {
  const historico = [];
  return { historico, service: createErpNotaXmlService({
    async getEmployee(uid) { return pessoas[uid]; }, async lerNota(c) { return c === CHAVE ? nota : null; },
    async gravarHistorico(r) { historico.push(r); }, decifrar: () => '<nfeProc/>',
  }) };
};

test('erpNotaXml: only an active adm2, and the opening is recorded without the content', async () => {
  const { historico, service } = montar({ xmlCifrado: 'cifra:v1:a:b' });
  await assert.rejects(service(undefined, { chave: CHAVE }), (e) => e.code === 'unauthenticated');
  for (const uid of ['comercial', 'inativo', 'ninguem']) await assert.rejects(service(uid, { chave: CHAVE }), (e) => e.code === 'permission-denied');
  assert.equal(historico.length, 0);
  assert.deepEqual(await service('adm', { chave: CHAVE }), { xml: '<nfeProc/>' });
  assert.deepEqual(historico, [{ uid: 'adm', colecao: 'erp-notas-destinadas', codigo: CHAVE, acao: 'visualizacao', campo: 'xml' }]);
});

test('erpNotaXml: bad key, unknown note and note without XML', async () => {
  const { historico, service } = montar({});
  await assert.rejects(service('adm', { chave: '../x' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(service('adm', { chave: '5'.repeat(44) }), (e) => e.code === 'not-found');
  await assert.rejects(service('adm', { chave: CHAVE }), (e) => e.code === 'failed-precondition');
  assert.equal(historico.length, 0);
});
