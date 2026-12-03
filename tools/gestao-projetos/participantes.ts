/* Grava o campo participantes nos projetos de gestao-projetos que ainda não o têm ou que o têm diferente: os UIDs dos
 * responsáveis de todas as etapas (participantesDe, o mesmo cálculo da tela). Pedido do responsável de 2026-12-03:
 * quem é responsável numa etapa lê o projeto, mesmo sem a área gestao.
 * Contrato: The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/gestao-projetos/participantes.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/participantes-gestao.mjs
 * Rodar:
 *   node <scratchpad>/participantes-gestao.mjs                          → simulação: lê a produção e mostra o que mudaria. Não grava nada.
 *   node <scratchpad>/participantes-gestao.mjs --emulador 127.0.0.1:8080 → grava no emulador.
 *   node <scratchpad>/participantes-gestao.mjs --aplicar                → grava na produção só o campo participantes, com a pré-condição
 *                                                                          "o documento não mudou desde a leitura" (uma edição no meio
 *                                                                          faz a gravação falhar inteira; basta rodar de novo), e relê.
 * Usa a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { participantesDe, projetoDoDocumento } from '../../src/features/gestao-projetos/projetosDominio';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');

const DB = 'projects/app-motor-api/databases/(default)';
const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
const req = createRequire(import.meta.url);
const auth = req(`${CLI_ROOT}/auth`);
const api = req(`${CLI_ROOT}/apiv2`);
if (!EMULADOR) {
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  api.setRefreshToken(conta.tokens.refresh_token);
}

async function json(url: string, corpo?: unknown) {
  const token = EMULADOR ? 'owner' : (await api.getAccessToken()) as string;
  const r = await fetch(url, {
    method: corpo ? 'POST' : 'GET', body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return r.json();
}

type Valor = Record<string, unknown>;
/** Valor da REST do Firestore → valor simples (só o que a leitura do projeto usa). */
const dv = (v: Valor): unknown => {
  if ('nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return ((v.arrayValue as { values?: Valor[] }).values ?? []).map(dv);
  if ('mapValue' in v) return campos((v.mapValue as { fields?: Record<string, Valor> }).fields ?? {});
  return null;
};
const campos = (f: Record<string, Valor>) => Object.fromEntries(Object.entries(f).map(([k, x]) => [k, dv(x)]));

const base = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : `https://firestore.googleapis.com/v1/${DB}`;
type DocRest = { name: string; fields?: Record<string, Valor>; updateTime: string };
const lidos = ((await json(`${base}/documents/gestao-projetos?pageSize=300`)) as { documents?: DocRest[] }).documents ?? [];

const mudancas = lidos.flatMap((d) => {
  const id = d.name.split('/').pop() as string;
  const dados = campos(d.fields ?? {});
  const projeto = projetoDoDocumento(id, dados);
  const novo = participantesDe(projeto.etapas);
  const atual = Array.isArray(dados.participantes) ? (dados.participantes as unknown[]) : null;
  if (atual && atual.join() === novo.join()) return [];
  return [{ id, name: d.name, updateTime: d.updateTime, projeto, atual, novo }];
});

console.log(`${lidos.length} projetos lidos (${EMULADOR ? `emulador ${EMULADOR}` : 'produção'}); ${mudancas.length} a gravar.`);
for (const m of mudancas) console.log(`  ${m.id} (${m.projeto.id}. ${m.projeto.nome}): ${m.atual ? `${m.atual.length} → ` : 'sem a lista → '}${m.novo.length} participantes`);
const todos = new Set(mudancas.flatMap((m) => m.novo));
console.log(`Pessoas com acesso por participação: ${todos.size}.`);
if (!mudancas.length) process.exit(0);
if (!APLICAR && !EMULADOR) { console.log('Simulação: nada gravado.'); process.exit(0); }

// Só o campo participantes (updateMask), com a pré-condição "não mudou desde a leitura".
await json(`${base}/documents:commit`, {
  writes: mudancas.map((m) => ({
    update: { name: m.name, fields: { participantes: { arrayValue: { values: m.novo.map((uid) => ({ stringValue: uid })) } } } },
    updateMask: { fieldPaths: ['participantes'] },
    currentDocument: { updateTime: m.updateTime },
  })),
});
console.log(`${mudancas.length} projetos gravados.`);

let conferidos = 0;
for (const m of mudancas) {
  const lido = (await json(`${base}/documents/gestao-projetos/${m.id}?mask.fieldPaths=participantes`)) as DocRest;
  const lista = campos(lido.fields ?? {}).participantes as string[] | undefined;
  if ((lista ?? []).join() !== m.novo.join()) throw new Error(`${m.id}: participantes diferentes na releitura.`);
  conferidos += 1;
}
console.log(`Conferência: ${conferidos} projetos relidos, participantes iguais.`);
