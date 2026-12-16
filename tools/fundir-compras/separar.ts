/* Compras volta a ser área própria (pedido do responsável, 2026-12-16), "como antes da fusão" de 2026-12-15 (fundir.ts):
 *   1. antes de publicar Rules/Functions/WEB: as pessoas que tinham compras voltam a ter areas.compras no nível de antes,
 *      sem perder ainda o almoxarifado que ganharam na fusão.
 *   2. depois de publicar (--tirar-almoxarifado): sai o areas.almoxarifado que elas ganharam só pela fusão.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/fundir-compras/separar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/separar.mjs
 * Rodar:
 *   node <scratchpad>/separar.mjs <pasta-de-saida> [--tirar-almoxarifado] [--aplicar] [--emulador host:porta]
 * Sem --aplicar é simulação (grava só o plano e o backup na pasta). Sessão do Firebase CLI da conta do responsável; cada
 * gravação confere o updateTime lido. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

// Quem tinha a área compras antes da fusão (funcionarios.md, 2026-12-15): nome exato e nível.
const ANTES = [
  { nome: 'Diego Ramon Gonçalves', compras: 'editar' },
  { nome: 'Will Ledur', compras: 'ver' },
] as const;

const args = process.argv.slice(2);
const opcao = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] ?? null : null; };
const EMULADOR = opcao('--emulador');
const APLICAR = args.includes('--aplicar');
const TIRAR = args.includes('--tirar-almoxarifado');
const saida = args.find((a) => !a.startsWith('--') && a !== EMULADOR);
if (!saida) throw new Error('Uso: node separar.mjs <pasta-de-saida> [--tirar-almoxarifado] [--aplicar] [--emulador host:porta]');
fs.mkdirSync(saida, { recursive: true });

const PROJETO = 'app-motor-api';
const BANCO = `${EMULADOR ? `http://${EMULADOR}` : 'https://firestore.googleapis.com'}/v1/projects/${PROJETO}/databases/(default)`;
const ONDE = EMULADOR ? 'no emulador' : 'na produção';
let token = async () => 'owner';
if (!EMULADOR) {
  const CLI = process.env.FIREBASE_TOOLS_LIB ?? 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
  const req = createRequire(import.meta.url);
  const auth = req(`${CLI}/auth`); const api = req(`${CLI}/apiv2`);
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  api.setRefreshToken(conta.tokens.refresh_token);
  token = async () => (await api.getAccessToken()) as string;
}

type Valor = { stringValue?: string; mapValue?: { fields?: Record<string, Valor> } };
type Doc = { name: string; updateTime: string; fields?: Record<string, Valor> };
async function pedir<T>(url: string, corpo?: unknown): Promise<T> {
  const r = await fetch(url, { method: corpo ? 'POST' : 'GET', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', 'x-goog-user-project': PROJETO }, body: corpo ? JSON.stringify(corpo) : undefined });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return (await r.json()) as T;
}
async function lerTodos(): Promise<Doc[]> {
  const out: Doc[] = []; let pg = '';
  do {
    const r = await pedir<{ documents?: Doc[]; nextPageToken?: string }>(`${BANCO}/documents/funcionarios?pageSize=300&mask.fieldPaths=nome&mask.fieldPaths=areas${pg ? `&pageToken=${encodeURIComponent(pg)}` : ''}`);
    out.push(...(r.documents ?? [])); pg = r.nextPageToken ?? '';
  } while (pg);
  return out;
}
const areas = (d: Doc) => Object.fromEntries(Object.entries(d.fields?.areas?.mapValue?.fields ?? {}).map(([k, v]) => [k, v.stringValue ?? '']));
const nome = (d: Doc) => d.fields?.nome?.stringValue ?? '';

const docs = await lerTodos();
const linhas: string[] = [];
const escritas: { doc: Doc; campos: string[]; fields: Record<string, Valor>; desc: string }[] = [];
for (const a of ANTES) {
  const achados = docs.filter((d) => nome(d) === a.nome);
  if (achados.length !== 1) { linhas.push(`  ${a.nome}: ${achados.length} documentos com esse nome — fica de fora, conferir à mão.`); continue; }
  const d = achados[0]; const atual = areas(d);
  if (!TIRAR) {
    linhas.push(`  ${a.nome}: compras ${atual.compras ?? '—'} → ${a.compras} (almoxarifado fica ${atual.almoxarifado ?? '—'} por enquanto)`);
    if (atual.compras !== a.compras) escritas.push({ doc: d, campos: ['areas.compras'], fields: { areas: { mapValue: { fields: { compras: { stringValue: a.compras } } } } }, desc: a.nome });
  } else {
    linhas.push(`  ${a.nome}: tira almoxarifado=${atual.almoxarifado ?? '—'} (compras=${atual.compras ?? '—'})`);
    if (!atual.compras) linhas.push('    ATENÇÃO: sem compras — rode a fase 1 antes.');
    if (atual.almoxarifado) escritas.push({ doc: d, campos: ['areas.almoxarifado'], fields: {}, desc: a.nome });
  }
}
const lidoEm = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
const fase = TIRAR ? 'fase 2 (tirar o almoxarifado da fusão)' : 'fase 1 (devolver compras)';
const plano = [`Separar Compras de Almoxarifado, ${fase}, ${ONDE}, lida em ${lidoEm} (Brasília).`, ...linhas, '', `Gravações: ${escritas.length}.`].join('\n');
const suf = lidoEm.replace(/[-:]/g, '').replace(' ', '-');
fs.writeFileSync(path.join(saida, `separar-${TIRAR ? 'fase2' : 'fase1'}-${suf}.txt`), plano + '\n');
fs.writeFileSync(path.join(saida, `separar-backup-${TIRAR ? 'fase2' : 'fase1'}-${suf}.json`), JSON.stringify({ lidoEm, onde: ONDE, docs: escritas.map((e) => e.doc) }, null, 2));
console.log(plano);
if (APLICAR) {
  let ok = 0; const falhas: string[] = [];
  for (const e of escritas) {
    try {
      await pedir(`${BANCO}/documents:commit`, { writes: [{ update: { name: e.doc.name, fields: e.fields }, updateMask: { fieldPaths: e.campos }, currentDocument: { updateTime: e.doc.updateTime } }] });
      ok++;
    } catch (err) { falhas.push(`${e.desc}: ${(err as Error).message}`); }
  }
  console.log(`\nGravados ${ok} de ${escritas.length}.${falhas.length ? `\nFalhas:\n  ${falhas.join('\n  ')}` : ''}`);
  const depois = await lerTodos();
  for (const a of ANTES) { const d = depois.find((x) => nome(x) === a.nome); if (d) console.log(`Conferido: ${a.nome} → ${JSON.stringify(areas(d))}`); }
} else {
  console.log('\nSimulação: nada foi gravado. Para gravar, rode de novo com --aplicar.');
}
