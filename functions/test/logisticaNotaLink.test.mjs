import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chaveDaNota, rotaDoLink, urlDaNota } from '../lib/logisticaNotaLinkDominio.js';

const BUCKET = 'app-motor-api.firebasestorage.app';
const ID = 'D4ZcaTeNfvKuIHa0CiXC';
const nota = (chave, nome = 'nota.pdf', id = ID) => {
  const caminho = `logistica/notas/${id}/${chave}-${nome}`;
  return { caminho, url: `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(caminho)}?alt=media&token=t-${chave}`, nome, tamanho: 1 };
};

test('rotaDoLink aceita só /n/{programação}/{chave}', () => {
  assert.deepEqual(rotaDoLink(`/n/${ID}/1796848172112`), { id: ID, chave: '1796848172112' });
  assert.deepEqual(rotaDoLink(`/n/${ID}/1796848172112/`), { id: ID, chave: '1796848172112' });
  assert.equal(rotaDoLink(`/n/${ID}`), null);
  assert.equal(rotaDoLink(`/n/${ID}/abc`), null);
  assert.equal(rotaDoLink(`/n/../1`), null);
  assert.equal(rotaDoLink(`/x/${ID}/1`), null);
  assert.equal(rotaDoLink(`/n/${ID}/1/2`), null);
});

test('chaveDaNota lê o número do envio no começo do nome do arquivo', () => {
  assert.equal(chaveDaNota(`logistica/notas/${ID}/1796848172112-4326-nota.pdf`), '1796848172112');
  assert.equal(chaveDaNota(`logistica/notas/${ID}/nota.pdf`), null);
});

test('urlDaNota acha a nota da chave em notas e no campo nota de antes', () => {
  const [a, b, velha] = [nota('100'), nota('200'), nota('50', 'antiga.pdf')];
  const dados = { nota: velha, notas: [a, b] };
  assert.equal(urlDaNota(ID, dados, '200', BUCKET), b.url);
  assert.equal(urlDaNota(ID, dados, '100', BUCKET), a.url);
  assert.equal(urlDaNota(ID, dados, '50', BUCKET), velha.url);
  assert.equal(urlDaNota(ID, dados, '999', BUCKET), null);
  assert.equal(urlDaNota(ID, {}, '100', BUCKET), null);
});

test('urlDaNota não leva a outro endereço nem a nota de outra programação', () => {
  const fora = { ...nota('100'), url: 'https://exemplo.com/nota.pdf' };
  assert.equal(urlDaNota(ID, { notas: [fora] }, '100', BUCKET), null);
  const outra = nota('100', 'nota.pdf', 'OutraProgramacao0001');
  assert.equal(urlDaNota(ID, { notas: [outra] }, '100', BUCKET), null);
  const outroBucket = { ...nota('100'), url: nota('100').url.replace(BUCKET, 'outro-bucket') };
  assert.equal(urlDaNota(ID, { notas: [outroBucket] }, '100', BUCKET), null);
});
