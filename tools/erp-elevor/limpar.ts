/* Limpeza de um cadastro: lê a coleção 360-* de origem, converte (limpeza.ts) e grava o documento erp-* de destino inteiro, com
 * importadoEm = hora do servidor (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"). Regravar
 * substitui o documento: até a virada do módulo, a erp-* é teste, e a puxada real roda esta mesma limpeza de novo.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/erp-elevor/limpar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/limpar.mjs
 * Rodar:
 *   node <scratchpad>/limpar.mjs --cadastro unidades                     → simulação: lê a 360-* da produção e mostra o resultado
 *   node <scratchpad>/limpar.mjs --cadastro unidades --aplicar           → grava na produção
 *   node <scratchpad>/limpar.mjs --cadastro unidades --emulador 127.0.0.1:8080 --origem <arquivo.json>
 *                                                                        → grava no emulador a partir de linhas num arquivo JSON
 * Usa a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { valorRest, type Linha } from './bruto360';
import { LIMPEZAS } from './limpeza';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const CADASTRO = opcao('--cadastro') as keyof typeof LIMPEZAS | null;
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
const ORIGEM = opcao('--origem');
if (!CADASTRO || !(CADASTRO in LIMPEZAS)) throw new Error(`Informe --cadastro (${Object.keys(LIMPEZAS).join(', ')}).`);
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');
if (EMULADOR && !ORIGEM) throw new Error('No emulador, informe --origem <arquivo.json> com as linhas da 360-*.');

const DB = 'projects/app-motor-api/databases/(default)';
const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
let token = async () => 'owner';
if (!EMULADOR) {
  const req = createRequire(import.meta.url);
  const auth = req(`${CLI_ROOT}/auth`);
  const api = req(`${CLI_ROOT}/apiv2`);
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  api.setRefreshToken(conta.tokens.refresh_token);
  token = async () => (await api.getAccessToken()) as string;
}
const base = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : `https://firestore.googleapis.com/v1/${DB}`;

async function chamar(url: string, metodo: 'GET' | 'POST', corpo?: unknown) {
  const r = await fetch(url, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
  });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return r.json();
}

type ValorLido = Record<string, unknown>;
const lerValor = (v: ValorLido): unknown => {
  if ('nullValue' in v) return null;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('mapValue' in v || 'arrayValue' in v) throw new Error('A 360-* tem só valores simples.');
  return Object.values(v)[0];
};

/** Todos os documentos da coleção 360-* (paginando), sem o importadoEm. */
async function lerColecao(colecao: string): Promise<Linha[]> {
  const linhas: Linha[] = [];
  let pagina = '';
  do {
    const r = await chamar(`${base}/documents/${colecao}?pageSize=300${pagina ? `&pageToken=${pagina}` : ''}`, 'GET') as
      { documents?: Array<{ fields: Record<string, ValorLido> }>; nextPageToken?: string };
    for (const d of r.documents ?? []) {
      linhas.push(Object.fromEntries(Object.entries(d.fields).filter(([c]) => c !== 'importadoEm').map(([c, v]) => [c, lerValor(v)])));
    }
    pagina = r.nextPageToken ?? '';
  } while (pagina);
  return linhas;
}

/** Valor da REST com listas e mapas (o documento erp-* tem a lista de itens). */
function valorErp(v: unknown): unknown {
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valorErp) } };
  if (v && typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valorErp(x)])) } };
  return valorRest(v);
}

async function main() {
  const limpeza = LIMPEZAS[CADASTRO!];
  const linhas = ORIGEM ? JSON.parse(readFileSync(ORIGEM, 'utf8')) as Linha[] : await lerColecao(limpeza.origem);
  const documento = limpeza.converter(linhas);
  console.log(`${APLICAR ? 'PRODUÇÃO' : EMULADOR ? `emulador ${EMULADOR}` : 'Simulação (nada é gravado)'}: ${limpeza.origem} (${linhas.length} linha(s)) → ${limpeza.destino}`);
  console.log(JSON.stringify(documento, null, 1));
  if (!APLICAR && !EMULADOR) return;
  const campos = Object.fromEntries(Object.entries(documento).map(([k, v]) => [k, valorErp(v)]));
  await chamar(`${base}/documents:commit`, 'POST', {
    writes: [{
      update: { name: `${DB}/documents/${limpeza.destino}`, fields: campos },
      updateTransforms: [{ fieldPath: 'importadoEm', setToServerValue: 'REQUEST_TIME' }],
    }],
  });
  console.log(`Gravado: ${limpeza.destino}.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
