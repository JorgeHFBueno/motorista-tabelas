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
 * Com --origem, a simulação também lê da pasta (e os documentos erp-* de apoio, em <coleção>_<id>.json).
 * --saida <arquivo>: a simulação grava os documentos convertidos num .jsonl ({ caminho, dados } por linha), para conferir fora do terminal.
 * Usa a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { cifrar, decifrar, lerChave, valorRest, type Linha } from './bruto360';
import { LIMPEZAS, type Limpeza } from './limpeza';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const CADASTRO = opcao('--cadastro') as keyof typeof LIMPEZAS | null;
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
const ORIGEM = opcao('--origem');
const SAIDA = opcao('--saida');
if (!CADASTRO || !(CADASTRO in LIMPEZAS)) throw new Error(`Informe --cadastro (${Object.keys(LIMPEZAS).join(', ')}).`);
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');
if (EMULADOR && !ORIGEM) throw new Error('No emulador, informe --origem <pasta> com um <coleção 360-*>.json por origem.');

const DB = 'projects/app-motor-api/databases/(default)';
const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
/** O token da conta do responsável no Firebase CLI (Firestore da produção e Secret Manager). */
let api: { setRefreshToken(t: string): void; getAccessToken(): Promise<string> } | null = null;
async function tokenDaConta(): Promise<string> {
  if (!api) {
    const req = createRequire(import.meta.url);
    const auth = req(`${CLI_ROOT}/auth`);
    api = req(`${CLI_ROOT}/apiv2`);
    const conta = auth.getGlobalDefaultAccount();
    if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
    api!.setRefreshToken(conta.tokens.refresh_token);
  }
  return api!.getAccessToken();
}
const token = EMULADOR ? async () => 'owner' : tokenDaConta;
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

/** Valor de um documento erp-*, com listas e mapas. */
const lerErp = (v: ValorLido): unknown => {
  if ('mapValue' in v) return Object.fromEntries(Object.entries((v.mapValue as { fields?: Record<string, ValorLido> }).fields ?? {}).map(([k, x]) => [k, lerErp(x)]));
  if ('arrayValue' in v) return ((v.arrayValue as { values?: ValorLido[] }).values ?? []).map(lerErp);
  return lerValor(v);
};

/** Todos os documentos da coleção 360-* (paginando), sem o importadoEm. */
async function lerColecao(colecao: string): Promise<Linha[]> {
  const ler = colecao.startsWith('erp-') ? lerErp : lerValor; // a erp-* (a posição de estoque sai de erp-produtos) tem listas e mapas
  const linhas: Linha[] = [];
  let pagina = '';
  do {
    const r = await chamar(`${base}/documents/${colecao}?pageSize=300${pagina ? `&pageToken=${pagina}` : ''}`, 'GET') as
      { documents?: Array<{ fields: Record<string, ValorLido> }>; nextPageToken?: string };
    for (const d of r.documents ?? []) {
      linhas.push(Object.fromEntries(Object.entries(d.fields).filter(([c]) => c !== 'importadoEm').map(([c, v]) => [c, ler(v)])));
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

/** A chave dos dados (ERP_CHAVE_DADOS) do Secret Manager, só na memória; ou a da variável de ambiente, se houver. */
async function chaveDosDados(): Promise<Buffer> {
  if (process.env.ERP_CHAVE_DADOS) return lerChave(process.env.ERP_CHAVE_DADOS);
  const r = await fetch('https://secretmanager.googleapis.com/v1/projects/app-motor-api/secrets/ERP_CHAVE_DADOS/versions/latest:access', {
    headers: { Authorization: `Bearer ${await tokenDaConta()}` },
  });
  if (!r.ok) throw new Error(`Sem acesso à chave dos dados (${r.status}).`);
  const corpo = await r.json() as { payload: { data: string } };
  return lerChave(Buffer.from(corpo.payload.data, 'base64').toString('utf8'));
}

async function main() {
  const limpeza = LIMPEZAS[CADASTRO!] as Limpeza;
  let chave: Buffer | null = limpeza.chave ? await chaveDosDados() : null;
  const ctx = { decifrar: (v: unknown) => {
    if (!chave) throw new Error('Esta limpeza não pediu a chave.');
    return typeof v === 'string' && v.startsWith('cifra:v1:') ? decifrar(v, chave) : v;
  }, cifrar: (v: unknown) => {
    if (!chave) throw new Error('Esta limpeza não pediu a chave.');
    return cifrar(v, chave)!;
  }, lidos: {} as Record<string, Record<string, unknown>>, avisar: (a: string) => { avisos.push(a); } };
  const avisos: string[] = [];
  for (const caminho of limpeza.documentos ?? []) {
    ctx.lidos[caminho] = ORIGEM ? JSON.parse(readFileSync(`${ORIGEM}/${caminho.replace('/', '_')}.json`, 'utf8')) as Record<string, unknown>
      : lerErp({ mapValue: { fields: (await chamar(`${base}/documents/${caminho}`, 'GET') as { fields: Record<string, ValorLido> }).fields } }) as Record<string, unknown>;
  }
  const fontes: Record<string, Linha[]> = {};
  for (const [nome, colecao] of Object.entries(limpeza.origens)) {
    fontes[nome] = ORIGEM ? JSON.parse(readFileSync(`${ORIGEM}/${colecao}.json`, 'utf8')) as Linha[] : await lerColecao(colecao);
  }
  const resultado = limpeza.converter(fontes, ctx);
  const documentos = Object.entries(resultado);
  chave = null;
  console.log(`${APLICAR ? 'PRODUÇÃO' : EMULADOR ? `emulador ${EMULADOR}` : 'Simulação (nada é gravado)'}: ${
    Object.entries(limpeza.origens).map(([nome, colecao]) => `${colecao} (${fontes[nome].length})`).join(', ')} → ${documentos.length} documento(s)`);
  // A contagem por coleção e, nas limpezas sem dado pessoal, os 3 primeiros documentos inteiros (em Pessoas, nada de nome, CPF ou
  // endereço no terminal).
  const porColecao = new Map<string, number>();
  for (const [caminho] of documentos) porColecao.set(caminho.split('/')[0], (porColecao.get(caminho.split('/')[0]) ?? 0) + 1);
  for (const [c, n] of porColecao) console.log(`  ${c}: ${n}`);
  for (const a of avisos) console.log(`  • ${a}`);
  const conferencia = limpeza.conferir?.(fontes, resultado) ?? [];
  for (const c of conferencia) console.log(`  ${c}`);
  if (conferencia.some((c) => c.startsWith('DIFERENÇA'))) throw new Error('A conferência achou diferença: nada foi gravado.');
  if (!limpeza.chave && !limpeza.pessoal) for (const [caminho, dados] of documentos.slice(0, 3)) console.log(caminho, JSON.stringify(dados, null, 1));
  if (SAIDA) writeFileSync(SAIDA, documentos.map(([caminho, dados]) => JSON.stringify({ caminho, dados })).join('\n'));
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
