// Escritório › DDA (/escritorio/dda, 2026-12-21; Manuscript 03_APLICACAO_WEB/25_ESCRITORIO.md e 02_APIS_FUNCTIONS/10_APIS_POR_AREA.md#api-do-escritório):
// regras sem Firebase, para serem testadas. O robô do Financeiro recebe todo dia, pelo Skyline da Nexxera, o DDA do Sicredi das
// empresas do grupo (um arquivo CNAB 240 por empresa, com a lista completa dos boletos em aberto no dia), monta o "retrato" e o
// envia pela escritorioApi. Antes de gravar, a Function confere o retrato inteiro: um retrato com defeito é recusado e a tela segue
// com o anterior. O retrato nunca traz o código de barras nem a linha digitável (com eles, quem vê a tela poderia pagar).
import { createHash } from 'node:crypto';
import { editaArea, veArea } from './credenciais.js';

type AnyRecord = Record<string, any>;

export const VERSAO_DDA = 1;
/** Hoje são ~470 boletos (~150 KB); o teto deixa folga. */
export const TAMANHO_MAXIMO_DDA = 5 * 1024 * 1024;
export const MAXIMO_EMPRESAS = 10;
export const MAXIMO_BOLETOS = 5000;

/** Chave: "escr_" + 40 letras e números (gerada em Cadastros → APIs, seção Escritório, só adm2). */
export const formatoChaveEscritorio = (chave: unknown): chave is string => typeof chave === 'string' && /^escr_[A-Za-z0-9]{40}$/.test(chave);
/** O banco guarda só o SHA-256 da chave (id do documento em escritorio-chaves-api), nunca a chave. */
export const hashChaveEscritorio = (chave: string) => createHash('sha256').update(chave).digest('hex');

/** Quem a chave representa: chave não revogada de um funcionário ativo que vê a área Escritório (ou adm2). */
export function pessoaDaChaveEscritorio(registro: AnyRecord | undefined, funcionario: AnyRecord | undefined): { uid: string; nome: string; adm2: boolean } | null {
  if (!registro || registro.revogada_em || typeof registro.uid !== 'string' || !registro.uid) return null;
  if (!veArea(funcionario, 'escritorio')) return null;
  return { uid: registro.uid, nome: String(funcionario.nome ?? registro.nome ?? ''), adm2: (funcionario.perfis as AnyRecord | undefined)?.adm2 === true };
}

/** Quem pode ser responsável por uma pendência do DDA: as pessoas ativas que editam o Escritório (e os adm2), pelo nome. */
export function pessoasDoEscritorio(funcionarios: { uid: string; dados: AnyRecord }[]): { uid: string; nome: string }[] {
  const vistas = new Map<string, { uid: string; nome: string }>();
  for (const { uid, dados } of funcionarios) if (editaArea(dados, 'escritorio')) vistas.set(uid, { uid, nome: String(dados.nome ?? '').slice(0, 200) || uid });
  return [...vistas.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Retrato fora do contrato: vira 400 com o motivo (o primeiro problema achado). */
export class DdaInvalido extends Error {}

const falha = (motivo: string): never => { throw new DdaInvalido(motivo); };
const ehObjeto = (v: unknown): v is AnyRecord => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const data = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const comFuso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
const texto = (v: unknown, max: number, vazio = false): v is string => typeof v === 'string' && v.length <= max && (vazio || v.trim().length > 0);
/** Valor em reais, com até 2 casas; zero vale (boleto sem valor fixo no DDA, o valor só aparece no pagamento), negativo não. */
const reais = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e10 && Math.abs(Math.round(v * 100) - v * 100) < 1e-6;

/** CNPJ com 14 caracteres (o alfanumérico de 2026 também), ou "CPF oculto" para pessoa física: CPF aberto nunca entra. */
function documento(v: unknown, onde: string) {
  if (v !== 'CPF oculto' && !(typeof v === 'string' && /^[0-9A-Z]{14}$/.test(v))) {
    falha(`${onde}: "documento" precisa ser o CNPJ (14 caracteres, sem pontuação) ou "CPF oculto".`);
  }
}

function pessoaDoBoleto(v: unknown, onde: string) {
  if (!ehObjeto(v) || !texto(v.nome, 120)) falha(`${onde}: precisa de "nome" (até 120 caracteres).`);
  documento((v as AnyRecord).documento, onde);
}

function listaDeBoletos(e: AnyRecord, campo: 'boletos' | 'saiu', onde: string) {
  const lista = e[campo];
  if (!Array.isArray(lista) || lista.length > MAXIMO_BOLETOS) falha(`${onde}: "${campo}" precisa ser uma lista (até ${MAXIMO_BOLETOS}).`);
  const ids = new Set<string>();
  (lista as unknown[]).forEach((b, i) => {
    const aqui = `${onde}.${campo}[${i}]`;
    if (!ehObjeto(b)) falha(`${aqui}: precisa ser um objeto.`);
    const x = b as AnyRecord;
    if (typeof x.id !== 'string' || !/^[0-9a-f]{16}$/.test(x.id)) falha(`${aqui}: "id" precisa ter 16 caracteres hexadecimais (o resumo do boleto, nunca o código de barras).`);
    if (ids.has(x.id)) falha(`${aqui}: "id" repetido.`);
    ids.add(x.id);
    pessoaDoBoleto(x.fornecedor, `${aqui}.fornecedor`);
    if (x.sacador !== null && x.sacador !== undefined) pessoaDoBoleto(x.sacador, `${aqui}.sacador`);
    if (!reais(x.valor)) falha(`${aqui}: "valor" precisa ser um número em reais (zero ou mais), com até 2 casas.`);
    if (!data(x.vencimento)) falha(`${aqui}: "vencimento" precisa ser uma data AAAA-MM-DD.`);
    if (!texto(x.numero ?? '', 30, true)) falha(`${aqui}: "numero" (o número do documento) tem até 30 caracteres.`);
  });
  return (lista as unknown[]).length;
}

/**
 * Confere o retrato inteiro e devolve um resumo para o log e para o robô (contagens, sem valores nem fornecedores). Recusa
 * (DdaInvalido): versão diferente de 1, horário sem fuso, data inválida, empresa repetida, boleto sem os campos do contrato,
 * CPF aberto, valor que não é reais e qualquer sequência de 44 dígitos ou mais (código de barras ou linha digitável).
 */
export function conferirDda(r: unknown) {
  if (!ehObjeto(r)) return falha('O corpo precisa ser o retrato do DDA em JSON (um objeto).');
  if (r.versao !== VERSAO_DDA) falha(`"versao" precisa ser ${VERSAO_DDA}.`);
  if (!comFuso(r.geradoEm)) falha('"geradoEm" precisa ser data e hora com o fuso (ex.: 2026-12-22T04:16:10-03:00).');
  if (/\d{44}/.test(JSON.stringify(r).replace(/[ .]/g, ''))) falha('O retrato não pode ter código de barras nem linha digitável.');
  const empresas = r.empresas;
  if (!Array.isArray(empresas) || !empresas.length || empresas.length > MAXIMO_EMPRESAS) return falha(`"empresas" precisa ser uma lista de 1 a ${MAXIMO_EMPRESAS}.`);
  const nomes = new Set<string>();
  let boletos = 0;
  let saiu = 0;
  empresas.forEach((e: unknown, i: number) => {
    const onde = `empresas[${i}]`;
    if (!ehObjeto(e) || !texto(e.nome, 80)) falha(`${onde}: precisa de "nome" (até 80 caracteres).`);
    const x = e as AnyRecord;
    if (nomes.has(x.nome)) falha(`${onde}: empresa repetida.`);
    nomes.add(x.nome);
    if (typeof x.convenio !== 'string' || !/^[0-9A-Z]{4,10}$/.test(x.convenio)) falha(`${onde}: "convenio" precisa ter de 4 a 10 letras maiúsculas e números.`);
    if (!texto(x.arquivo, 60)) falha(`${onde}: precisa do nome do "arquivo" de onde veio a lista.`);
    if (!data(x.dia)) falha(`${onde}: "dia" (o dia do arquivo) precisa ser uma data AAAA-MM-DD.`);
    if (x.anterior !== null && !(data(x.anterior) && x.anterior < x.dia)) falha(`${onde}: "anterior" precisa ser null ou uma data AAAA-MM-DD antes de "dia".`);
    boletos += listaDeBoletos(x, 'boletos', onde);
    saiu += listaDeBoletos(x, 'saiu', onde);
    if (x.anterior === null && x.saiu.length) falha(`${onde}: sem "anterior", "saiu" precisa estar vazia.`);
  });
  return { versao: VERSAO_DDA, geradoEm: r.geradoEm as string, empresas: empresas.length, boletos, saiu };
}

export type ResumoDda = ReturnType<typeof conferirDda>;

// ---------------------------------------------------------------- conferência com o ERP (PUT /conferencia, 2026-12-23)

export const VERSAO_CONFERENCIA = 1;
/** A situação de cada boleto do DDA diante dos títulos a pagar do ERP. */
export const SITUACOES_BOLETO = ['certo', 'vencimento_diferente', 'valor_diferente', 'outro_cnpj', 'outra_empresa', 'ja_baixado', 'sem_titulo'] as const;
/** A situação de cada título do ERP diante do extrato do dia. */
export const SITUACOES_TITULO = ['nao_pago', 'pago_sem_baixa', 'pago_hoje', 'agendado', 'a_vencer'] as const;

const codigo = (v: unknown): v is string => typeof v === 'string' && /^\d{1,12}$/.test(v);
const numeroDoc = (v: unknown) => texto(v, 30, true);

function contagem(v: unknown, onde: string) {
  if (!ehObjeto(v) || !Number.isInteger(v.quantidade) || v.quantidade < 0 || !reais(v.valor)) falha(`${onde}: precisa de "quantidade" (inteiro) e "valor" (reais), zero ou mais.`);
}

/**
 * Confere a conferência inteira e devolve um resumo só com contagens. Recusa (DdaInvalido) o mesmo que o retrato (44 dígitos
 * seguidos em qualquer campo inclusive), situação fora da lista, boleto repetido, "sem_titulo" com título e as outras sem ele.
 */
export function conferirConferencia(r: unknown) {
  if (!ehObjeto(r)) return falha('O corpo precisa ser a conferência em JSON (um objeto).');
  if (r.versao !== VERSAO_CONFERENCIA) falha(`"versao" precisa ser ${VERSAO_CONFERENCIA}.`);
  if (!comFuso(r.geradoEm)) falha('"geradoEm" precisa ser data e hora com o fuso.');
  if (/\d{44}/.test(JSON.stringify(r).replace(/[ .]/g, ''))) falha('A conferência não pode ter código de barras nem linha digitável.');
  if (r.extrato !== null && !(ehObjeto(r.extrato) && data(r.extrato.dia) && comFuso(r.extrato.lidoEm) && Number.isInteger(r.extrato.contas) && r.extrato.contas >= 0)) {
    falha('"extrato" precisa ser null ou ter "dia" (AAAA-MM-DD), "lidoEm" (com o fuso) e "contas" (inteiro).');
  }
  // `canceladasEm` e `canceladas` entraram depois (2026-12-23): a conferência de antes, sem eles, continua valendo.
  if (r.canceladasEm !== undefined && r.canceladasEm !== null && !comFuso(r.canceladasEm)) falha('"canceladasEm" precisa ser null ou data e hora com o fuso.');
  const empresas = r.empresas;
  if (!Array.isArray(empresas) || !empresas.length || empresas.length > MAXIMO_EMPRESAS) return falha(`"empresas" precisa ser uma lista de 1 a ${MAXIMO_EMPRESAS}.`);
  const nomes = new Set<string>();
  let boletos = 0;
  let certos = 0;
  let titulos = 0;
  empresas.forEach((e: unknown, i: number) => {
    const onde = `empresas[${i}]`;
    if (!ehObjeto(e) || !texto(e.nome, 80)) falha(`${onde}: precisa de "nome" (até 80 caracteres).`);
    const x = e as AnyRecord;
    if (nomes.has(x.nome)) falha(`${onde}: empresa repetida.`);
    nomes.add(x.nome);
    if (!data(x.dia)) falha(`${onde}: "dia" (o dia do arquivo do DDA) precisa ser uma data AAAA-MM-DD.`);
    for (const campo of ['boletos', 'titulos'] as const) {
      if (!Array.isArray(x[campo]) || x[campo].length > MAXIMO_BOLETOS) falha(`${onde}: "${campo}" precisa ser uma lista (até ${MAXIMO_BOLETOS}).`);
    }
    const ids = new Set<string>();
    x.boletos.forEach((b: unknown, j: number) => {
      const aqui = `${onde}.boletos[${j}]`;
      if (!ehObjeto(b) || typeof b.id !== 'string' || !/^[0-9a-f]{16}$/.test(b.id)) falha(`${aqui}: "id" precisa ser o do retrato do DDA (16 caracteres hexadecimais).`);
      const y = b as AnyRecord;
      if (ids.has(y.id)) falha(`${aqui}: "id" repetido.`);
      ids.add(y.id);
      if (!SITUACOES_BOLETO.includes(y.situacao)) falha(`${aqui}: "situacao" precisa ser uma de: ${SITUACOES_BOLETO.join(', ')}.`);
      if (y.situacao === 'sem_titulo') { if (y.titulo !== null) falha(`${aqui}: "sem_titulo" precisa vir com "titulo": null.`); }
      else if (!ehObjeto(y.titulo) || !codigo(y.titulo.codigo) || !numeroDoc(y.titulo.numero) || !reais(y.titulo.valor) || !data(y.titulo.vencimento)) {
        falha(`${aqui}: "titulo" precisa de codigo (até 12 dígitos), numero (até 30), valor e vencimento.`);
      }
      if (y.situacao === 'certo') certos += 1;
    });
    x.titulos.forEach((t: unknown, j: number) => {
      const aqui = `${onde}.titulos[${j}]`;
      if (!ehObjeto(t) || !codigo(t.codigo) || !numeroDoc(t.numero) || !texto(t.fornecedor, 120) || !reais(t.valor) || !data(t.vencimento)) {
        falha(`${aqui}: precisa de codigo, numero, fornecedor (até 120), valor e vencimento.`);
      }
      const y = t as AnyRecord;
      if (!SITUACOES_TITULO.includes(y.situacao)) falha(`${aqui}: "situacao" precisa ser uma de: ${SITUACOES_TITULO.join(', ')}.`);
      if (y.banco !== null && !texto(y.banco, 30)) falha(`${aqui}: "banco" precisa ser null ou um texto de até 30 caracteres.`);
      if (y.debitoEm !== null && !data(y.debitoEm)) falha(`${aqui}: "debitoEm" precisa ser null ou uma data AAAA-MM-DD.`);
    });
    if (x.canceladas !== undefined) {
      if (!Array.isArray(x.canceladas) || x.canceladas.length > MAXIMO_BOLETOS) falha(`${onde}: "canceladas" precisa ser uma lista (até ${MAXIMO_BOLETOS}).`);
      x.canceladas.forEach((t: unknown, j: number) => {
        if (!ehObjeto(t) || !codigo(t.codigo) || !texto(t.fornecedor, 120) || !reais(t.valor) || !data(t.vencimento) || !texto(t.nota, 20) || !data(t.emissao) || !['sieg', 'aviso'].includes(t.fonte)) {
          falha(`${onde}.canceladas[${j}]: precisa de codigo, fornecedor (até 120), valor, vencimento, nota (até 20), emissao e fonte ("sieg" ou "aviso").`);
        }
      });
    }
    contagem(x.vencidosAntigos, `${onde}.vencidosAntigos`);
    contagem(x.debitosSemTitulo, `${onde}.debitosSemTitulo`);
    boletos += x.boletos.length;
    titulos += x.titulos.length;
  });
  return { versao: VERSAO_CONFERENCIA, geradoEm: r.geradoEm as string, empresas: empresas.length, boletos, certos, titulos };
}

export type ResumoConferencia = ReturnType<typeof conferirConferencia>;
