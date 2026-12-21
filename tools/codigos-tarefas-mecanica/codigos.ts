/* Dá o código MEC-MMAANN às tarefas do Cronograma Mecânica que ainda não têm (as importadas do Friday e as criadas antes
 * de 2026-12-21) e acerta os contadores do mês. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/mecanica-tarefas.md
 * (seção "Código"). Regras em numerar.ts.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/codigos-tarefas-mecanica/codigos.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/codigos.mjs
 * Rodar:
 *   node <scratchpad>/codigos.mjs <pasta-de-saida>                        → simulação (lê a produção, grava plano.json). Não grava nada.
 *   node <scratchpad>/codigos.mjs <pasta-de-saida> --emulador 127.0.0.1:8080 → lê e grava no emulador.
 *   node <scratchpad>/codigos.mjs <pasta-de-saida> --aplicar               → grava na produção. Cada tarefa com pré-condição na hora
 *                                                                           da última gravação (se alguém mexeu, o lote falha e
 *                                                                           basta rodar de novo: continua de onde parou).
 * Lê e grava com a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
/* eslint-disable @typescript-eslint/no-explicit-any -- respostas cruas da REST do Firestore */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { textoCodigo } from '../../src/features/cronograma-mecanica/tarefasDominio';
import { numerar, type TarefaSemCodigo } from './numerar';

const args = process.argv.slice(2);
const saida = args.find((a) => !a.startsWith('--') && !/^\d+\.\d+\.\d+\.\d+:\d+$/.test(a));
if (!saida) throw new Error('Uso: node codigos.mjs <pasta-de-saida> [--aplicar | --emulador host:porta]');
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');
fs.mkdirSync(saida, { recursive: true });

const DB = 'projects/app-motor-api/databases/(default)';
const base = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : `https://firestore.googleapis.com/v1/${DB}`;
let token = async () => 'owner';
if (!EMULADOR) {
  const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
  const req = createRequire(import.meta.url);
  const auth = req(`${CLI_ROOT}/auth`);
  const api = req(`${CLI_ROOT}/apiv2`);
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  api.setRefreshToken(conta.tokens.refresh_token);
  token = async () => (await api.getAccessToken()) as string;
}

async function pedir(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` } });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 500)}`);
  return r.json();
}

async function listar(col: string): Promise<any[]> {
  const docs: any[] = [];
  let pagina = '';
  do {
    const r = await pedir(`${base}/documents/${col}?pageSize=300${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`) as any;
    docs.push(...(r.documents ?? []));
    pagina = r.nextPageToken ?? '';
  } while (pagina);
  return docs;
}

const id = (d: any) => d.name.split('/').pop() as string;
const lerCodigo = (f: any) => {
  const c = f?.codigo?.mapValue?.fields;
  return c?.mes?.stringValue && c?.numero?.integerValue ? { mes: c.mes.stringValue as string, numero: Number(c.numero.integerValue) } : null;
};

// ---------------------------------------------------------------- leitura
const [tarefasDocs, contadoresDocs] = await Promise.all([listar('mecanica-tarefas'), listar('mecanica-contadores')]);
const tarefas: TarefaSemCodigo[] = tarefasDocs.map((d) => ({
  id: id(d), criadoEm: d.fields?.criadoEm?.timestampValue ?? null, codigo: lerCodigo(d.fields),
}));
const contadores = Object.fromEntries(contadoresDocs.map((d) => [id(d), Number(d.fields?.ultimo?.integerValue ?? 0)]));
const plano = numerar(tarefas, contadores);

const porMes = plano.codigos.reduce<Record<string, number>>((m, c) => ({ ...m, [c.codigo.mes]: (m[c.codigo.mes] ?? 0) + 1 }), {});
fs.writeFileSync(path.join(saida, 'plano.json'), JSON.stringify({ ...plano, contadoresAntes: contadores }, null, 1));
console.log(`${tarefas.length} tarefas; ${tarefas.filter((t) => t.codigo).length} já com código; ${plano.codigos.length} a numerar; ${plano.semData.length} sem data de criação (ficam sem).`);
console.log(`Por mês: ${JSON.stringify(porMes)}`);
console.log(`Primeiros: ${plano.codigos.slice(0, 3).map((c) => `${c.id}=${textoCodigo(c.codigo)}`).join(', ')}`);
if (!APLICAR && !EMULADOR) { console.log(`Simulação: nada gravado. Plano em ${saida}.`); process.exit(0); }

// ---------------------------------------------------------------- gravação
const horaDe = new Map(tarefasDocs.map((d) => [id(d), d.updateTime as string]));
const horaDoContador = new Map(contadoresDocs.map((d) => [id(d), d.updateTime as string]));
const writes: any[] = plano.codigos.map((c) => ({
  update: {
    name: `${DB}/documents/mecanica-tarefas/${c.id}`,
    fields: { codigo: { mapValue: { fields: { mes: { stringValue: c.codigo.mes }, numero: { integerValue: String(c.codigo.numero) } } } } },
  },
  updateMask: { fieldPaths: ['codigo'] },
  currentDocument: { updateTime: horaDe.get(c.id) },
}));
for (const [mes, ultimo] of Object.entries(plano.contadores)) {
  if (contadores[mes] === ultimo) continue;
  writes.push({
    update: { name: `${DB}/documents/mecanica-contadores/${mes}`, fields: { ultimo: { integerValue: String(ultimo) } } },
    currentDocument: horaDoContador.has(mes) ? { updateTime: horaDoContador.get(mes) } : { exists: false },
  });
}
for (let i = 0; i < writes.length; i += 400) {
  await pedir(`${base}/documents:commit`, { method: 'POST', body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
}

// Confere: todas com data têm código, sem repetir.
const depois = (await listar('mecanica-tarefas')).map((d) => lerCodigo(d.fields)).filter(Boolean) as { mes: string; numero: number }[];
const textos = depois.map(textoCodigo);
console.log(`Gravado em ${EMULADOR ? `emulador ${EMULADOR}` : 'produção'}: ${depois.length} tarefas com código; repetidos: ${textos.length - new Set(textos).size}.`);
if (depois.length < tarefas.length - plano.semData.length || textos.length !== new Set(textos).size) throw new Error('A conferência não bateu.');
