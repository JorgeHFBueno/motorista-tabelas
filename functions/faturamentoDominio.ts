// Faturamento (receita bruta do grupo) a partir das queries 72 e 73 do ERP360 (Manuscript 03_APLICACAO_WEB/20_FATURAMENTO.md).
// Veio do /MKI do ledur-dashboard-financeiro (functions/src/dashboard/faturamento.js) em 2026-12-03, com as mesmas regras:
// - totais (mês, trimestre, tipo, empresa, entre empresas e o que ficou fora): área faturamento 'ver';
// - receita por cliente (os 20 maiores e o restante somado) e nota a nota: área faturamento 'editar';
// - nota a nota sob demanda, até 31 dias e teto de 200 documentos.
// Funções puras: a Function (faturamento.ts) traduz FaturamentoErro para HttpsError.

export const FATURAMENTO_MAX_DIAS = 365;
export const FATURAMENTO_NOTAS_MAX_DIAS = 30;
export const FATURAMENTO_NOTAS_MAX = 200;
export const FATURAMENTO_TOP_CLIENTES = 20;

export const CATEGORIAS_RECEITA = ['SERVICO_PRIVADO', 'SERVICO_MUNICIPIO', 'VENDA_PRODUTO', 'ALUGUEL'] as const;
export const CATEGORIAS_FORA = [
  'REMESSA_CANTEIRO', 'REMESSA_ENTREGA_FUTURA', 'NOTA_CANCELADA',
  'VENDA_IMOBILIZADO', 'VENDA_GERENCIAL', 'TRANSFERENCIA_ENTRE_EMPRESAS',
] as const;
const GRUPOS = ['RECEITA', 'INTERCOMPANY', 'FORA'] as const;
const SITUACOES_NOTA = ['AUTORIZADA', 'CANCELADA'] as const;
const SEM_CLIENTE = '(sem cliente identificado)';
const CAMPOS_OBRIGATORIOS = ['cod_empresa', 'empresa', 'ano_mes', 'grupo', 'categoria', 'cod_cliente', 'cliente', 'valor', 'qtd_documentos'];

export type CategoriaReceita = (typeof CATEGORIAS_RECEITA)[number];
export type CategoriaFora = (typeof CATEGORIAS_FORA)[number];
type PorCategoria = Record<CategoriaReceita, number>;

/** Resposta do ERP fora do contrato (grupo ou categoria desconhecidos, campo faltando, número inválido). */
export class FaturamentoErro extends Error {
  constructor() { super('ERP_RESPONSE_CONTRACT_UNEXPECTED'); this.name = 'FaturamentoErro'; }
}

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function dataIso(valor: unknown): Date | null {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const data = new Date(`${valor}T00:00:00.000Z`);
  return Number.isNaN(data.valueOf()) || data.toISOString().slice(0, 10) !== valor ? null : data;
}

/** Data como as queries 72 e 73 esperam (AAAAMMDD): a AAAA-MM-DD era lida como ano-dia-mês pelo SQL Server do ERP360,
 *  e a 72 recusava ("conversão de varchar em datetime fora do intervalo"), desde 2026-12-15. */
export const dataErp = (iso: string) => iso.replace(/-/g, '');

function periodoValido(corpo: Objeto, maxDias: number) {
  const inicio = dataIso(corpo.dataInicio);
  const fim = dataIso(corpo.dataFim);
  return Boolean(inicio && fim && inicio <= fim && (fim.getTime() - inicio.getTime()) / 86_400_000 <= maxDias);
}

function chavesExatas(corpo: unknown, esperadas: string[]): corpo is Objeto {
  if (!ehObjeto(corpo)) return false;
  const chaves = Object.keys(corpo).sort();
  return chaves.length === esperadas.length && chaves.every((c, i) => c === esperadas[i]);
}

/** `{ dataInicio, dataFim }` em AAAA-MM-DD, até 1 ano; null quando inválido. Para o ERP, as datas vão em AAAAMMDD. */
export function lerPedidoFaturamento(corpo: unknown) {
  if (!chavesExatas(corpo, ['dataFim', 'dataInicio']) || !periodoValido(corpo, FATURAMENTO_MAX_DIAS)) return null;
  const { dataInicio, dataFim } = corpo as { dataInicio: string; dataFim: string };
  return { dataInicio, dataFim, parametros: { DataInicio: dataErp(dataInicio), DataFim: dataErp(dataFim) } };
}

/** `{ codEmpresa: string | null, dataInicio, dataFim }`, até 31 dias; null quando inválido. */
export function lerPedidoNotas(corpo: unknown) {
  if (!chavesExatas(corpo, ['codEmpresa', 'dataFim', 'dataInicio'])) return null;
  const codEmpresa = corpo.codEmpresa;
  if (codEmpresa !== null && (typeof codEmpresa !== 'string' || !/^[1-9]\d{0,9}$/.test(codEmpresa))) return null;
  if (!periodoValido(corpo, FATURAMENTO_NOTAS_MAX_DIAS)) return null;
  const { dataInicio, dataFim } = corpo as { dataInicio: string; dataFim: string };
  return { codEmpresa: codEmpresa as string | null, dataInicio, dataFim, parametros: { CodEmpresa: codEmpresa || '0', DataInicio: dataErp(dataInicio), DataFim: dataErp(dataFim) } };
}

const dinheiro = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const fracao = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000;
const participacao = (v: number, total: number) => (total === 0 ? null : fracao(v / total));
const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const zerado = (): PorCategoria => ({ SERVICO_PRIVADO: 0, SERVICO_MUNICIPIO: 0, VENDA_PRODUTO: 0, ALUGUEL: 0 });
const arredondado = (p: PorCategoria): PorCategoria => ({
  SERVICO_PRIVADO: dinheiro(p.SERVICO_PRIVADO), SERVICO_MUNICIPIO: dinheiro(p.SERVICO_MUNICIPIO),
  VENDA_PRODUTO: dinheiro(p.VENDA_PRODUTO), ALUGUEL: dinheiro(p.ALUGUEL),
});

function numero(v: unknown) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  throw new FaturamentoErro();
}

/** Meses AAAA-MM de dataInicio a dataFim. */
export function mesesDoPeriodo(dataInicio: string, dataFim: string) {
  const atual = new Date(`${dataInicio.slice(0, 7)}-01T00:00:00.000Z`);
  const fim = new Date(`${dataFim.slice(0, 7)}-01T00:00:00.000Z`);
  const meses: string[] = [];
  while (atual <= fim) {
    meses.push(`${atual.getUTCFullYear()}-${String(atual.getUTCMonth() + 1).padStart(2, '0')}`);
    atual.setUTCMonth(atual.getUTCMonth() + 1);
  }
  return meses;
}

const trimestreDe = (anoMes: string) => `${anoMes.slice(0, 4)}-T${Math.ceil(Number(anoMes.slice(5, 7)) / 3)}`;

function linhaNormalizada(bruta: unknown) {
  if (!ehObjeto(bruta) || CAMPOS_OBRIGATORIOS.some((c) => !Object.prototype.hasOwnProperty.call(bruta, c))) throw new FaturamentoErro();
  const grupo = texto(bruta.grupo).toUpperCase();
  const categoria = texto(bruta.categoria).toUpperCase();
  const anoMes = texto(bruta.ano_mes);
  if (!(GRUPOS as readonly string[]).includes(grupo) || !/^\d{4}-\d{2}$/.test(anoMes)) throw new FaturamentoErro();
  const aceitas: readonly string[] = grupo === 'FORA' ? CATEGORIAS_FORA : CATEGORIAS_RECEITA;
  if (!aceitas.includes(categoria)) throw new FaturamentoErro();
  return {
    codEmpresa: texto(bruta.cod_empresa), empresa: texto(bruta.empresa), anoMes, grupo, categoria,
    codCliente: texto(bruta.cod_cliente), cliente: texto(bruta.cliente), valor: numero(bruta.valor), qtdDocumentos: numero(bruta.qtd_documentos),
  };
}

/** Totais da query 72; `comClientes` (área 'editar') acrescenta os maiores clientes. Sem `comClientes`, nenhum dado de cliente sai. */
export function agregarFaturamento({ linhas, dataInicio, dataFim, comClientes = false }: { linhas: unknown[]; dataInicio: string; dataFim: string; comClientes?: boolean }) {
  const mensal = new Map(mesesDoPeriodo(dataInicio, dataFim).map((m) => [m, zerado()]));
  const porCategoria = zerado();
  const empresas = new Map<string, { codEmpresa: string; empresa: string; receitaBruta: number; intercompany: number; porCategoria: PorCategoria }>();
  const entreEmpresas = new Map<string, { codEmpresa: string; empresa: string; valor: number }>();
  const fora = new Map<string, { valor: number; qtdDocumentos: number }>(CATEGORIAS_FORA.map((c) => [c, { valor: 0, qtdDocumentos: 0 }]));
  const clientes = new Map<string, { codCliente: string | null; cliente: string; valor: number }>();
  let receitaBruta = 0;
  let qtdDocumentos = 0;
  let intercompany = 0;

  const daEmpresa = (l: { codEmpresa: string; empresa: string }) => {
    let e = empresas.get(l.codEmpresa);
    if (!e) { e = { codEmpresa: l.codEmpresa, empresa: l.empresa, receitaBruta: 0, intercompany: 0, porCategoria: zerado() }; empresas.set(l.codEmpresa, e); }
    return e;
  };

  for (const bruta of linhas) {
    const l = linhaNormalizada(bruta);
    if (l.grupo === 'FORA') {
      const f = fora.get(l.categoria)!;
      f.valor += l.valor;
      f.qtdDocumentos += l.qtdDocumentos;
      continue;
    }
    if (l.grupo === 'INTERCOMPANY') {
      intercompany += l.valor;
      daEmpresa(l).intercompany += l.valor;
      const atual = entreEmpresas.get(l.codEmpresa) ?? { codEmpresa: l.codEmpresa, empresa: l.empresa, valor: 0 };
      atual.valor += l.valor;
      entreEmpresas.set(l.codEmpresa, atual);
      continue;
    }
    const categoria = l.categoria as CategoriaReceita;
    receitaBruta += l.valor;
    qtdDocumentos += l.qtdDocumentos;
    porCategoria[categoria] += l.valor;
    const mes = mensal.get(l.anoMes);
    if (mes) mes[categoria] += l.valor;
    const e = daEmpresa(l);
    e.receitaBruta += l.valor;
    e.porCategoria[categoria] += l.valor;
    if (comClientes) {
      const chave = l.codCliente || SEM_CLIENTE;
      const atual = clientes.get(chave) ?? { codCliente: l.codCliente || null, cliente: l.cliente || SEM_CLIENTE, valor: 0 };
      atual.valor += l.valor;
      clientes.set(chave, atual);
    }
  }

  const meses = [...mensal.entries()].map(([anoMes, valores]) => ({
    anoMes, total: dinheiro(Object.values(valores).reduce((s, v) => s + v, 0)), porCategoria: arredondado(valores),
  }));
  const trimestres = new Map<string, number>();
  for (const m of meses) trimestres.set(trimestreDe(m.anoMes), (trimestres.get(trimestreDe(m.anoMes)) ?? 0) + m.total);

  const resultado = {
    periodo: { inicio: dataInicio, fim: dataFim },
    resumo: {
      receitaBruta: dinheiro(receitaBruta), qtdDocumentos, intercompany: dinheiro(intercompany),
      fora: dinheiro([...fora.values()].reduce((s, f) => s + f.valor, 0)),
    },
    mensal: meses,
    trimestral: [...trimestres.entries()].map(([trimestre, valor]) => ({ trimestre, total: dinheiro(valor) })),
    porCategoria: CATEGORIAS_RECEITA.map((categoria) => ({ categoria, valor: dinheiro(porCategoria[categoria]), participacao: participacao(porCategoria[categoria], receitaBruta) })),
    porEmpresa: [...empresas.values()]
      .map((e) => ({
        codEmpresa: e.codEmpresa, empresa: e.empresa, receitaBruta: dinheiro(e.receitaBruta), participacao: participacao(e.receitaBruta, receitaBruta),
        intercompany: dinheiro(e.intercompany), porCategoria: arredondado(e.porCategoria),
      }))
      .sort((a, b) => b.receitaBruta - a.receitaBruta),
    intercompany: {
      total: dinheiro(intercompany),
      porEmpresa: [...entreEmpresas.values()].map((i) => ({ ...i, valor: dinheiro(i.valor) })).sort((a, b) => b.valor - a.valor),
    },
    fora: CATEGORIAS_FORA.map((categoria) => ({ categoria, valor: dinheiro(fora.get(categoria)!.valor), qtdDocumentos: fora.get(categoria)!.qtdDocumentos })),
    clientes: null as null | {
      quantidade: number;
      itens: Array<{ codCliente: string | null; cliente: string; valor: number; participacao: number | null }>;
      demais: { quantidade: number; valor: number; participacao: number | null };
    },
  };

  if (comClientes) {
    const ordenados = [...clientes.values()].sort((a, b) => b.valor - a.valor);
    const resto = ordenados.slice(FATURAMENTO_TOP_CLIENTES);
    const totalResto = resto.reduce((s, c) => s + c.valor, 0);
    resultado.clientes = {
      quantidade: ordenados.length,
      itens: ordenados.slice(0, FATURAMENTO_TOP_CLIENTES).map((c) => ({ codCliente: c.codCliente, cliente: c.cliente, valor: dinheiro(c.valor), participacao: participacao(c.valor, receitaBruta) })),
      demais: { quantidade: resto.length, valor: dinheiro(totalResto), participacao: participacao(totalResto, receitaBruta) },
    };
  }
  return resultado;
}

function textoDaNota(v: unknown, max: number, vazioPode = false) {
  const bruto = typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : v ?? '';
  if (typeof bruto !== 'string') throw new FaturamentoErro();
  const t = bruto.trim();
  // eslint-disable-next-line no-control-regex
  if ((!t && !vazioPode) || t.length > max || /[\u0000-\u001f\u007f]/.test(t)) throw new FaturamentoErro();
  return t;
}

function valorDaNota(v: unknown) {
  const n = typeof v === 'string' && /^-?\d+(?:\.\d{1,4})?$/.test(v.trim()) ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new FaturamentoErro();
  return dinheiro(n);
}

/** Linhas da query 73 conferidas, até FATURAMENTO_NOTAS_MAX (`truncado` quando o ERP mandou mais). */
export function notasDoFaturamento(linhas: unknown[]) {
  const notas = linhas.slice(0, FATURAMENTO_NOTAS_MAX).map((l) => {
    if (!ehObjeto(l) || !dataIso(l.data)) throw new FaturamentoErro();
    const situacao = texto(l.situacao).toUpperCase();
    const categoria = texto(l.categoria).toUpperCase();
    if (!(SITUACOES_NOTA as readonly string[]).includes(situacao)) throw new FaturamentoErro();
    if (!(CATEGORIAS_RECEITA as readonly string[]).includes(categoria) && !(CATEGORIAS_FORA as readonly string[]).includes(categoria)) throw new FaturamentoErro();
    return {
      numero: textoDaNota(l.numero, 80), data: l.data as string, codEmpresa: textoDaNota(l.cod_empresa, 20),
      cliente: textoDaNota(l.cliente, 120, true) || SEM_CLIENTE, valor: valorDaNota(l.valor), situacao, categoria,
    };
  });
  return { notas, quantidade: notas.length, limite: FATURAMENTO_NOTAS_MAX, truncado: linhas.length > FATURAMENTO_NOTAS_MAX };
}
