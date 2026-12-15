// Compras do Almoxarifado (/almoxarifado/compras, até 2026-12-15 na Gestão; Manuscript 03_APLICACAO_WEB/21_COMPRAS.md): regras sem Firebase, para serem testadas.
// O robô do Financeiro monta todo dia o "retrato" das compras de material (NF-e e NFS-e recebidas no SIEG, cruzadas com o ERP e
// com o regime de cada fornecedor), já agregado e sem nota a nota, e o envia pela comprasApi. Antes de gravar, a Function confere
// o retrato inteiro (formato 2 do docs/COMPRAS.md do ledur-dashboard-financeiro, onde a aba nasceu): um retrato com defeito é
// recusado e a tela segue com o anterior.
import { createHash } from 'node:crypto';
import { veArea } from './credenciais.js';

type AnyRecord = Record<string, any>;

export const VERSAO_RETRATO = 2;
/** O retrato de 2026 tem cerca de 1 MB; o teto deixa folga para o ano inteiro e alguns anos de preço. */
export const TAMANHO_MAXIMO_RETRATO = 20 * 1024 * 1024;

/** Chave: "cmpr_" + 40 letras e números (gerada em Cadastros → APIs, seção Compras, só adm2). */
export const formatoChaveCompras = (chave: unknown): chave is string => typeof chave === 'string' && /^cmpr_[A-Za-z0-9]{40}$/.test(chave);
/** O banco guarda só o SHA-256 da chave (id do documento em compras-chaves-api), nunca a chave. */
export const hashChaveCompras = (chave: string) => createHash('sha256').update(chave).digest('hex');

/**
 * Ponte do WhatsApp das Cotações (tools/waha/ponte, no PC de automações): com a chave de quem edita o Almoxarifado, a comprasApi
 * (POST /whatsapp/entrar) devolve um token deste uid com estas marcas. As Rules conferem, a cada pedido, que a chave do hash
 * não foi revogada em compras-chaves-api.
 */
export const UID_PONTE_WHATSAPP = 'whatsapp-ponte';
export const marcasPonteWhatsapp = (hash: string) => ({ whatsappPonte: true as const, chave: hash });

/** Quem a chave representa: chave não revogada de um funcionário ativo que vê a área Almoxarifado (ou adm2). */
export function pessoaDaChaveCompras(registro: AnyRecord | undefined, funcionario: AnyRecord | undefined): { uid: string; nome: string; adm2: boolean } | null {
  if (!registro || registro.revogada_em || typeof registro.uid !== 'string' || !registro.uid) return null;
  if (!veArea(funcionario, 'almoxarifado')) return null;
  return { uid: registro.uid, nome: String(funcionario.nome ?? registro.nome ?? ''), adm2: (funcionario.perfis as AnyRecord | undefined)?.adm2 === true };
}

/** Retrato fora do contrato: vira 400 com o motivo (o primeiro problema achado). */
export class RetratoInvalido extends Error {}

const falha = (motivo: string): never => { throw new RetratoInvalido(motivo); };
const ehObjeto = (v: unknown): v is AnyRecord => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const data = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const mes = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 200001 && (v as number) <= 299912 && (v as number) % 100 >= 1 && (v as number) % 100 <= 12;
const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const texto = (v: unknown, max: number, vazio = false) => typeof v === 'string' && v.length <= max && (vazio || v.trim().length > 0);
const indice = (v: unknown, tamanho: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < tamanho;

function listaDeTextos(r: AnyRecord, campo: string, max: number) {
  const v = r[campo];
  if (!Array.isArray(v) || !v.length || !v.every((t) => texto(t, max))) falha(`"${campo}" precisa ser uma lista de textos (até ${max} caracteres), sem vazios.`);
  return v as string[];
}

function mesesCrescentes(r: AnyRecord, campo: string) {
  const v = r[campo];
  if (!Array.isArray(v) || !v.length || !v.every(mes)) falha(`"${campo}" precisa ser uma lista de meses AAAAMM.`);
  for (let i = 1; i < v.length; i += 1) if (v[i] <= v[i - 1]) falha(`"${campo}" precisa estar em ordem crescente, sem repetir.`);
  return v as number[];
}

/**
 * Confere o retrato inteiro e devolve um resumo para o log e para o robô (contagens, sem valores). Recusa (RetratoInvalido):
 * versão diferente de 2, datas e meses inválidos, índice que não aponta para nada, número que não é número, CPF aberto (pessoa
 * física vem como "CPF oculto"), tipo de gasto sem "Material" (o quadro de material depende dele) e retrato sem gasto.
 */
export function conferirRetrato(r: unknown) {
  if (!ehObjeto(r)) return falha('O corpo precisa ser o retrato em JSON (um objeto).');
  if (r.versao !== VERSAO_RETRATO) falha(`"versao" precisa ser ${VERSAO_RETRATO}.`);
  if (!data(r.geradoEm) || !data(r.dadosAte)) falha('"geradoEm" e "dadosAte" precisam ser datas AAAA-MM-DD.');
  const meses = mesesCrescentes(r, 'meses');
  const mesesPreco = mesesCrescentes(r, 'mesesPreco');
  if (r.mesParcial !== null && !meses.includes(r.mesParcial)) falha('"mesParcial" precisa ser um dos "meses" ou null.');
  if (!mesesPreco.includes(r.ultimoMesFechado)) falha('"ultimoMesFechado" precisa ser um dos "mesesPreco".');
  const empresas = listaDeTextos(r, 'empresas', 80);
  const tiposGasto = listaDeTextos(r, 'tiposGasto', 80);
  if (!tiposGasto.includes('Material')) falha('"tiposGasto" precisa ter "Material".');
  const regimes = listaDeTextos(r, 'regimes', 80);
  const categorias = listaDeTextos(r, 'categorias', 120);
  if (!Array.isArray(r.notas) || !r.notas.every((t: unknown) => texto(t, 1000))) falha('"notas" precisa ser uma lista de textos.');

  const fornecedores = r.fornecedores;
  if (!Array.isArray(fornecedores) || !fornecedores.length) return falha('"fornecedores" precisa ser uma lista.');
  fornecedores.forEach((f: unknown, i: number) => {
    if (!ehObjeto(f) || !texto(f.nome, 200) || !indice(f.regime, regimes.length) || !texto(f.uf ?? '', 2, true) || !texto(f.fonteRegime ?? '', 200, true)) {
      falha(`fornecedores[${i}]: precisa de nome, uf (ou vazio), regime (índice de "regimes") e fonteRegime.`);
    }
    const doc = (f as AnyRecord).documento;
    if (doc !== 'CPF oculto' && !(typeof doc === 'string' && /^[0-9A-Z]{14}$/.test(doc))) {
      falha(`fornecedores[${i}]: "documento" precisa ser o CNPJ (14 caracteres, sem pontuação) ou "CPF oculto".`);
    }
  });
  const produtos = r.produtos;
  if (!Array.isArray(produtos) || !produtos.length) return falha('"produtos" precisa ser uma lista.');
  produtos.forEach((p: unknown, i: number) => {
    if (!ehObjeto(p) || !texto(p.nome, 300) || !texto(p.unidade ?? '', 20, true) || !indice(p.categoria, categorias.length)) {
      falha(`produtos[${i}]: precisa de nome, unidade (ou vazio) e categoria (índice de "categorias").`);
    }
  });

  const itens = r.itens;
  if (!Array.isArray(itens) || !itens.length) return falha('"itens" precisa ter ao menos uma linha de gasto.');
  const doAno = new Set(meses);
  itens.forEach((l: unknown, i: number) => {
    if (!Array.isArray(l) || l.length !== 9) falha(`itens[${i}]: precisa ser [mes, empresa, categoria, fornecedor, tipo, produto, valor, quantidade, linhas].`);
    const [m, e, c, f, t, p, valor, quantidade, linhas] = l as unknown[];
    if (!doAno.has(m as number) || !indice(e, empresas.length) || !indice(c, categorias.length) || !indice(f, fornecedores.length)
      || !indice(t, tiposGasto.length) || !indice(p, produtos.length) || !numero(valor) || !numero(quantidade) || !Number.isInteger(linhas) || (linhas as number) < 1) {
      falha(`itens[${i}]: mês fora de "meses", índice que não aponta para nada ou número inválido.`);
    }
  });
  const precos = r.precos;
  if (!Array.isArray(precos)) return falha('"precos" precisa ser uma lista.');
  const daSerie = new Set(mesesPreco);
  precos.forEach((l: unknown, i: number) => {
    if (!Array.isArray(l) || l.length !== 6) falha(`precos[${i}]: precisa ser [produto, empresa, fornecedor, mes, quantidade, valor].`);
    const [p, e, f, m, quantidade, valor] = l as unknown[];
    if (!indice(p, produtos.length) || !indice(e, empresas.length) || !indice(f, fornecedores.length) || !daSerie.has(m as number)
      || !numero(quantidade) || (quantidade as number) <= 0 || !numero(valor)) {
      falha(`precos[${i}]: índice que não aponta para nada, mês fora de "mesesPreco" ou quantidade/valor inválidos.`);
    }
  });

  return {
    versao: VERSAO_RETRATO, geradoEm: r.geradoEm as string, dadosAte: r.dadosAte as string,
    meses: meses.length, empresas: empresas.length, categorias: categorias.length, fornecedores: fornecedores.length,
    produtos: produtos.length, itens: itens.length, precos: precos.length,
  };
}

export type ResumoRetrato = ReturnType<typeof conferirRetrato>;
