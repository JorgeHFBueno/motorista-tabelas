import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Cifra dos dados pessoais sensíveis do ERP (RG e nascimento da pessoa; decisão do responsável em 2026-12-10). O mesmo formato da
// puxada bruta do Elevor (tools/erp-elevor/bruto360.ts): AES-256-GCM, "cifra:v1:<iv>:<texto cifrado + etiqueta>" em base64, com o valor
// em JSON dentro. A chave é o segredo ERP_CHAVE_DADOS (32 bytes em base64) do Secret Manager; só as Functions a recebem.
// The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md ("Dados sensíveis") e 01_FIRESTORE/COLECOES/erp-pessoas.md.
const PREFIXO = 'cifra:v1:';

export function lerChave(base64: string): Buffer {
  const chave = Buffer.from(base64.trim(), 'base64');
  if (chave.length !== 32) throw new Error('A chave ERP_CHAVE_DADOS precisa ter 32 bytes (base64).');
  return chave;
}

export const estaCifrado = (v: unknown): v is string => typeof v === 'string' && v.startsWith(PREFIXO);

export function cifrar(valor: unknown, chave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(JSON.stringify(valor), 'utf8'), c.final(), c.getAuthTag()]);
  return `${PREFIXO}${iv.toString('base64')}:${corpo.toString('base64')}`;
}

export function decifrar(texto: string, chave: Buffer): unknown {
  if (!estaCifrado(texto)) throw new Error('Valor não está cifrado.');
  const [iv64, corpo64] = texto.slice(PREFIXO.length).split(':');
  const corpo = Buffer.from(corpo64, 'base64');
  const d = createDecipheriv('aes-256-gcm', chave, Buffer.from(iv64, 'base64'));
  d.setAuthTag(corpo.subarray(corpo.length - 16));
  return JSON.parse(Buffer.concat([d.update(corpo.subarray(0, corpo.length - 16)), d.final()]).toString('utf8'));
}
