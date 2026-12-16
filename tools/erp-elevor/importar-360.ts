/* Puxada bruta dos Cadastros base para as coleções 360-* (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, decisão do
 * responsável de 2026-12-04). Lê a pasta gerada pelo extrair-360.ps1 (um <tabela>.jsonl por tabela de tabelas-360.json) e grava
 * cada linha num documento de 360-<tabela>: ID = Cod (regras em bruto360.ts), todas as colunas com o nome do Elevor, as sensíveis
 * cifradas com a chave ERP_CHAVE_DADOS e importadoEm = hora do servidor. Regravar a mesma tabela substitui os documentos.
 *
 * Empacotar (da pasta do repositório WEB):
 *   npx esbuild tools/erp-elevor/importar-360.ts --bundle --platform=node --format=esm --outfile=<scratchpad>/importar-360.mjs
 * Rodar:
 *   node <scratchpad>/importar-360.mjs --pasta <elevor-360>                        → simulação: lê os arquivos e mostra, por tabela,
 *                                                                                   coleção, linhas, IDs e colunas cifradas. Não grava.
 *   node <scratchpad>/importar-360.mjs --pasta <elevor-360> --emulador 127.0.0.1:8080 → grava no emulador (chave da variável
 *                                                                                   ERP_CHAVE_DADOS ou uma chave de teste).
 *   node <scratchpad>/importar-360.mjs --pasta <elevor-360> --aplicar               → grava na produção, com a chave do Secret Manager.
 *   --tabelas TAB_A,TAB_B  só essas tabelas (a cota grátis é de 20 mil gravações por dia; a puxada inteira tem cerca de 61 mil).
 *   --medir  na simulação, também o preenchimento de cada coluna para as fichas de limpeza, em linhas
 *            "tabela;coluna;linhas;preenchidas;não zero;valores" (valores só dos códigos: medirColunas, em bruto360.ts).
 * Usa a sessão do Firebase CLI (firebase login) da conta do responsável; a REST com essa conta não passa pelas Rules. */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { caberNoDocumento, camposDoDocumento, ehSensivel, idDoDocumento, lerChave, medirColunas, nomeColecao, novaChave, type Linha, type TabelaCfg } from './bruto360';
import configuracao from './tabelas-360.json';

const args = process.argv.slice(2);
const opcao = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const PASTA = opcao('--pasta');
const APLICAR = args.includes('--aplicar');
const EMULADOR = opcao('--emulador');
const SO = opcao('--tabelas')?.split(',').map((t) => t.trim()).filter(Boolean) ?? null;
if (!PASTA) throw new Error('Informe --pasta <pasta gerada pelo extrair-360.ps1>.');
if (APLICAR && EMULADOR) throw new Error('--aplicar e --emulador não vão juntos.');
const GRAVAR = APLICAR || Boolean(EMULADOR);
const MEDIR = args.includes('--medir');
if (MEDIR && GRAVAR) throw new Error('--medir é só na simulação.');

const PROJETO = 'app-motor-api';
const DB = `projects/${PROJETO}/databases/(default)`;
const CLI_ROOT = 'C:/Users/TI_R3TR0/AppData/Roaming/npm/node_modules/firebase-tools/lib';
const req = createRequire(import.meta.url);
let token = async () => 'owner';
if (APLICAR) {
  const auth = req(`${CLI_ROOT}/auth`);
  const api = req(`${CLI_ROOT}/apiv2`);
  const conta = auth.getGlobalDefaultAccount();
  if (!conta?.tokens?.refresh_token) throw new Error('Sem sessão do Firebase CLI (rode firebase login).');
  api.setRefreshToken(conta.tokens.refresh_token);
  token = async () => (await api.getAccessToken()) as string;
}

async function chamar(url: string, metodo: 'GET' | 'POST', corpo?: unknown) {
  const r = await fetch(url, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
  });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 400)}`);
  return r.json();
}

/** Chave da produção: o segredo ERP_CHAVE_DADOS do Secret Manager (32 bytes em base64). No emulador, a variável ou uma de teste. */
async function chave(): Promise<Buffer> {
  if (EMULADOR) {
    if (process.env.ERP_CHAVE_DADOS) return lerChave(process.env.ERP_CHAVE_DADOS);
    console.log('Emulador: sem ERP_CHAVE_DADOS na variável; usando uma chave de teste descartável.');
    return lerChave(novaChave());
  }
  const r = await chamar(`https://secretmanager.googleapis.com/v1/projects/${PROJETO}/secrets/ERP_CHAVE_DADOS/versions/latest:access`, 'GET') as { payload: { data: string } };
  return lerChave(Buffer.from(r.payload.data, 'base64').toString('utf8'));
}

const lerLinhas = (arquivo: string): Linha[] => readFileSync(arquivo, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l) as Linha);

async function main() {
  const tabelas = (configuracao.tabelas as TabelaCfg[]).filter((t) => !SO || SO.includes(t.tabela));
  if (SO) for (const t of SO) if (!tabelas.some((x) => x.tabela === t)) throw new Error(`Tabela fora de tabelas-360.json: ${t}`);
  const k = GRAVAR ? await chave() : null;
  const base = EMULADOR ? `http://${EMULADOR}/v1/${DB}` : `https://firestore.googleapis.com/v1/${DB}`;
  console.log(`${GRAVAR ? (APLICAR ? 'PRODUÇÃO' : `emulador ${EMULADOR}`) : 'Simulação (nada é gravado)'}: ${tabelas.length} tabela(s) de ${PASTA}`);
  let total = 0;
  for (const cfg of tabelas) {
    const arquivo = join(PASTA!, `${cfg.tabela}.jsonl`);
    if (!existsSync(arquivo)) { console.log(`  ${cfg.tabela}: arquivo não encontrado, pulada`); continue; }
    const lidas = lerLinhas(arquivo);
    const ajustes = lidas.map((l) => caberNoDocumento(l));
    const linhas = ajustes.map((a) => a.linha);
    const colecao = nomeColecao(cfg.tabela);
    const ids = linhas.map((l, i) => idDoDocumento(l) ?? `linha-${i + 1}`);
    const repetidos = ids.length - new Set(ids).size;
    if (repetidos) throw new Error(`${cfg.tabela}: ${repetidos} ID(s) repetido(s); nada foi gravado desta tabela.`);
    const colunas = linhas.length ? Object.keys(linhas[0]) : [];
    const cifradas = colunas.filter((c) => ehSensivel(cfg, c));
    const semCod = ids.filter((id) => id.startsWith('linha-')).length;
    console.log(`  ${cfg.tabela} → ${colecao}: ${linhas.length} linha(s), ${colunas.length} coluna(s), ${cifradas.length} cifrada(s)${semCod ? `, ${semCod} sem Cod (ID pela posição)` : ''}`);
    ajustes.forEach((a, i) => { if (a.esvaziadas.length) console.log(`    ${ids[i]}: acima de 1 MiB, gravado com ${a.esvaziadas.join(', ')} vazio`); });
    if (MEDIR) {
      for (const m of medirColunas(lidas, cfg)) {
        const valores = m.valores ? m.valores.map(([v, n]) => `${v}=${n}`).join(' ') : '';
        console.log(`${cfg.tabela};${m.coluna};${lidas.length};${m.preenchidas};${m.naoZero};${valores}`);
      }
    }
    if (!GRAVAR) { total += linhas.length; continue; }
    for (let i = 0; i < linhas.length; i += 400) {
      const writes = linhas.slice(i, i + 400).map((linha, j) => ({
        update: { name: `${DB}/documents/${colecao}/${ids[i + j]}`, fields: camposDoDocumento(linha, cfg, k!) },
        updateTransforms: [{ fieldPath: 'importadoEm', setToServerValue: 'REQUEST_TIME' }],
      }));
      await chamar(`${base}/documents:commit`, 'POST', { writes });
    }
    total += linhas.length;
  }
  console.log(`${GRAVAR ? 'Gravadas' : 'Seriam gravadas'} ${total} linha(s).`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
