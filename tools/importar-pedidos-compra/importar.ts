/* Importa o quadro de Compras do Friday (1793804120703975) para compras-pedidos e cria compras-contadores/pedidos.
 * Contrato: The Manuscript, 01_FIRESTORE/COLECOES/compras-pedidos.md (seção "Importação do Friday"). Regras em mapeamento.ts.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/importar-pedidos-compra/importar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/importar-pedidos.mjs
 * Rodar:
 *   node <scratchpad>/importar-pedidos.mjs <pasta-de-saida>                     → simulação: lê o Friday, grava plano.json e relatorio.txt. Não grava nada.
 *   node <scratchpad>/importar-pedidos.mjs <pasta-de-saida> --emulador 127.0.0.1:8080 → lê a produção e grava no emulador.
 *   node <scratchpad>/importar-pedidos.mjs <pasta-de-saida> --aplicar           → grava na produção. Só com a coleção vazia; cada documento
 *                                                                                  com pré-condição "não existe" (rodar de novo não duplica).
 * Lê e grava com a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules.
 * Não mexe no Friday. */
/* eslint-disable @typescript-eslint/no-explicit-any -- respostas cruas da REST do Firestore */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { mapearQuadro, type AtualizacaoFriday, type ColunaFriday, type GrupoFriday, type ItemFriday } from './mapeamento';
import { agoraBrasilia, codigo, pendencias, STATUS } from '../../src/features/compras/pedidos/pedidosCompra';

const QUADRO = 1793804120703975;
/** Guilherme Lencina, dono do quadro (quem compra): não conta como quem pediu. */
const COMPRADORES = ['Q7BlneiF3NXORyAMhYW7dL7YB412'];

const args = process.argv.slice(2);
const saida = args.find((a) => !a.startsWith('--') && !/^\d+\.\d+\.\d+\.\d+:\d+$/.test(a));
if (!saida) throw new Error('Uso: node importar-pedidos.mjs <pasta-de-saida> [--aplicar | --emulador host:porta]');
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');
fs.mkdirSync(saida, { recursive: true });

const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
const req = createRequire(import.meta.url);
const auth = req(`${CLI_ROOT}/auth`);
const api = req(`${CLI_ROOT}/apiv2`);
const conta = auth.getGlobalDefaultAccount();
if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
api.setRefreshToken(conta.tokens.refresh_token);

const DB = 'projects/app-motor-api/databases/(default)';
const prod = `https://firestore.googleapis.com/v1/${DB}`;
const destino = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : prod;

async function pedir(url: string, init: RequestInit = {}, emulador = false) {
  const token = emulador ? 'owner' : ((await api.getAccessToken()) as string);
  const r = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 500)}`);
  return r.json();
}

type V = Record<string, unknown>;
const dv = (v: any): any => ('nullValue' in v ? null : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'timestampValue' in v ? v.timestampValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dv(x)]))
  : 'arrayValue' in v ? (v.arrayValue.values || []).map(dv) : v);
const ev = (v: unknown): any => {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(ev) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v as V).map(([k, x]) => [k, ev(x)])) } };
};
const doDoc = (d: any): V => ({ _id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, y]) => [k, dv(y)])) });

async function consulta(col: string, campo: string, valor: number): Promise<V[]> {
  const r = await pedir(`${prod}/documents:runQuery`, { method: 'POST', body: JSON.stringify({
    structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: campo }, op: 'EQUAL', value: { integerValue: String(valor) } } } },
  }) }) as any[];
  return r.filter((x) => x.document).map((x) => doDoc(x.document));
}

// ---------------------------------------------------------------- leitura (produção)
const [itens, grupos, colunas, atualizacoes] = await Promise.all([
  consulta('friday-itens', 'quadro_id', QUADRO), consulta('friday-grupos', 'quadro_id', QUADRO),
  consulta('friday-colunas', 'quadro_id', QUADRO), consulta('friday-atualizacoes', 'quadro_id', QUADRO),
]);

// Nomes de quem aparece: pessoas dos itens, autores de itens e comentários, menções.
const ids = new Set<string>(COMPRADORES);
for (const i of itens) {
  if (typeof i.criado_por === 'string') ids.add(i.criado_por);
  const v = typeof i.valores === 'string' ? JSON.parse(i.valores || '{}') : (i.valores ?? {});
  for (const x of Object.values(v as V)) if (Array.isArray(x)) x.forEach((p) => typeof p === 'string' && ids.add(p));
}
for (const a of atualizacoes) {
  if (typeof a.usuario_id === 'string') ids.add(a.usuario_id);
  for (const m of String(a.texto ?? '').matchAll(/@\{([^}]+)\}/g)) ids.add(m[1]);
}
const nomes: Record<string, string> = {};
for (const id of ids) {
  try {
    const d = await pedir(`${prod}/documents/funcionarios/${encodeURIComponent(id)}?mask.fieldPaths=nome`);
    const nome = (d as any).fields?.nome?.stringValue;
    if (typeof nome === 'string' && nome.trim()) nomes[id] = nome.trim();
  } catch { /* não é funcionário: fica o id */ }
}

const agora = agoraBrasilia();
const { pedidos, fora } = mapearQuadro({
  itens: itens as unknown as ItemFriday[], grupos: grupos as unknown as GrupoFriday[], colunas: colunas as unknown as ColunaFriday[],
  atualizacoes: atualizacoes as unknown as AtualizacaoFriday[], nomes, compradores: COMPRADORES, agora,
});

// ---------------------------------------------------------------- plano e relatório
fs.writeFileSync(path.join(saida, 'plano.json'), JSON.stringify({ agora, pedidos, fora }, null, 1));
const porStatus = Object.fromEntries(Object.keys(STATUS).map((s) => [s, pedidos.filter((p) => p.status === s).length]));
const comPendencia = pedidos.filter((p) => pendencias({ ...p, id: String(p.numero) }).length > 0).length;
const linhas = [
  `Quadro ${QUADRO}: ${itens.length} itens; ${pedidos.length} pedidos; ${fora.length} fora.`,
  `Por status: ${JSON.stringify(porStatus)}`,
  `Arquivados (histórico): ${pedidos.filter((p) => p.origem?.arquivado).length}`,
  `Sem quem pediu: ${pedidos.filter((p) => !p.solicitante).length}; com algo a completar: ${comPendencia}`,
  '',
  ...pedidos.map((p) => `${codigo(p)} ${p.criadoEm} ${p.status.padEnd(10)} ${(p.prioridade ?? '-').padEnd(8)} ${(p.solicitante?.nome ?? '?').padEnd(28)} ${p.fornecedor.padEnd(18)} ${p.item}`),
  '',
  'Fora:',
  ...fora.map((f) => `  ${f.item} ${f.nome} (${f.motivo})`),
];
fs.writeFileSync(path.join(saida, 'relatorio.txt'), linhas.join('\n'));
console.log(linhas.slice(0, 4).join('\n'));

if (!APLICAR && !EMULADOR) { console.log(`Simulação: nada gravado. Plano em ${saida}.`); process.exit(0); }

// ---------------------------------------------------------------- gravação
const existentes = await pedir(`${destino}/documents/compras-pedidos?pageSize=1`, {}, Boolean(EMULADOR)) as any;
if ((existentes.documents ?? []).length) throw new Error('compras-pedidos já tem documentos: a importação só roda com a coleção vazia.');

const agoraData = new Date();
const writes = pedidos.map((p) => ({
  update: { name: `${DB}/documents/compras-pedidos/${p.numero}`, fields: ev({ ...p, registradoEm: agoraData, atualizadoEm: agoraData }).mapValue.fields },
  currentDocument: { exists: false },
}));
writes.push({ update: { name: `${DB}/documents/compras-contadores/pedidos`, fields: ev({ ultimo: pedidos.length }).mapValue.fields }, currentDocument: { exists: false } });
for (let i = 0; i < writes.length; i += 400) {
  await pedir(`${destino}/documents:commit`, { method: 'POST', body: JSON.stringify({ writes: writes.slice(i, i + 400) }) }, Boolean(EMULADOR));
}

// Confere: relê a coleção e o contador.
let lidos = 0;
let pagina = '';
do {
  const r = await pedir(`${destino}/documents/compras-pedidos?pageSize=300${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`, {}, Boolean(EMULADOR)) as any;
  lidos += (r.documents ?? []).length;
  pagina = r.nextPageToken ?? '';
} while (pagina);
const contador = doDoc(await pedir(`${destino}/documents/compras-contadores/pedidos`, {}, Boolean(EMULADOR)));
console.log(`Gravado em ${EMULADOR ? `emulador ${EMULADOR}` : 'produção'}: ${lidos} pedidos relidos; contador ${contador.ultimo}.`);
if (lidos !== pedidos.length || contador.ultimo !== pedidos.length) throw new Error('A conferência não bateu: veja a coleção antes de seguir.');
