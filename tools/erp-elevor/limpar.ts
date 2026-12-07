/* Limpeza de um cadastro: lê as coleções 360-* de origem, converte (limpeza.ts) e grava cada documento erp-* de destino inteiro,
 * com importadoEm = hora do servidor (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"), em lotes
 * de até 500. Regravar substitui os documentos: até a virada do módulo, a erp-* é teste, e a puxada real roda esta mesma limpeza.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/erp-elevor/limpar.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/limpar.mjs
 * Rodar:
 *   node <scratchpad>/limpar.mjs --cadastro unidades                     → simulação: lê a 360-* da produção e mostra o resultado
 *   node <scratchpad>/limpar.mjs --cadastro unidades --aplicar           → grava na produção
 *   node <scratchpad>/limpar.mjs --cadastro unidades --emulador 127.0.0.1:8080 --origem <pasta>
 *                                → grava no emulador a partir das linhas em <pasta>/<coleção 360-*>.json (uma por origem)
 * Usa a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { valorRest, type Linha } from './bruto360';
import { LIMPEZAS, type Limpeza } from './limpeza';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const CADASTRO = opcao('--cadastro') as keyof typeof LIMPEZAS | null;
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
const ORIGEM = opcao('--origem');
if (!CADASTRO || !(CADASTRO in LIMPEZAS)) throw new Error(`Informe --cadastro (${Object.keys(LIMPEZAS).join(', ')}).`);
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');
if (EMULADOR && !ORIGEM) throw new Error('No emulador, informe --origem <pasta> com um <coleção 360-*>.json por origem.');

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
  const limpeza = LIMPEZAS[CADASTRO!] as Limpeza;
  const fontes: Record<string, Linha[]> = {};
  for (const [nome, colecao] of Object.entries(limpeza.origens)) {
    fontes[nome] = ORIGEM ? JSON.parse(readFileSync(`${ORIGEM}/${colecao}.json`, 'utf8')) as Linha[] : await lerColecao(colecao);
  }
  const documentos = Object.entries(limpeza.converter(fontes));
  console.log(`${APLICAR ? 'PRODUÇÃO' : EMULADOR ? `emulador ${EMULADOR}` : 'Simulação (nada é gravado)'}: ${
    Object.entries(limpeza.origens).map(([nome, colecao]) => `${colecao} (${fontes[nome].length})`).join(', ')} → ${documentos.length} documento(s)`);
  // Na simulação, os 3 primeiros documentos inteiros e a contagem por coleção.
  const porColecao = new Map<string, number>();
  for (const [caminho] of documentos) porColecao.set(caminho.split('/')[0], (porColecao.get(caminho.split('/')[0]) ?? 0) + 1);
  for (const [c, n] of porColecao) console.log(`  ${c}: ${n}`);
  for (const [caminho, dados] of documentos.slice(0, 3)) console.log(caminho, JSON.stringify(dados, null, 1));
  if (!APLICAR && !EMULADOR) return;
  for (let i = 0; i < documentos.length; i += 500) {
    await chamar(`${base}/documents:commit`, 'POST', {
      writes: documentos.slice(i, i + 500).map(([caminho, dados]) => ({
        update: { name: `${DB}/documents/${caminho}`, fields: Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, valorErp(v)])) },
        updateTransforms: [{ fieldPath: 'importadoEm', setToServerValue: 'REQUEST_TIME' }],
      })),
    });
    console.log(`Gravados ${Math.min(i + 500, documentos.length)} de ${documentos.length}.`);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
