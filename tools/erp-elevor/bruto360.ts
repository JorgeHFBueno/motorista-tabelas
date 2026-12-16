/* Regras da puxada bruta do Elevor para as coleções 360-* (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md): nome da
 * coleção, ID do documento, colunas sensíveis cifradas (AES-256-GCM) e a conversão para valores da REST do Firestore.
 * Sem efeito colateral: o importar-360.ts lê, grava e chama estas funções. */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export type Linha = Record<string, unknown>;
/** Uma tabela de tabelas-360.json: `cifrar` = colunas gravadas cifradas; `claras` = só elas vão em claro, as outras cifradas; `modulo` = o módulo da puxada (sem ele, Cadastros base). */
export type TabelaCfg = { tabela: string; modulo?: string; cifrar?: string[]; claras?: string[] };
export type ValorRest =
  | { nullValue: null } | { booleanValue: boolean } | { integerValue: string } | { doubleValue: number } | { stringValue: string };

/** TAB_ProdutosFormulacoesComponentes → 360-produtos-formulacoes-componentes; TAB_ICMFora → 360-icm-fora. */
export function nomeColecao(tabela: string): string {
  const semPrefixo = tabela.replace(/^TAB_/, '');
  const hifens = semPrefixo.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2');
  return `360-${hifens.replace(/_/g, '-').toLowerCase()}`;
}

/** Firestore não aceita "/" no ID, nem "." / "..", nem o formato reservado __x__. */
const idValido = (id: string) => id !== '' && id !== '.' && id !== '..' && !/^__.*__$/.test(id);

/**
 * ID do documento: o valor da coluna Cod (em qualquer caixa: o Elevor tem "cod"); sem ela, os valores das colunas Cod* juntos por
 * "_" (tabelas de ligação, como TAB_ClientesGrupoEconomico); sem nenhuma, null (quem chama usa a posição da linha).
 */
export function idDoDocumento(linha: Linha): string | null {
  const colunas = Object.keys(linha);
  const cod = colunas.find((c) => c.toLowerCase() === 'cod');
  const limpo = (v: unknown) => String(v ?? '').trim().replace(/\//g, '-');
  if (cod) {
    const id = limpo(linha[cod]);
    return idValido(id) ? id : null;
  }
  const cods = colunas.filter((c) => /^cod/i.test(c));
  if (!cods.length) return null;
  const id = cods.map((c) => limpo(linha[c])).join('_');
  return idValido(id) && cods.some((c) => linha[c] !== null && linha[c] !== undefined) ? id : null;
}

/** Teto de um documento 360-*: o Firestore aceita até 1 MiB por documento; a medida pelo JSON da linha fica acima do tamanho real. */
export const LIMITE_DOCUMENTO = 1_000_000;

/**
 * Linha que não cabe num documento: esvazia (nulo) a maior coluna de texto até caber, decisão do responsável de 2026-12-04
 * (o `Texto` de 3 produtos, HTML com imagem embutida acima de 1 MiB). Devolve a linha a gravar e as colunas esvaziadas.
 */
export function caberNoDocumento(linha: Linha, limite = LIMITE_DOCUMENTO): { linha: Linha; esvaziadas: string[] } {
  const saida = { ...linha };
  const esvaziadas: string[] = [];
  while (Buffer.byteLength(JSON.stringify(saida)) > limite) {
    const maior = Object.entries(saida)
      .filter(([, v]) => typeof v === 'string')
      .sort(([, a], [, b]) => (b as string).length - (a as string).length)[0];
    if (!maior) break;
    saida[maior[0]] = null;
    esvaziadas.push(maior[0]);
  }
  return { linha: saida, esvaziadas };
}

export const ehSensivel =(cfg: TabelaCfg, coluna: string) =>
  (cfg.claras ? !cfg.claras.includes(coluna) : Boolean(cfg.cifrar?.includes(coluna)));

/** Colunas que podem ter dado de pessoa ou texto livre: a medição mostra só a contagem, nunca os valores. */
const PODE_SER_PESSOAL = /nome|raz[aã]o|fantasia|endere|logradouro|bairro|complemento|cep|cpf|cnpj|rg$|email|e-mail|fone|celular|contato|observ|obs$|texto|mensagem|descri|hist[oó]rico|placa|motorista|condutor|xml|pix|banco|agencia|conta|chave|senha|token|arquivo|caminho|url|ip$/i;

export type MedidaColuna = { coluna: string; preenchidas: number; naoZero: number; valores: [string, number][] | null };

/**
 * Preenchimento de cada coluna para a ficha de limpeza (The Manuscript, 24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"):
 * preenchidas = nem nulo nem texto vazio; naoZero = além disso, diferente de 0 e de false (o Elevor grava 0 como padrão).
 * Os valores (com a contagem) só saem de coluna não sensível, sem cara de dado pessoal ou texto livre, com até 12 valores
 * distintos de até 20 caracteres: são os códigos a conferir (Tipo, Situacao, TipoFrete).
 */
export function medirColunas(linhas: Linha[], cfg: TabelaCfg): MedidaColuna[] {
  const colunas = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
  return colunas.map((coluna) => {
    const contagem = new Map<string, number>();
    let preenchidas = 0;
    let naoZero = 0;
    for (const linha of linhas) {
      const v = linha[coluna];
      if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) continue;
      preenchidas += 1;
      if (v !== 0 && v !== false && v !== '0') naoZero += 1;
      const chave = typeof v === 'string' ? v.trim() : JSON.stringify(v);
      contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    }
    const mostrar = !ehSensivel(cfg, coluna) && !PODE_SER_PESSOAL.test(coluna) && contagem.size <= 12
      && [...contagem.keys()].every((k) => k.length <= 20);
    const valores = mostrar ? [...contagem.entries()].sort((a, b) => b[1] - a[1]) : null;
    return { coluna, preenchidas, naoZero, valores };
  });
}

const PREFIXO = 'cifra:v1:';
/** Chave de 32 bytes em base64 (o conteúdo do segredo ERP_CHAVE_DADOS). */
export function lerChave(base64: string): Buffer {
  const chave = Buffer.from(base64.trim(), 'base64');
  if (chave.length !== 32) throw new Error('A chave ERP_CHAVE_DADOS precisa ter 32 bytes (base64).');
  return chave;
}
export const novaChave = () => randomBytes(32).toString('base64');

/** Cifra o valor (qualquer JSON) com AES-256-GCM: "cifra:v1:<iv>:<texto cifrado + etiqueta>", em base64. Nulo continua nulo. */
export function cifrar(valor: unknown, chave: Buffer): string | null {
  if (valor === null || valor === undefined) return null;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(JSON.stringify(valor), 'utf8'), c.final(), c.getAuthTag()]);
  return `${PREFIXO}${iv.toString('base64')}:${corpo.toString('base64')}`;
}
export function decifrar(texto: string, chave: Buffer): unknown {
  if (!texto.startsWith(PREFIXO)) throw new Error('Valor não está cifrado.');
  const [iv64, corpo64] = texto.slice(PREFIXO.length).split(':');
  const corpo = Buffer.from(corpo64, 'base64');
  const d = createDecipheriv('aes-256-gcm', chave, Buffer.from(iv64, 'base64'));
  d.setAuthTag(corpo.subarray(corpo.length - 16));
  return JSON.parse(Buffer.concat([d.update(corpo.subarray(0, corpo.length - 16)), d.final()]).toString('utf8'));
}

export function valorRest(v: unknown): ValorRest {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  return { stringValue: JSON.stringify(v) };
}

/** Os campos do documento 360-*: todas as colunas com o nome do Elevor; as sensíveis cifradas (sem chave, só simulação, não monta). */
export function camposDoDocumento(linha: Linha, cfg: TabelaCfg, chave: Buffer): Record<string, ValorRest> {
  return Object.fromEntries(Object.entries(linha).map(([coluna, v]) => [coluna, valorRest(ehSensivel(cfg, coluna) ? cifrar(v, chave) : v)]));
}
