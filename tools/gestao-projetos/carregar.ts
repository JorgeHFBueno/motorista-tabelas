/* Carga inicial de gestao-projetos com o Plano de Ação do Excel (planoExcel.ts → documentos.ts).
 * Contrato: The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/gestao-projetos/carregar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/carregar-gestao.mjs
 * Rodar:
 *   node <scratchpad>/carregar-gestao.mjs                          → simulação: lê os nomes em funcionarios e mostra o plano. Não grava nada.
 *   node <scratchpad>/carregar-gestao.mjs --emulador 127.0.0.1:8080 → ensaio: grava no emulador (nome sem par entra como "PENDENTE").
 *   node <scratchpad>/carregar-gestao.mjs --aplicar                → grava na produção, com pré-condição "não existe" em cada documento
 *                                                                    (rodar de novo não duplica nem sobrescreve) e relê para conferir.
 * Lê com a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { CARGA, RESPONSAVEIS, documentosDoPlano, nomesSemPar, type PessoaDoc } from './documentos';
import { OBJETIVOS, PROJETOS } from './planoExcel';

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
const conta = auth.getGlobalDefaultAccount();
if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
api.setRefreshToken(conta.tokens.refresh_token);

async function json(url: string, corpo?: unknown, emulador = false) {
  const token = emulador ? 'owner' : (await api.getAccessToken()) as string;
  const r = await fetch(url, {
    method: corpo ? 'POST' : 'GET', body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return r.json();
}

type V = Record<string, unknown>;
const ev = (v: unknown): unknown => {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(ev) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v as V).map(([k, x]) => [k, ev(x)])) } };
};
const prod = `https://firestore.googleapis.com/v1/${DB}`;

// ---------------------------------------------------------------- responsáveis (sempre da produção)
const semPar = nomesSemPar(PROJETOS);
if (semPar.length && APLICAR) throw new Error(`Nomes sem par em funcionarios: ${semPar.join(', ')}. Complete RESPONSAVEIS em documentos.ts.`);
const pessoas = new Map<string, PessoaDoc>();
for (const [nome, uid] of Object.entries(RESPONSAVEIS)) {
  if (!uid) continue;
  const doc = await json(`${prod}/documents/funcionarios/${encodeURIComponent(uid)}?mask.fieldPaths=nome&mask.fieldPaths=ativo`) as { fields?: Record<string, { stringValue?: string; booleanValue?: boolean }> };
  const nomeFuncionario = doc.fields?.nome?.stringValue;
  if (!nomeFuncionario) throw new Error(`funcionarios/${uid} (${nome}) sem nome.`);
  if (doc.fields?.ativo?.booleanValue !== true) console.warn(`Aviso: ${nome} → ${nomeFuncionario} (${uid}) não está ativo.`);
  pessoas.set(nome, { uid, nome: nomeFuncionario });
}
// Com UID: o nome de funcionarios. RESPONSAVEIS null: só o nome do Excel. Sem par (só no ensaio): PENDENTE.
const pessoaDe = (nome: string): PessoaDoc => pessoas.get(nome)
  ?? (nome in RESPONSAVEIS ? { uid: null, nome } : { uid: `PENDENTE-${nome}`, nome: `${nome} (sem par)` });

const documentos = documentosDoPlano(OBJETIVOS, PROJETOS, pessoaDe, new Date());
console.log(`Responsáveis: ${[...pessoas.entries()].map(([n, p]) => `${n} → ${p.nome}`).join('; ')}`);
console.log(`Só com o nome: ${Object.entries(RESPONSAVEIS).filter(([, uid]) => !uid).map(([n]) => n).join(', ') || 'ninguém'}`);
if (semPar.length) console.log(`Sem par (PENDENTE no ensaio): ${semPar.join(', ')}`);
console.log(`${documentos.length} projetos, ${documentos.reduce((n, d) => n + Object.keys(d.dados.etapas).length, 0)} etapas; criadoPor ${CARGA.nome}.`);
if (!APLICAR && !EMULADOR) { console.log('Simulação: nada gravado.'); process.exit(0); }

// ---------------------------------------------------------------- gravação (pré-condição "não existe")
const destino = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : prod;
const writes = documentos.map((d) => ({
  update: { name: `${DB}/documents/gestao-projetos/${d.id}`, fields: (ev(d.dados) as { mapValue: { fields: V } }).mapValue.fields },
  currentDocument: { exists: false },
}));
await json(`${destino}/documents:commit`, { writes }, Boolean(EMULADOR));
console.log(`${writes.length} documentos gravados em ${EMULADOR ? `emulador ${EMULADOR}` : 'produção'}.`);

// Conferência: relê e compara o número de etapas de cada projeto.
let conferidos = 0;
for (const d of documentos) {
  const lido = await json(`${destino}/documents/gestao-projetos/${d.id}`, undefined, Boolean(EMULADOR)) as { fields: { etapas: { mapValue: { fields: V } } } };
  if (Object.keys(lido.fields.etapas.mapValue.fields).length !== Object.keys(d.dados.etapas).length) throw new Error(`${d.id}: etapas diferentes na releitura.`);
  conferidos += 1;
}
console.log(`Conferência: ${conferidos} documentos relidos, etapas iguais.`);
