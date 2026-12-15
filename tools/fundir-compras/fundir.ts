/* Fusão da área Compras na Almoxarifado (pedido do responsável, 2026-12-15). Duas fases, como tools/nomes-funcionarios:
 *   1. antes de publicar Rules/Functions/WEB: quem tem areas.compras ganha areas.almoxarifado no maior dos dois níveis
 *      (editar > ver), sem perder o compras (as Rules e Functions antigas continuam funcionando); nas marcacoes, 'compras'
 *      em areasPagina e areas vira 'almoxarifado'.
 *   2. depois de publicar (--remover): sai o campo areas.compras de quem ainda o tem.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/fundir-compras/fundir.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/fundir.mjs
 * Rodar:
 *   node <scratchpad>/fundir.mjs <pasta-de-saida>                 → simulação da fase 1: grava o plano e o backup na pasta, nada no banco.
 *   node <scratchpad>/fundir.mjs <pasta-de-saida> --aplicar       → fase 1 (backup antes; relê para conferir).
 *   node <scratchpad>/fundir.mjs <pasta-de-saida> --remover [--aplicar] → fase 2 (simulação sem --aplicar).
 *   ... --emulador host:porta                                     → ensaio no emulador do Firestore.
 * Lê e grava com a sessão do Firebase CLI (firebase login) da conta do responsável. Cada gravação confere o updateTime lido:
 * se o documento mudou depois da leitura, fica como está e entra na lista "mudou". */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] ?? null : null; };
const EMULADOR = opcao('--emulador');
const APLICAR = args.includes('--aplicar');
const REMOVER = args.includes('--remover');
const saida = args.find((a) => !a.startsWith('--') && a !== EMULADOR);
if (!saida) throw new Error('Uso: node fundir.mjs <pasta-de-saida> [--remover] [--aplicar] [--emulador host:porta]');
fs.mkdirSync(saida, { recursive: true });

const PROJETO = 'app-motor-api';
const BANCO = `${EMULADOR ? `http://${EMULADOR}` : 'https://firestore.googleapis.com'}/v1/projects/${PROJETO}/databases/(default)`;
const ONDE = EMULADOR ? 'no emulador' : 'na produção';

let token = async () => 'owner';
if (!EMULADOR) {
  const CLI_ROOT = process.env.FIREBASE_TOOLS_LIB ?? 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
  const req = createRequire(import.meta.url);
  const auth = req(`${CLI_ROOT}/auth`);
  const api = req(`${CLI_ROOT}/apiv2`);
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  api.setRefreshToken(conta.tokens.refresh_token);
  token = async () => (await api.getAccessToken()) as string;
}

type Valor = { stringValue?: string; arrayValue?: { values?: { stringValue?: string }[] }; mapValue?: { fields?: Record<string, Valor> } };
type Doc = { name: string; updateTime: string; fields?: Record<string, Valor> };
type Pagina = { documents?: Doc[]; nextPageToken?: string };

async function pedir<T>(url: string, corpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: corpo ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', 'x-goog-user-project': PROJETO },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return (await r.json()) as T;
}

async function lerTodos(colecao: string, campos: string[]): Promise<Doc[]> {
  const out: Doc[] = [];
  let pagina = '';
  const mascara = campos.map((c) => `&mask.fieldPaths=${encodeURIComponent(c)}`).join('');
  do {
    const r = await pedir<Pagina>(`${BANCO}/documents/${colecao}?pageSize=300${mascara}${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`);
    out.push(...(r.documents ?? []));
    pagina = r.nextPageToken ?? '';
  } while (pagina);
  return out;
}

const id = (d: Doc) => d.name.split('/').pop()!;
const areasDe = (d: Doc): Record<string, string> =>
  Object.fromEntries(Object.entries(d.fields?.areas?.mapValue?.fields ?? {}).map(([k, v]) => [k, v.stringValue ?? '']));
const lista = (d: Doc, campo: string) => (d.fields?.[campo]?.arrayValue?.values ?? []).map((v) => v.stringValue ?? '');
const nome = (d: Doc) => d.fields?.nome?.stringValue ?? id(d);
const maior = (a?: string, b?: string) => (a === 'editar' || b === 'editar' ? 'editar' : 'ver');
const trocarNaLista = (l: string[]) => [...new Set(l.map((a) => (a === 'compras' ? 'almoxarifado' : a)))];

type Escrita = { doc: Doc; campos: string[]; fields: Record<string, Valor>; descricao: string };

async function gravar(escritas: Escrita[]) {
  const r = { ok: 0, mudou: [] as string[], erro: [] as string[] };
  for (const e of escritas) {
    try {
      await pedir(`${BANCO}/documents:commit`, { writes: [{
        update: { name: e.doc.name, fields: e.fields },
        updateMask: { fieldPaths: e.campos },
        currentDocument: { updateTime: e.doc.updateTime },
      }] });
      r.ok++;
    } catch (err) {
      const msg = (err as Error).message;
      if (/FAILED_PRECONDITION|does not match the required base version/i.test(msg)) r.mudou.push(e.descricao);
      else r.erro.push(`${e.descricao}: ${msg}`);
    }
  }
  return r;
}

const lidoEm = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
const funcionarios = await lerTodos('funcionarios', ['nome', 'areas']);
const comCompras = funcionarios.filter((d) => 'compras' in areasDe(d));
const escritas: Escrita[] = [];
const linhas: string[] = [];

if (!REMOVER) {
  for (const d of comCompras) {
    const a = areasDe(d);
    const novo = maior(a.compras, a.almoxarifado);
    linhas.push(`  ${nome(d)}: compras=${a.compras}, almoxarifado=${a.almoxarifado ?? '—'} → almoxarifado=${novo}`);
    if (a.almoxarifado !== novo) {
      escritas.push({ doc: d, campos: ['areas.almoxarifado'], fields: { areas: { mapValue: { fields: { almoxarifado: { stringValue: novo } } } } }, descricao: `funcionarios/${id(d)} (${nome(d)})` });
    }
  }
  const marcacoes = await lerTodos('marcacoes', ['areasPagina', 'areas']);
  const comComprasM = marcacoes.filter((d) => lista(d, 'areasPagina').includes('compras') || lista(d, 'areas').includes('compras'));
  for (const d of comComprasM) {
    const fields: Record<string, Valor> = {};
    const campos: string[] = [];
    for (const c of ['areasPagina', 'areas']) {
      const l = lista(d, c);
      if (l.includes('compras')) { campos.push(c); fields[c] = { arrayValue: { values: trocarNaLista(l).map((s) => ({ stringValue: s })) } }; }
    }
    escritas.push({ doc: d, campos, fields, descricao: `marcacoes/${id(d)}` });
  }
  linhas.push('', `Marcações com 'compras' em areasPagina ou areas (${comComprasM.length}): passam a 'almoxarifado'.`);
} else {
  for (const d of comCompras) {
    const a = areasDe(d);
    linhas.push(`  ${nome(d)}: tira compras=${a.compras} (almoxarifado=${a.almoxarifado ?? '—'})`);
    if (!a.almoxarifado) linhas.push(`    ATENÇÃO: sem almoxarifado — rode a fase 1 antes.`);
    escritas.push({ doc: d, campos: ['areas.compras'], fields: {}, descricao: `funcionarios/${id(d)} (${nome(d)})` });
  }
}

const fase = REMOVER ? 'fase 2 (tirar areas.compras)' : 'fase 1 (dar almoxarifado e trocar nas marcações)';
const plano = [`Fusão de Compras em Almoxarifado, ${fase}, ${ONDE}, lida em ${lidoEm} (Brasília).`, `${funcionarios.length} pessoas; ${comCompras.length} com areas.compras:`, ...linhas, '', `Gravações: ${escritas.length}.`].join('\n');
const sufixo = lidoEm.replace(/[-:]/g, '').replace(' ', '-');
fs.writeFileSync(path.join(saida, `plano-${REMOVER ? 'fase2' : 'fase1'}-${sufixo}.txt`), plano + '\n');
fs.writeFileSync(path.join(saida, `backup-${REMOVER ? 'fase2' : 'fase1'}-${sufixo}.json`), JSON.stringify({ lidoEm, onde: ONDE, docs: escritas.map((e) => e.doc) }, null, 2));
console.log(plano);

if (APLICAR) {
  const r = await gravar(escritas);
  console.log(`\nGravados ${r.ok} de ${escritas.length}.`);
  if (r.mudou.length) console.log(`Mudaram depois da leitura, ficaram como estão (${r.mudou.length}):\n  ${r.mudou.join('\n  ')}`);
  if (r.erro.length) console.log(`Erros (${r.erro.length}):\n  ${r.erro.join('\n  ')}`);
  const depois = await lerTodos('funcionarios', ['areas']);
  const semAlmox = depois.filter((d) => 'compras' in areasDe(d) && !areasDe(d).almoxarifado).length;
  const aindaCompras = depois.filter((d) => 'compras' in areasDe(d)).length;
  console.log(`Conferido ${ONDE}: ${aindaCompras} com areas.compras; ${semAlmox} delas sem almoxarifado.`);
} else {
  console.log('\nSimulação: nada foi gravado. Para gravar, rode de novo com --aplicar.');
}
