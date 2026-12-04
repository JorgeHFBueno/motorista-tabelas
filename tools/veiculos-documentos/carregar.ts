/* Carga inicial de veiculos-documentos com a planilha da logística (planilhaLogistica.ts): um tacógrafo por linha com
 * data (com "A confirmar data", decisão do responsável de 2026-12-04) e uma AET por linha do bloco AET. A placa da
 * planilha é casada com o identificador de veiculos-v2 (normalizarPlaca: sem hífen, Mercosul no formato antigo); a linha cuja placa não casa
 * com exatamente um veículo não é gravada e sai na lista "sem veículo", para a logística corrigir.
 * Contrato: The Manuscript, 01_FIRESTORE/COLECOES/veiculos-documentos.md.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/veiculos-documentos/carregar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/carregar-documentos.mjs
 * Rodar:
 *   node <scratchpad>/carregar-documentos.mjs                          → simulação: lê a produção e mostra o plano. Não grava nada.
 *   node <scratchpad>/carregar-documentos.mjs --emulador 127.0.0.1:8080 → grava no emulador.
 *   node <scratchpad>/carregar-documentos.mjs --aplicar                → grava na produção e relê.
 *   --plano <arquivo.json>                                             → grava também o plano (e as linhas sem veículo) nesse arquivo.
 * IDs fixos (carga-tac-<veículo>, carga-aet-<veículo>-l<linha>), gravados só se ainda não existem: rodar de novo não
 * duplica nem sobrescreve o que a tela corrigiu. Assinatura: CARGA (não é uma pessoa).
 * Usa a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { AETS, TACOGRAFOS } from './planilhaLogistica';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
const PLANO = opcao('--plano');
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');

export const CARGA = { uid: 'carga-planilha-logistica', nome: 'Planilha da logística (04/12/2026)' };
const COLECAO = 'veiculos-documentos';

const DB = 'projects/app-motor-api/databases/(default)';
const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
const req = createRequire(import.meta.url);
if (!EMULADOR) {
  const auth = req(`${CLI_ROOT}/auth`);
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  req(`${CLI_ROOT}/apiv2`).setRefreshToken(conta.tokens.refresh_token);
}

async function json(url: string, corpo?: unknown) {
  const token = EMULADOR ? 'owner' : (await req(`${CLI_ROOT}/apiv2`).getAccessToken()) as string;
  const r = await fetch(url, {
    method: corpo ? 'POST' : 'GET', body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return r.json();
}

type Valor = Record<string, unknown>;
type DocRest = { name: string; fields?: Record<string, Valor> };
const base = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : `https://firestore.googleapis.com/v1/${DB}`;

async function listar(colecao: string, mascara: string[]): Promise<DocRest[]> {
  const todos: DocRest[] = [];
  let pagina = '';
  do {
    const m = mascara.map((c) => `&mask.fieldPaths=${encodeURIComponent(c)}`).join('');
    const r = (await json(`${base}/documents/${colecao}?pageSize=300${m}${pagina ? `&pageToken=${pagina}` : ''}`)) as { documents?: DocRest[]; nextPageToken?: string };
    todos.push(...(r.documents ?? []));
    pagina = r.nextPageToken ?? '';
  } while (pagina);
  return todos;
}

const idDe = (d: DocRest) => d.name.split('/').pop() as string;
/** Maiúsculas, sem hífen nem espaço, e a placa Mercosul no formato antigo (a 5ª letra vira o dígito, A=0 … J=9):
 * o cadastro tem IRO-2146 e a planilha IRO2B46, que são o mesmo veículo. */
export function normalizarPlaca(p: string): string {
  const c = p.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z]{3}[0-9][A-J][0-9]{2}$/.test(c) ? `${c.slice(0, 4)}${c.charCodeAt(4) - 65}${c.slice(5)}` : c;
}

// Veículos por placa normalizada (só os que têm identificador).
const veiculos = await listar('veiculos-v2', ['identificacao']);
const porPlaca = new Map<string, string[]>();
for (const v of veiculos) {
  const ident = ((v.fields?.identificacao?.mapValue as { fields?: Record<string, Valor> } | undefined)?.fields?.identificador?.stringValue) as string | undefined;
  if (!ident) continue;
  const chave = normalizarPlaca(ident);
  porPlaca.set(chave, [...(porPlaca.get(chave) ?? []), idDe(v)]);
}
const existentes = new Set((await listar(COLECAO, ['tipo'])).map(idDe));

type Linha = { linha: number; placa: string; tipo: 'tacografo' | 'aet'; descricao: string };
type Plano = Linha & { id: string; veiculoId: string; campos: Record<string, unknown> };
const plano: Plano[] = [];
const semVeiculo: (Linha & { motivo: string })[] = [];
const jaExistem: Plano[] = [];

function veiculoDa(l: Linha): string | null {
  const achados = porPlaca.get(normalizarPlaca(l.placa)) ?? [];
  if (achados.length === 1) return achados[0];
  semVeiculo.push({ ...l, motivo: achados.length ? `${achados.length} veículos com essa placa` : 'placa não está em veiculos-v2' });
  return null;
}

const vazio = { ano: null, valorCentavos: null, dataPagamento: '' };
for (const t of TACOGRAFOS) {
  const l: Linha = { linha: t.linha, placa: t.placa, tipo: 'tacografo', descricao: `tacógrafo ${t.vencimento}` };
  const veiculoId = veiculoDa(l);
  if (!veiculoId) continue;
  plano.push({ ...l, id: `carga-tac-${veiculoId}`, veiculoId, campos: {
    tipo: 'tacografo', vencimento: t.vencimento, dataAConfirmar: true, ...vazio, esfera: null, implemento: '', aguardandoAprovacao: false,
    observacao: `Importado da planilha da logística (linha ${t.linha}).`,
  } });
}
for (const a of AETS) {
  const l: Linha = { linha: a.linha, placa: a.placa, tipo: 'aet', descricao: `AET ${a.esfera} · ${a.implemento} · ${a.aguardandoAprovacao ? 'aguardando aprovação' : a.vencimento}` };
  const veiculoId = veiculoDa(l);
  if (!veiculoId) continue;
  plano.push({ ...l, id: `carga-aet-${veiculoId}-l${a.linha}`, veiculoId, campos: {
    tipo: 'aet', vencimento: a.vencimento, dataAConfirmar: false, ...vazio, esfera: a.esfera, implemento: a.implemento,
    aguardandoAprovacao: a.aguardandoAprovacao, observacao: `Importado da planilha da logística (linha ${a.linha}).`,
  } });
}
const aGravar = plano.filter((p) => { if (existentes.has(p.id)) { jaExistem.push(p); return false; } return true; });

console.log(`${veiculos.length} veículos lidos (${EMULADOR ? `emulador ${EMULADOR}` : 'produção'}); planilha: ${TACOGRAFOS.length} tacógrafos e ${AETS.length} AETs.`);
console.log(`A gravar: ${aGravar.length} (${aGravar.filter((p) => p.tipo === 'tacografo').length} tacógrafos, ${aGravar.filter((p) => p.tipo === 'aet').length} AETs); já existem: ${jaExistem.length}.`);
for (const p of aGravar) console.log(`  linha ${p.linha} ${p.placa} → ${p.veiculoId}: ${p.descricao}`);
console.log(`Sem veículo (não gravadas): ${semVeiculo.length}.`);
for (const s of semVeiculo) console.log(`  linha ${s.linha} ${s.placa}: ${s.descricao} — ${s.motivo}`);
if (PLANO) writeFileSync(PLANO, JSON.stringify({ origem: EMULADOR ? `emulador ${EMULADOR}` : 'produção', aGravar, jaExistem, semVeiculo }, null, 2));
if (!aGravar.length) process.exit(0);
if (!APLICAR && !EMULADOR) { console.log('Simulação: nada gravado.'); process.exit(0); }

const s = (v: string) => ({ stringValue: v });
const pessoa = { mapValue: { fields: { uid: s(CARGA.uid), nome: s(CARGA.nome) } } };
function valor(v: unknown): Valor {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(v) };
  return s(String(v));
}
const instante = new Date().toISOString();
await json(`${base}/documents:commit`, {
  writes: aGravar.map((p) => ({
    update: {
      name: `${DB}/documents/${COLECAO}/${p.id}`,
      fields: {
        schemaVersion: { integerValue: '1' }, veiculoId: s(p.veiculoId),
        ...Object.fromEntries(Object.entries(p.campos).map(([k, v]) => [k, valor(v)])),
        criadoPor: pessoa, registradoEm: { timestampValue: instante }, atualizadoPor: pessoa, atualizadoEm: { timestampValue: instante },
      },
    },
    currentDocument: { exists: false },
  })),
});
console.log(`${aGravar.length} documentos gravados.`);

let conferidos = 0;
for (const p of aGravar) {
  const lido = (await json(`${base}/documents/${COLECAO}/${p.id}`)) as DocRest;
  const f = lido.fields ?? {};
  if (f.veiculoId?.stringValue !== p.veiculoId || f.tipo?.stringValue !== p.campos.tipo || f.vencimento?.stringValue !== p.campos.vencimento) {
    throw new Error(`${p.id}: diferente na releitura.`);
  }
  conferidos += 1;
}
console.log(`Conferência: ${conferidos} documentos relidos, iguais ao plano.`);
