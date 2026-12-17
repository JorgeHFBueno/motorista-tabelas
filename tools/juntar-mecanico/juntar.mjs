/* Junta a credencial de mecânico com a área Mecânica, uma vez (decisão do responsável de 2026-12-17; The Manuscript,
 * 01_FIRESTORE/COLECOES/funcionarios.md, "Mecânico pela área"). Depois dela, a adminApi mantém as duas iguais
 * (functions/credenciais.ts, comMecanicoDaArea).
 *
 * Para cada funcionário (ativo ou não):
 *   - tem a credencial `mecanico` e não tem a área Mecânica → ganha a área Mecânica = 'ver' (continua mecânico);
 *   - tem a área Mecânica (ver ou editar) e não tem a credencial → ganha `perfis.mecanico = true` (vira mecânico).
 * Nada mais muda. Cada gravação usa a hora de atualização lida como pré-condição (se o documento mudou no meio, falha).
 *
 * Rodar (da pasta do repositório WEB):
 *   node tools/juntar-mecanico/juntar.mjs              → simulação: lista o que mudaria. Não grava nada.
 *   node tools/juntar-mecanico/juntar.mjs --aplicar    → grava na produção.
 * Lê e grava com a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';

const PROJETO = 'app-motor-api';
const APLICAR = process.argv.includes('--aplicar');

const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
const req = createRequire(import.meta.url);
const auth = req(`${CLI_ROOT}/auth`);
const api = req(`${CLI_ROOT}/apiv2`);
const conta = auth.getGlobalDefaultAccount();
if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
api.setRefreshToken(conta.tokens.refresh_token);
const firestore = new api.Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1', auth: true });
const BASE = `/projects/${PROJETO}/databases/(default)/documents`;

const funcionarios = [];
let pageToken;
do {
  const r = await firestore.get(`${BASE}/funcionarios`, { queryParams: { pageSize: 300, ...(pageToken ? { pageToken } : {}) } });
  funcionarios.push(...(r.body.documents ?? []));
  pageToken = r.body.nextPageToken;
} while (pageToken);

const mudancas = [];
for (const d of funcionarios) {
  const f = d.fields ?? {};
  const nome = f.nome?.stringValue ?? '(sem nome)';
  const credencial = f.perfis?.mapValue?.fields?.mecanico?.booleanValue === true;
  const area = f.areas?.mapValue?.fields?.mecanica?.stringValue;
  const temArea = area === 'ver' || area === 'editar';
  if (credencial && !temArea) mudancas.push({ d, nome, texto: 'ganha a área Mecânica = ver', campo: 'areas.mecanica', valor: { stringValue: 'ver' } });
  else if (temArea && !credencial) mudancas.push({ d, nome, texto: `vira mecânico (tem a área Mecânica = ${area})`, campo: 'perfis.mecanico', valor: { booleanValue: true } });
}

console.log(`${funcionarios.length} funcionários lidos; ${mudancas.length} mudança(s):`);
for (const m of mudancas) console.log(`  - ${m.nome}: ${m.texto}`);
if (!APLICAR) { console.log('Simulação: nada gravado (use --aplicar).'); process.exit(0); }

for (const m of mudancas) {
  const [mapa, chave] = m.campo.split('.');
  await firestore.request({
    method: 'PATCH',
    path: `/${m.d.name}`,
    queryParams: { 'updateMask.fieldPaths': m.campo, 'currentDocument.updateTime': m.d.updateTime },
    body: { fields: { [mapa]: { mapValue: { fields: { [chave]: m.valor } } } } },
  });
  console.log(`  gravado: ${m.nome}`);
}
console.log('Pronto.');
