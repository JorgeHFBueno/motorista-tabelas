// Resultado por obra da Gestão (/gestao/resultado-obras; Manuscript 03_APLICACAO_WEB/22_RESULTADO_POR_OBRA.md): regras sem Firebase.
// Veio do Painel de Obras (raiz "/") do ledur-dashboard-financeiro em 2026-12-03, com as mesmas contas
// (functions/src/dashboard/aggregate.js, filters.js e notas.js de lá), só com o que o painel usa: as queries de caixa (3) e de
// competência (29) por obra, e as notas de receita (32).
// - Só entram as linhas com entra_no_resultado = SIM e escopo = OPERACIONAL.
// - Receita: classificação que começa por RECEITA_; custo: valor negativo, ou classificação de CUSTO, DESPESA ou DEDUCAO.
// - Contribuição = receita - custos; margem = contribuição / receita (null sem receita).
// - Plano de contas (até 50 contas por classificação) e notas: só com a área resultado 'editar' (o admin de lá).

export const MAX_DIAS = 365;
export const NOTAS_MAX_DIAS = 30;
export const NOTAS_MAX = 200;
export const CONTAS_MAX = 50;

const CAMPOS = {
  caixa: ['origem', 'escopo', 'entra_no_resultado', 'cod_empresa', 'empresa', 'ano', 'mes', 'ano_mes', 'cod_obra', 'obra', 'conta',
    'conta_descricao', 'classificacao', 'ordem_dre', 'valor', 'valor_dre', 'qtd_lancamentos'],
  competencia: ['escopo', 'entra_no_resultado', 'cod_empresa', 'empresa', 'ano', 'mes', 'ano_mes', 'cod_obra', 'obra', 'cod_natureza',
    'natureza', 'conta', 'conta_descricao', 'classificacao', 'ordem_dre', 'valor', 'valor_dre', 'qtd_notas'],
} as const;

/** Resposta do ERP fora do contrato: vira internal com ERP_RESPONSE_CONTRACT_UNEXPECTED na Function. */
export class ResultadoErro extends Error {
  constructor() { super('ERP_RESPONSE_CONTRACT_UNEXPECTED'); this.name = 'ResultadoErro'; }
}

type Linha = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Linha => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const marca = (v: unknown) => texto(v).trim().toUpperCase();

function dataIso(v: unknown): Date | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.valueOf()) || d.toISOString().slice(0, 10) !== v ? null : d;
}
const codigo = (v: unknown): string | null | undefined => {
  if (v === null || v === undefined || v === '') return null;
  return typeof v === 'string' && /^\d{1,20}$/.test(v.trim()) ? v.trim() : undefined;
};

/** As queries 3, 29 e 32 recebem as datas em AAAAMMDD: com AAAA-MM-DD, o ERP360 passou a ler ano-dia-mês (2026-12-15). */
const dataErp = (iso: string) => iso.replace(/-/g, '');

/** `{ dataInicio, dataFim, codEmpresa, codObra }` (empresa e obra: código numérico ou null), até 1 ano; null quando inválido. */
export function lerPedido(corpo: unknown) {
  if (!ehObjeto(corpo) || Object.keys(corpo).some((k) => !['dataInicio', 'dataFim', 'codEmpresa', 'codObra'].includes(k))) return null;
  const inicio = dataIso(corpo.dataInicio);
  const fim = dataIso(corpo.dataFim);
  if (!inicio || !fim || inicio > fim || (fim.getTime() - inicio.getTime()) / 86_400_000 > MAX_DIAS) return null;
  const codEmpresa = codigo(corpo.codEmpresa);
  const codObra = codigo(corpo.codObra);
  if (codEmpresa === undefined || codObra === undefined) return null;
  const dataInicio = corpo.dataInicio as string;
  const dataFim = corpo.dataFim as string;
  return { dataInicio, dataFim, codEmpresa, codObra, parametros: { DataInicio: dataErp(dataInicio), DataFim: dataErp(dataFim) } };
}

/** `{ codObra, conta, dataInicio, dataFim }`: obra numérica, conta de receita 3.1.1.x, até 31 dias; null quando inválido. */
export function lerPedidoNotas(corpo: unknown) {
  if (!ehObjeto(corpo)) return null;
  const chaves = Object.keys(corpo).sort();
  if (chaves.join(',') !== 'codObra,conta,dataFim,dataInicio') return null;
  const { codObra, conta, dataInicio, dataFim } = corpo as Record<string, unknown>;
  if (typeof codObra !== 'string' || !/^[1-9]\d{0,19}$/.test(codObra)) return null;
  if (typeof conta !== 'string' || conta.length > 40 || !/^3\.1\.1(?:\.\d+)+$/.test(conta)) return null;
  const inicio = dataIso(dataInicio);
  const fim = dataIso(dataFim);
  if (!inicio || !fim || inicio > fim || (fim.getTime() - inicio.getTime()) / 86_400_000 > NOTAS_MAX_DIAS) return null;
  return { codObra, conta, dataInicio: dataInicio as string, dataFim: dataFim as string, parametros: { CodObra: codObra, Conta: conta, DataInicio: dataErp(dataInicio as string), DataFim: dataErp(dataFim as string) } };
}

function numero(v: unknown) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  throw new ResultadoErro();
}
const dinheiro = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const fracao = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000;

type Metricas = { receita: number; custos: number };
const vazio = (): Metricas => ({ receita: 0, custos: 0 });
function somar(m: Metricas, l: Linha) {
  const valor = numero(l.valor_dre);
  const classificacao = texto(l.classificacao).toUpperCase();
  if (classificacao.startsWith('RECEITA_')) m.receita += valor;
  else if (valor < 0) m.custos += Math.abs(valor);
  else if (classificacao.includes('CUSTO') || classificacao.includes('DESPESA') || classificacao.includes('DEDUCAO')) m.custos -= valor;
}
export function fechar(m: Metricas) {
  const receita = dinheiro(m.receita);
  const custos = dinheiro(m.custos);
  const contribuicao = dinheiro(receita - custos);
  return { receita, custos, contribuicao, margemPercentual: receita === 0 ? null : fracao(contribuicao / receita) };
}
export type Fechadas = ReturnType<typeof fechar>;

export function mesesDoPeriodo(dataInicio: string, dataFim: string) {
  const atual = new Date(`${dataInicio.slice(0, 7)}-01T00:00:00.000Z`);
  const fim = new Date(`${dataFim.slice(0, 7)}-01T00:00:00.000Z`);
  const meses: string[] = [];
  while (atual <= fim) { meses.push(`${atual.getUTCFullYear()}-${String(atual.getUTCMonth() + 1).padStart(2, '0')}`); atual.setUTCMonth(atual.getUTCMonth() + 1); }
  return meses;
}

function conferir(linhas: unknown[], qual: keyof typeof CAMPOS): Linha[] {
  for (const l of linhas) if (!ehObjeto(l) || CAMPOS[qual].some((c) => !Object.prototype.hasOwnProperty.call(l, c))) throw new ResultadoErro();
  return linhas as Linha[];
}

const operacional = (l: Linha) => marca(l.entra_no_resultado) === 'SIM' && marca(l.escopo) === 'OPERACIONAL';
const daEmpresa = (l: Linha, cod: string | null) => !cod || texto(l.cod_empresa) === cod;
const daObra = (l: Linha, cod: string | null) => !cod || texto(l.cod_obra) === cod;

type Classe = { classificacao: string; m: Metricas; mensal: Map<string, Metricas>; contas: Map<string, { conta: string; contaDescricao: string; m: Metricas; mensal: Map<string, Metricas> }> };

function regime(linhas: Linha[], comContas: boolean) {
  const total = vazio();
  const obras = new Map<string, Metricas & { codObra: string; obra: string }>();
  const mensal = new Map<string, Metricas>();
  const classes = new Map<string, Classe>();
  const pega = <T>(mapa: Map<string, T>, chave: string, novo: () => T) => { let v = mapa.get(chave); if (!v) { v = novo(); mapa.set(chave, v); } return v; };
  for (const l of linhas) {
    if (!operacional(l)) continue;
    const anoMes = texto(l.ano_mes);
    somar(total, l);
    const obra = pega(obras, texto(l.cod_obra), () => ({ ...vazio(), codObra: texto(l.cod_obra), obra: texto(l.obra) }));
    somar(obra, l);
    somar(pega(mensal, anoMes, vazio), l);
    const c = pega(classes, texto(l.classificacao), () => ({ classificacao: texto(l.classificacao), m: vazio(), mensal: new Map(), contas: new Map() }));
    somar(c.m, l);
    somar(pega(c.mensal, anoMes, vazio), l);
    if (comContas) {
      const conta = texto(l.conta).trim();
      const descricao = texto(l.conta_descricao).trim();
      const a = pega(c.contas, `${conta}\u0000${descricao}`, () => ({ conta, contaDescricao: descricao, m: vazio(), mensal: new Map<string, Metricas>() }));
      somar(a.m, l);
      somar(pega(a.mensal, anoMes, vazio), l);
    }
  }
  return { total, obras, mensal, classes };
}

/**
 * O painel: caixa (query 3) e competência (query 29) do período, com o recorte de empresa e obra aplicado sobre as linhas.
 * `obras` (por contribuição de competência), `mensal` (as duas contribuições, para o descasamento), as classificações de
 * competência com a série mensal (e, com `comContas`, as 50 maiores contas de cada uma) e as empresas do período para o filtro.
 */
export function montarResultado({ caixa, competencia, dataInicio, dataFim, codEmpresa = null, codObra = null, comContas = false }: {
  caixa: unknown[]; competencia: unknown[]; dataInicio: string; dataFim: string; codEmpresa?: string | null; codObra?: string | null; comContas?: boolean;
}) {
  const cx = conferir(caixa, 'caixa');
  const cp = conferir(competencia, 'competencia');
  const recorte = (l: Linha) => daEmpresa(l, codEmpresa) && daObra(l, codObra);
  const rc = regime(cx.filter(recorte), false);
  const rp = regime(cp.filter(recorte), comContas);
  const meses = mesesDoPeriodo(dataInicio, dataFim);
  const valorDaClasse = (classificacao: string, m: Metricas) => { const f = fechar(m); return classificacao.toUpperCase().startsWith('RECEITA_') ? f.receita : f.custos; };

  const chaves = new Set([...rp.obras.keys(), ...rc.obras.keys()]);
  const obras = [...chaves].map((k) => {
    const p = rp.obras.get(k);
    const c = rc.obras.get(k);
    return { codObra: p?.codObra ?? c?.codObra ?? k, obra: p?.obra || c?.obra || '', competencia: fechar(p ?? vazio()), caixa: fechar(c ?? vazio()) };
  }).sort((a, b) => (b.competencia.contribuicao - a.competencia.contribuicao) || a.obra.localeCompare(b.obra, 'pt-BR'));

  const classificacoes = [...rp.classes.values()].map((c) => {
    const base = { classificacao: c.classificacao, ...fechar(c.m), mensal: meses.map((anoMes) => ({ anoMes, ...fechar(c.mensal.get(anoMes) ?? vazio()) })) };
    if (!comContas) return base;
    const contas = [...c.contas.values()].map((a) => ({
      conta: a.conta, contaDescricao: a.contaDescricao, valor: valorDaClasse(c.classificacao, a.m),
      mensal: meses.map((anoMes) => ({ anoMes, valor: valorDaClasse(c.classificacao, a.mensal.get(anoMes) ?? vazio()) })),
    })).sort((x, y) => Math.abs(y.valor) - Math.abs(x.valor) || x.conta.localeCompare(y.conta, 'pt-BR') || x.contaDescricao.localeCompare(y.contaDescricao, 'pt-BR'));
    return { ...base, contas: contas.slice(0, CONTAS_MAX), contasTruncadas: contas.length > CONTAS_MAX, quantidadeContas: contas.length };
  }).sort((a, b) => Math.abs(b.contribuicao) - Math.abs(a.contribuicao));

  // Empresas para o filtro: as do período, sem o recorte de empresa (o de obra vale).
  const empresas = new Map<string, string>();
  for (const l of [...cx, ...cp]) if (operacional(l) && daObra(l, codObra) && texto(l.cod_empresa) && !empresas.has(texto(l.cod_empresa))) empresas.set(texto(l.cod_empresa), texto(l.empresa));

  return {
    periodo: { inicio: dataInicio, fim: dataFim },
    filtros: { codEmpresa, codObra },
    resumo: { competencia: fechar(rp.total), caixa: fechar(rc.total) },
    obras,
    mensal: meses.map((anoMes) => ({ anoMes, competencia: fechar(rp.mensal.get(anoMes) ?? vazio()), caixa: fechar(rc.mensal.get(anoMes) ?? vazio()) })),
    classificacoes,
    empresas: [...empresas].map(([cod, nome]) => ({ codEmpresa: cod, empresa: nome })).sort((a, b) => (a.empresa || a.codEmpresa).localeCompare(b.empresa || b.codEmpresa, 'pt-BR', { numeric: true })),
    comContas,
  };
}

/** Linhas da query 32 conferidas (número, data e valor), até NOTAS_MAX; `truncado` quando o ERP mandou mais. */
export function notasDaObra(linhas: unknown[]) {
  const notas = linhas.slice(0, NOTAS_MAX).map((l) => {
    if (!ehObjeto(l) || !dataIso(l.data)) throw new ResultadoErro();
    const n = typeof l.numero === 'number' && Number.isSafeInteger(l.numero) && l.numero >= 0 ? String(l.numero) : l.numero;
    // eslint-disable-next-line no-control-regex
    if (typeof n !== 'string' || !n.trim() || n.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(n)) throw new ResultadoErro();
    const v = typeof l.valor === 'string' && /^-?\d+(?:\.\d{1,4})?$/.test(l.valor.trim()) ? Number(l.valor) : l.valor;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new ResultadoErro();
    return { numero: n.trim(), data: l.data as string, valor: dinheiro(v) };
  });
  return { notas, quantidade: notas.length, limite: NOTAS_MAX, truncado: linhas.length > NOTAS_MAX };
}
