/* Importa o quadro TAREFAS do Friday (1793804409406087) para mecanica-tarefas, uma vez (pedido do responsável, 2026-12-17).
 * Contrato: The Manuscript, 01_FIRESTORE/COLECOES/mecanica-tarefas.md (seção "Importação do Friday"). Regras em mapeamento.ts.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/importar-tarefas-mecanica/importar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/importar-tarefas.mjs
 * Rodar:
 *   node <scratchpad>/importar-tarefas.mjs <pasta-de-saida>                       → simulação: lê o Friday, grava plano.json e relatorio.txt. Não grava nada.
 *   node <scratchpad>/importar-tarefas.mjs <pasta-de-saida> --emulador 127.0.0.1:8080 → lê a produção e grava no emulador.
 *   node <scratchpad>/importar-tarefas.mjs <pasta-de-saida> --aplicar             → grava na produção. Só com a coleção sem tarefas do
 *                                                                                  Friday; cada documento (friday-<item>) com pré-condição
 *                                                                                  "não existe" (rodar de novo não duplica).
 * Lê e grava com a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules.
 * Não mexe no Friday (arquivar o quadro é depois, com o ok do responsável). */
/* eslint-disable @typescript-eslint/no-explicit-any -- respostas cruas da REST do Firestore */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { VeiculoRef } from '../../src/features/cronograma-mecanica/tarefasDominio';
import { mapearQuadro, type ColunaFriday, type GrupoFriday, type ItemFriday } from './mapeamento';

const QUADRO = 1793804409406087;
const IMPORTACAO = { uid: 'importacao-friday', nome: 'Importação do Friday' };

const args = process.argv.slice(2);
const saida = args.find((a) => !a.startsWith('--') && !/^\d+\.\d+\.\d+\.\d+:\d+$/.test(a));
if (!saida) throw new Error('Uso: node importar-tarefas.mjs <pasta-de-saida> [--aplicar | --emulador host:porta]');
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
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 500)}`), { status: r.status });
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
const ler = async (caminho: string): Promise<V | null> => {
  try { return doDoc(await pedir(`${prod}/documents/${caminho}`)); } catch (e) { if ((e as { status?: number }).status === 404) return null; throw e; }
};

async function consulta(col: string, campo: string, valor: number): Promise<V[]> {
  const r = await pedir(`${prod}/documents:runQuery`, { method: 'POST', body: JSON.stringify({
    structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: campo }, op: 'EQUAL', value: { integerValue: String(valor) } } } },
  }) }) as any[];
  return r.filter((x) => x.document).map((x) => doDoc(x.document));
}

// ---------------------------------------------------------------- leitura (produção)
const [itens, grupos, colunas] = await Promise.all([
  consulta('friday-itens', 'quadro_id', QUADRO), consulta('friday-grupos', 'quadro_id', QUADRO), consulta('friday-colunas', 'quadro_id', QUADRO),
]);
const colFrota = colunas.find((c) => c.titulo === 'Frota')?._id as string | undefined;
const colPessoa = colunas.find((c) => c.titulo === 'Pessoa')?._id as string | undefined;
const colTempo = colunas.find((c) => c.titulo === 'Controle de tempo')?._id as string | undefined;
const valores = (i: V) => (typeof i.valores === 'string' ? JSON.parse(i.valores || '{}') : (i.valores ?? {})) as V;

// Itens do quadro FROTA ligados → veículo do cadastro (vinculo.id → veiculos-v2).
const veiculoDoItemFrota: Record<number, VeiculoRef> = {};
const itensFrota = new Set<number>();
for (const i of itens) for (const x of (colFrota && Array.isArray(valores(i)[colFrota]) ? valores(i)[colFrota] as unknown[] : [])) if (typeof x === 'number') itensFrota.add(x);
for (const id of itensFrota) {
  const item = await ler(`friday-itens/${id}`);
  const veiculoId = (item?.vinculo as V | undefined)?.id;
  if (typeof veiculoId !== 'string') continue;
  const v = await ler(`veiculos-v2/${encodeURIComponent(veiculoId)}`);
  const ident = (v?.identificacao ?? {}) as V;
  if (!v || typeof ident.identificador !== 'string') continue;
  veiculoDoItemFrota[id] = { id: veiculoId, categoria: String(ident.categoria ?? ''), identificador: ident.identificador.trim(), nome: String(ident.nome ?? '').trim() };
}

// Nomes e credencial de quem aparece: pessoas, autores e quem registrou tempo.
const ids = new Set<string>();
for (const i of itens) {
  if (typeof i.criado_por === 'string') ids.add(i.criado_por);
  const v = valores(i);
  if (colPessoa && Array.isArray(v[colPessoa])) (v[colPessoa] as unknown[]).forEach((p) => typeof p === 'string' && ids.add(p));
  const sessoes = colTempo ? ((v[colTempo] as V | undefined)?.sessoes as V[] | undefined) : undefined;
  for (const s of sessoes ?? []) if (typeof s.por === 'string') ids.add(s.por);
}
const nomes: Record<string, string> = {};
const mecanicos: string[] = [];
for (const id of ids) {
  const f = await ler(`funcionarios/${encodeURIComponent(id)}`);
  if (typeof f?.nome === 'string' && f.nome.trim()) nomes[id] = f.nome.trim();
  if ((f?.perfis as V | undefined)?.mecanico === true) mecanicos.push(id);
}

const { tarefas, fora } = mapearQuadro({
  itens: itens as unknown as ItemFriday[], grupos: grupos as unknown as GrupoFriday[], colunas: colunas as unknown as ColunaFriday[],
  veiculoDoItemFrota, nomes, mecanicos,
});

// ---------------------------------------------------------------- plano e relatório
fs.writeFileSync(path.join(saida, 'plano.json'), JSON.stringify({ tarefas, fora, nomes, mecanicos }, null, 1));
const conta2 = (f: (t: typeof tarefas[number]) => string) => Object.entries(tarefas.reduce<Record<string, number>>((m, t) => ({ ...m, [f(t)]: (m[f(t)] ?? 0) + 1 }), {}));
const linhas = [
  `Quadro ${QUADRO}: ${itens.length} itens; ${tarefas.length} tarefas; ${fora.length} fora.`,
  `Por status: ${JSON.stringify(Object.fromEntries(conta2((t) => t.status)))}`,
  `Por prioridade: ${JSON.stringify(Object.fromEntries(conta2((t) => t.prioridade ?? '-')))}`,
  `Abertas: ${tarefas.filter((t) => t.aberta).length}; com veículo: ${tarefas.filter((t) => t.veiculo).length}; com mecânico: ${tarefas.filter((t) => t.mecanicos.length).length}; com sessões: ${tarefas.filter((t) => t.friday.sessoes.length).length}`,
  `Itens da FROTA ligados: ${itensFrota.size}; resolvidos para veiculos-v2: ${Object.keys(veiculoDoItemFrota).length}`,
  `Pessoas: ${JSON.stringify(nomes)}; com credencial mecanico: ${JSON.stringify(mecanicos)}`,
  '',
  ...tarefas.map((t) => `${t.docId} ${String(t.criadoEm).slice(0, 10)} ${t.status.padEnd(13)} ${(t.prioridade ?? '-').padEnd(7)} ${(t.veiculo?.identificador ?? '?').padEnd(10)} ${(t.concluidaEm ?? '').padEnd(10)} ${t.mecanicos.map((m) => m.nome).join(',').padEnd(20)} ${t.nome}`),
  '',
  'Fora:',
  ...fora.map((f) => `  ${f.item} ${f.nome} (${f.motivo})`),
];
fs.writeFileSync(path.join(saida, 'relatorio.txt'), linhas.join('\n'));
console.log(linhas.slice(0, 6).join('\n'));

if (!APLICAR && !EMULADOR) { console.log(`Simulação: nada gravado. Plano em ${saida}.`); process.exit(0); }

// ---------------------------------------------------------------- gravação
const ja = await pedir(`${destino}/documents:runQuery`, { method: 'POST', body: JSON.stringify({
  structuredQuery: { from: [{ collectionId: 'mecanica-tarefas' }], where: { fieldFilter: { field: { fieldPath: 'origem' }, op: 'EQUAL', value: { stringValue: 'friday' } } }, limit: 1 },
}) }, Boolean(EMULADOR)) as any[];
if (ja.some((x) => x.document)) throw new Error('mecanica-tarefas já tem tarefas do Friday: a importação roda uma vez só.');

const agora = new Date();
const writes = tarefas.map(({ docId, criadoEm, ...t }) => ({
  update: {
    name: `${DB}/documents/mecanica-tarefas/${docId}`,
    fields: ev({ schemaVersion: 1, ...t, criadoEm: criadoEm ? new Date(criadoEm) : null, atualizadoEm: agora, atualizadoPor: IMPORTACAO }).mapValue.fields,
  },
  currentDocument: { exists: false },
}));
for (let i = 0; i < writes.length; i += 400) {
  await pedir(`${destino}/documents:commit`, { method: 'POST', body: JSON.stringify({ writes: writes.slice(i, i + 400) }) }, Boolean(EMULADOR));
}

// Confere: relê as tarefas do Friday.
const relidas = await pedir(`${destino}/documents:runQuery`, { method: 'POST', body: JSON.stringify({
  structuredQuery: { from: [{ collectionId: 'mecanica-tarefas' }], where: { fieldFilter: { field: { fieldPath: 'origem' }, op: 'EQUAL', value: { stringValue: 'friday' } } } },
}) }, Boolean(EMULADOR)) as any[];
const lidos = relidas.filter((x) => x.document).length;
console.log(`Gravado em ${EMULADOR ? `emulador ${EMULADOR}` : 'produção'}: ${lidos} tarefas do Friday relidas.`);
if (lidos !== tarefas.length) throw new Error('A conferência não bateu: veja a coleção antes de seguir.');
