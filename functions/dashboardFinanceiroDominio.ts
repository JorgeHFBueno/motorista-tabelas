// Dashboard financeiro da Gestão (/gestao/dashboard-financeiro; Manuscript 03_APLICACAO_WEB/23_DASHBOARD_FINANCEIRO.md): regras sem
// Firebase. Veio das abas Dashboard e Auditoria do /MKI do ledur-dashboard-financeiro em 2026-12-03, com as mesmas contas
// (functions/src/dashboard/aggregate.js, filters.js e historico-obra.js de lá):
// - caixa (query 3) e competência (29): só entra_no_resultado = SIM e escopo = OPERACIONAL; receita = classificação RECEITA_*;
//   custo = valor negativo ou classificação de CUSTO, DESPESA ou DEDUCAO; contribuição = receita - custos; margem = contribuição / receita;
// - tributos (30) e reconciliação de caixa (31) somados como vêm;
// - filtros aplicados sobre as linhas (empresa em todas; obra e classificação em caixa e competência; regime tributário nos tributos);
// - plano de contas (50 maiores por classificação): só com a área dashboard 'editar' (o admin de lá).
// O histórico da obra usa a query 74 (06_competencia_historico_obra.sql: a 02 com o filtro de obra no SQL). O dashboard de lá estava
// configurado com o ID 19, que no ERP360 é outra consulta (Dashboard_Obras); a 74 foi achada no cadastro em 2026-12-03.

export const MAX_DIAS = 365;
export const HISTORICO_MAX_DIAS = 1830;
const CONTAS_MAX = 50;

const CAMPOS = {
  caixa: ['origem', 'escopo', 'entra_no_resultado', 'cod_empresa', 'empresa', 'ano', 'mes', 'ano_mes', 'cod_obra', 'obra', 'conta',
    'conta_descricao', 'classificacao', 'ordem_dre', 'valor', 'valor_dre', 'qtd_lancamentos'],
  competencia: ['escopo', 'entra_no_resultado', 'cod_empresa', 'empresa', 'ano', 'mes', 'ano_mes', 'cod_obra', 'obra', 'cod_natureza',
    'natureza', 'conta', 'conta_descricao', 'classificacao', 'ordem_dre', 'valor', 'valor_dre', 'qtd_notas'],
  impostos: ['cod_empresa', 'empresa', 'crt', 'regime_tributario', 'ano', 'mes', 'ano_mes', 'cod_natureza', 'natureza', 'tributo',
    'tipo_tributo', 'receita_bruta_servico', 'valor_tributo', 'qtd_notas'],
  reconciliacao: ['cod_empresa', 'empresa', 'ano', 'mes', 'ano_mes', 'entra_no_dashboard', 'motivo', 'valor', 'qtd_lancamentos'],
} as const;
export type AliasConsulta = keyof typeof CAMPOS;

/** Quais filtros valem em cada consulta (mostrado na tela e na Auditoria). */
export const COBERTURA_DOS_FILTROS = {
  codEmpresa: ['caixa', 'competencia', 'impostos', 'reconciliacao'],
  codObra: ['caixa', 'competencia'],
  classificacao: ['caixa', 'competencia'],
  crt: ['impostos'],
} as const;

/** Resposta do ERP fora do contrato: vira internal com ERP_RESPONSE_CONTRACT_UNEXPECTED na Function. */
export class DashboardErro extends Error {
  constructor() { super('ERP_RESPONSE_CONTRACT_UNEXPECTED'); this.name = 'DashboardErro'; }
}

type Linha = Record<string, unknown>;
export type Filtros = { codEmpresa: string | null; codObra: string | null; classificacao: string | null; crt: string | null };

const ehObjeto = (v: unknown): v is Linha => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const marca = (v: unknown) => texto(v).trim().toUpperCase();
function dataIso(v: unknown): Date | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.valueOf()) || d.toISOString().slice(0, 10) !== v ? null : d;
}
const periodo = (a: unknown, b: unknown, maxDias: number) => {
  const i = dataIso(a);
  const f = dataIso(b);
  return Boolean(i && f && i <= f && (f.getTime() - i.getTime()) / 86_400_000 <= maxDias);
};

function codigo(v: unknown, numeroPode = false): string | null | undefined {
  if (v === null || v === undefined || v === '') return null;
  if (numeroPode && typeof v === 'number' && Number.isInteger(v) && v >= 0) return String(v);
  if (typeof v !== 'string') return undefined;
  return /^\d+$/.test(v.trim()) ? v.trim() : undefined;
}
function rotulo(v: unknown): string | null | undefined {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  // eslint-disable-next-line no-control-regex
  if (t.length > 80 || /[\u0000-\u001f\u007f]/.test(t)) return undefined;
  return t || null;
}

/** Os 4 filtros (todos opcionais); null quando algum é inválido ou há chave a mais. */
export function lerFiltros(entrada: unknown): Filtros | null {
  const vazio: Filtros = { codEmpresa: null, codObra: null, classificacao: null, crt: null };
  if (entrada === undefined || entrada === null) return vazio;
  if (!ehObjeto(entrada) || Object.keys(entrada).some((k) => !(k in vazio))) return null;
  const f = { codEmpresa: codigo(entrada.codEmpresa), codObra: codigo(entrada.codObra), classificacao: rotulo(entrada.classificacao), crt: codigo(entrada.crt, true) };
  return Object.values(f).some((v) => v === undefined) ? null : (f as Filtros);
}

/** Datas como o ERP360 espera nas queries 3, 29, 30, 31 e 74 (AAAAMMDD): com AAAA-MM-DD, ele passou a ler ano-dia-mês (2026-12-15). */
const dataErp = (iso: string) => iso.replace(/-/g, '');

/** `{ dataInicio, dataFim, filtros? }`, até 1 ano; null quando inválido. */
export function lerPedido(corpo: unknown) {
  if (!ehObjeto(corpo) || Object.keys(corpo).some((k) => !['dataInicio', 'dataFim', 'filtros'].includes(k))) return null;
  if (!periodo(corpo.dataInicio, corpo.dataFim, MAX_DIAS)) return null;
  const filtros = lerFiltros(corpo.filtros);
  if (!filtros) return null;
  const dataInicio = corpo.dataInicio as string;
  const dataFim = corpo.dataFim as string;
  return { dataInicio, dataFim, filtros, parametros: { DataInicio: dataErp(dataInicio), DataFim: dataErp(dataFim) } };
}

/** `{ codObra, dataInicio, dataFim }`, até 1830 dias (cerca de 5 anos); null quando inválido. A query 74 recebe as datas em
 *  AAAAMMDD: a AAAA-MM-DD passou a ser recusada pelo ERP360 ("conversão de varchar em datetime fora do intervalo", 2026-12-15). */
export function lerPedidoHistorico(corpo: unknown) {
  if (!ehObjeto(corpo) || Object.keys(corpo).sort().join(',') !== 'codObra,dataFim,dataInicio') return null;
  if (typeof corpo.codObra !== 'string' || !/^[1-9]\d{0,19}$/.test(corpo.codObra)) return null;
  if (!periodo(corpo.dataInicio, corpo.dataFim, HISTORICO_MAX_DIAS)) return null;
  const dataInicio = corpo.dataInicio as string;
  const dataFim = corpo.dataFim as string;
  return { codObra: corpo.codObra, dataInicio, dataFim, parametros: { CodObra: corpo.codObra, DataInicio: dataErp(dataInicio), DataFim: dataErp(dataFim) } };
}

function numero(v: unknown) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  throw new DashboardErro();
}
const dinheiro = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const fracao = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000;

/** Confere que a resposta é uma lista de objetos com os campos do contrato da consulta. */
export function conferir(linhas: unknown, alias: AliasConsulta): Linha[] {
  if (!Array.isArray(linhas)) throw new DashboardErro();
  for (const l of linhas) if (!ehObjeto(l) || CAMPOS[alias].some((c) => !Object.prototype.hasOwnProperty.call(l, c))) throw new DashboardErro();
  return linhas as Linha[];
}

type Metricas = { receita: number; custos: number };
const vazio = (): Metricas => ({ receita: 0, custos: 0 });
function somar(m: Metricas, l: Linha) {
  const valor = numero(l.valor_dre);
  const classificacao = texto(l.classificacao).toUpperCase();
  if (classificacao.startsWith('RECEITA_')) m.receita += valor;
  else if (valor < 0) m.custos += Math.abs(valor);
  else if (classificacao.includes('CUSTO') || classificacao.includes('DESPESA') || classificacao.includes('DEDUCAO')) m.custos -= valor;
}
function fechar(m: Metricas) {
  const receita = dinheiro(m.receita);
  const custos = dinheiro(m.custos);
  const contribuicao = dinheiro(receita - custos);
  return { receita, custos, contribuicao, margemPercentual: receita === 0 ? null : fracao(contribuicao / receita) };
}

export function mesesDoPeriodo(dataInicio: string, dataFim: string) {
  const atual = new Date(`${dataInicio.slice(0, 7)}-01T00:00:00.000Z`);
  const fim = new Date(`${dataFim.slice(0, 7)}-01T00:00:00.000Z`);
  const meses: string[] = [];
  while (atual <= fim) { meses.push(`${atual.getUTCFullYear()}-${String(atual.getUTCMonth() + 1).padStart(2, '0')}`); atual.setUTCMonth(atual.getUTCMonth() + 1); }
  return meses;
}

const operacional = (l: Linha) => marca(l.entra_no_resultado) === 'SIM' && marca(l.escopo) === 'OPERACIONAL';
const pega = <T>(mapa: Map<string, T>, chave: string, novo: () => T) => { let v = mapa.get(chave); if (!v) { v = novo(); mapa.set(chave, v); } return v; };

type Conta = { conta: string; contaDescricao: string; m: Metricas; mensal: Map<string, Metricas> };
type Classe = { classificacao: string; m: Metricas; mensal: Map<string, Metricas>; contas: Map<string, Conta> };

function regime(linhas: Linha[], comContas: boolean) {
  const total = vazio();
  const obras = new Map<string, Metricas & { codObra: string; obra: string }>();
  const empresas = new Map<string, Metricas & { codEmpresa: string; empresa: string }>();
  const mensal = new Map<string, Metricas>();
  const classes = new Map<string, Classe>();
  for (const l of linhas) {
    if (!operacional(l)) continue;
    const anoMes = texto(l.ano_mes);
    somar(total, l);
    somar(pega(obras, texto(l.cod_obra), () => ({ ...vazio(), codObra: texto(l.cod_obra), obra: texto(l.obra) })), l);
    somar(pega(empresas, texto(l.cod_empresa), () => ({ ...vazio(), codEmpresa: texto(l.cod_empresa), empresa: texto(l.empresa) })), l);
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
  return { total, obras, empresas, mensal, classes };
}

function classificacoes(classes: Map<string, Classe>, meses: string[], comContas: boolean) {
  const valorDaClasse = (classificacao: string, m: Metricas) => { const f = fechar(m); return classificacao.toUpperCase().startsWith('RECEITA_') ? f.receita : f.custos; };
  return [...classes.values()].map((c) => {
    const base = { classificacao: c.classificacao, ...fechar(c.m), mensal: meses.map((anoMes) => ({ anoMes, ...fechar(c.mensal.get(anoMes) ?? vazio()) })) };
    if (!comContas) return base;
    const contas = [...c.contas.values()].map((a) => ({
      conta: a.conta, contaDescricao: a.contaDescricao, valor: valorDaClasse(c.classificacao, a.m),
      mensal: meses.map((anoMes) => ({ anoMes, valor: valorDaClasse(c.classificacao, a.mensal.get(anoMes) ?? vazio()) })),
    })).sort((x, y) => Math.abs(y.valor) - Math.abs(x.valor) || x.conta.localeCompare(y.conta, 'pt-BR') || x.contaDescricao.localeCompare(y.contaDescricao, 'pt-BR'));
    return { ...base, contas: contas.slice(0, CONTAS_MAX), contasTruncadas: contas.length > CONTAS_MAX, quantidadeContas: contas.length };
  }).sort((a, b) => Math.abs(b.contribuicao) - Math.abs(a.contribuicao));
}

function combinar<T extends Metricas>(comp: Map<string, T>, cash: Map<string, T>, nome: (x: T | undefined, k: string) => Record<string, string>) {
  return [...new Set([...comp.keys(), ...cash.keys()])].map((k) => {
    const p = comp.get(k);
    const c = cash.get(k);
    return { ...nome(p ?? c, k), competencia: fechar(p ?? vazio()), caixa: fechar(c ?? vazio()) };
  }).sort((a, b) => (b.competencia.contribuicao - a.competencia.contribuicao) || String(Object.values(a)[1] ?? '').localeCompare(String(Object.values(b)[1] ?? ''), 'pt-BR'));
}

export function somarTributos(linhas: Linha[]) {
  const total = { receitaBrutaServico: 0, qtdNotas: 0, totalTributos: 0 };
  const porTributo = new Map<string, { tributo: string; retido: number; proprio: number; total: number }>();
  const porEmpresa = new Map<string, { codEmpresa: string; empresa: string; receitaBrutaServico: number; qtdNotas: number; totalTributos: number }>();
  for (const l of linhas) {
    const receita = numero(l.receita_bruta_servico);
    const valor = numero(l.valor_tributo);
    const notas = numero(l.qtd_notas);
    const tributo = texto(l.tributo).trim();
    const tipo = marca(l.tipo_tributo);
    total.receitaBrutaServico += receita; total.qtdNotas += notas; total.totalTributos += valor;
    const t = pega(porTributo, tributo, () => ({ tributo, retido: 0, proprio: 0, total: 0 }));
    if (tipo === 'RETIDO') t.retido += valor; else if (tipo === 'PROPRIO') t.proprio += valor;
    t.total += valor;
    const e = pega(porEmpresa, texto(l.cod_empresa), () => ({ codEmpresa: texto(l.cod_empresa), empresa: texto(l.empresa), receitaBrutaServico: 0, qtdNotas: 0, totalTributos: 0 }));
    e.receitaBrutaServico += receita; e.qtdNotas += notas; e.totalTributos += valor;
  }
  return {
    receitaBrutaServico: dinheiro(total.receitaBrutaServico), qtdNotas: dinheiro(total.qtdNotas), totalTributos: dinheiro(total.totalTributos),
    porTributo: [...porTributo.values()].map((t) => ({ tributo: t.tributo, retido: dinheiro(t.retido), proprio: dinheiro(t.proprio), total: dinheiro(t.total) }))
      .sort((a, b) => Math.abs(b.total) - Math.abs(a.total) || a.tributo.localeCompare(b.tributo, 'pt-BR')),
    porEmpresa: [...porEmpresa.values()].map((e) => ({ ...e, receitaBrutaServico: dinheiro(e.receitaBrutaServico), qtdNotas: dinheiro(e.qtdNotas), totalTributos: dinheiro(e.totalTributos) }))
      .sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR')),
  };
}

export function somarReconciliacao(linhas: Linha[]) {
  const t = { totalMovimentado: 0, totalDashboard: 0, totalExcluido: 0, qtdLancamentos: 0, qtdLancamentosDashboard: 0, qtdLancamentosExcluidos: 0 };
  const porMotivo = new Map<string, { motivo: string; entraNoDashboard: boolean; valor: number; qtdLancamentos: number }>();
  for (const l of linhas) {
    const valor = numero(l.valor);
    const qtd = numero(l.qtd_lancamentos);
    const entra = marca(l.entra_no_dashboard) === 'SIM';
    const motivo = texto(l.motivo);
    t.totalMovimentado += valor; t.qtdLancamentos += qtd;
    if (entra) { t.totalDashboard += valor; t.qtdLancamentosDashboard += qtd; } else { t.totalExcluido += valor; t.qtdLancamentosExcluidos += qtd; }
    const r = pega(porMotivo, `${entra ? 'SIM' : 'NAO'}\u0000${motivo}`, () => ({ motivo, entraNoDashboard: entra, valor: 0, qtdLancamentos: 0 }));
    r.valor += valor; r.qtdLancamentos += qtd;
  }
  return {
    totalMovimentado: dinheiro(t.totalMovimentado), totalDashboard: dinheiro(t.totalDashboard), totalExcluido: dinheiro(t.totalExcluido),
    qtdLancamentos: dinheiro(t.qtdLancamentos), qtdLancamentosDashboard: dinheiro(t.qtdLancamentosDashboard), qtdLancamentosExcluidos: dinheiro(t.qtdLancamentosExcluidos),
    porMotivo: [...porMotivo.values()].map((r) => ({ ...r, valor: dinheiro(r.valor), qtdLancamentos: dinheiro(r.qtdLancamentos) }))
      .sort((a, b) => (a.entraNoDashboard !== b.entraNoDashboard ? (a.entraNoDashboard ? -1 : 1) : a.motivo.localeCompare(b.motivo, 'pt-BR'))),
  };
}

const daEmpresa = (l: Linha, f: Filtros) => !f.codEmpresa || texto(l.cod_empresa) === f.codEmpresa;
const daObra = (l: Linha, f: Filtros) => !f.codObra || texto(l.cod_obra) === f.codObra;
const daClasse = (l: Linha, f: Filtros) => !f.classificacao || texto(l.classificacao) === f.classificacao;
const doCrt = (l: Linha, f: Filtros) => !f.crt || texto(l.crt) === f.crt;
const principal = (linhas: Linha[], f: Filtros) => linhas.filter((l) => daEmpresa(l, f) && daObra(l, f) && daClasse(l, f));

/** As opções de cada filtro: o que existe com os outros filtros aplicados (o próprio filtro é ignorado). */
function opcoesDosFiltros(c: { caixa: Linha[]; competencia: Linha[]; impostos: Linha[]; reconciliacao: Linha[] }, f: Filtros) {
  const sem = (chave: keyof Filtros) => ({ ...f, [chave]: null });
  const nucleo = (chave: keyof Filtros) => [...principal(c.caixa, sem(chave)), ...principal(c.competencia, sem(chave))].filter(operacional);
  const unicos = <T>(linhas: Linha[], campo: string, map: (l: Linha, cod: string) => T) => {
    const m = new Map<string, T>();
    for (const l of linhas) { const cod = texto(l[campo]); if (cod && !m.has(cod)) m.set(cod, map(l, cod)); }
    return [...m.values()];
  };
  const comparar = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
  const fe = sem('codEmpresa');
  const todasParaEmpresa = [...nucleo('codEmpresa'), ...c.impostos.filter((l) => doCrt(l, fe)), ...c.reconciliacao];
  return {
    empresas: unicos(todasParaEmpresa, 'cod_empresa', (l, cod) => ({ codEmpresa: cod, empresa: texto(l.empresa) })).sort((a, b) => comparar(a.empresa || a.codEmpresa, b.empresa || b.codEmpresa)),
    obras: unicos(nucleo('codObra'), 'cod_obra', (l, cod) => ({ codObra: cod, obra: texto(l.obra) })).sort((a, b) => comparar(a.obra || a.codObra, b.obra || b.codObra)),
    classificacoes: [...new Set(nucleo('classificacao').map((l) => texto(l.classificacao)).filter(Boolean))].sort(comparar),
    regimesTributarios: unicos(c.impostos.filter((l) => daEmpresa(l, f)), 'crt', (l, cod) => ({ crt: cod, regimeTributario: texto(l.regime_tributario) }))
      .sort((a, b) => comparar(a.regimeTributario || a.crt, b.regimeTributario || b.crt)),
  };
}

/** O Dashboard: as 4 consultas do período, com os filtros aplicados sobre as linhas. */
export function montarDashboard({ caixa, competencia, impostos, reconciliacao, dataInicio, dataFim, filtros, comContas = false }: {
  caixa: unknown; competencia: unknown; impostos: unknown; reconciliacao: unknown; dataInicio: string; dataFim: string; filtros: Filtros; comContas?: boolean;
}) {
  const c = { caixa: conferir(caixa, 'caixa'), competencia: conferir(competencia, 'competencia'), impostos: conferir(impostos, 'impostos'), reconciliacao: conferir(reconciliacao, 'reconciliacao') };
  const filtradas = {
    caixa: principal(c.caixa, filtros), competencia: principal(c.competencia, filtros),
    impostos: c.impostos.filter((l) => daEmpresa(l, filtros) && doCrt(l, filtros)), reconciliacao: c.reconciliacao.filter((l) => daEmpresa(l, filtros)),
  };
  const rc = regime(filtradas.caixa, comContas);
  const rp = regime(filtradas.competencia, comContas);
  const meses = mesesDoPeriodo(dataInicio, dataFim);
  const caixaResumo = fechar(rc.total);
  const competenciaResumo = fechar(rp.total);
  const obras = combinar(rp.obras, rc.obras, (x, k) => ({ codObra: x?.codObra ?? k, obra: x?.obra ?? '' }));
  const empresas = combinar(rp.empresas, rc.empresas, (x, k) => ({ codEmpresa: x?.codEmpresa ?? k, empresa: x?.empresa ?? '' }));
  return {
    periodo: { inicio: dataInicio, fim: dataFim },
    resumo: {
      competencia: competenciaResumo, caixa: caixaResumo,
      divergencia: { receita: dinheiro(caixaResumo.receita - competenciaResumo.receita), custos: dinheiro(caixaResumo.custos - competenciaResumo.custos), contribuicao: dinheiro(caixaResumo.contribuicao - competenciaResumo.contribuicao) },
    },
    obras,
    mensal: meses.map((anoMes) => ({ anoMes, competencia: fechar(rp.mensal.get(anoMes) ?? vazio()), caixa: fechar(rc.mensal.get(anoMes) ?? vazio()) })),
    empresas,
    classificacoes: { competencia: classificacoes(rp.classes, meses, comContas), caixa: classificacoes(rc.classes, meses, comContas) },
    tributos: somarTributos(filtradas.impostos),
    reconciliacao: somarReconciliacao(filtradas.reconciliacao),
    filtros: { aplicados: filtros, opcoes: opcoesDosFiltros(c, filtros), cobertura: COBERTURA_DOS_FILTROS },
    meta: {
      linhas: { caixa: c.caixa.length, competencia: c.competencia.length, impostos: c.impostos.length, reconciliacao: c.reconciliacao.length },
      linhasFiltradas: { caixa: filtradas.caixa.length, competencia: filtradas.competencia.length, impostos: filtradas.impostos.length, reconciliacao: filtradas.reconciliacao.length },
      obras: obras.length, empresas: empresas.length,
    },
    comContas,
  };
}

/** Histórico de uma obra em competência (query 74; só as linhas da obra contam): resumo, série mensal e classificações. */
export function montarHistorico({ competencia, codObra, dataInicio, dataFim, comContas = false }: { competencia: unknown; codObra: string; dataInicio: string; dataFim: string; comContas?: boolean }) {
  const linhas = conferir(competencia, 'competencia').filter((l) => texto(l.cod_obra) === codObra);
  const r = regime(linhas, comContas);
  const meses = mesesDoPeriodo(dataInicio, dataFim);
  return {
    codObra, obra: r.obras.get(codObra)?.obra ?? (linhas[0] ? texto(linhas[0].obra) : ''),
    periodo: { inicio: dataInicio, fim: dataFim },
    resumo: fechar(r.total),
    mensal: meses.map((anoMes) => ({ anoMes, ...fechar(r.mensal.get(anoMes) ?? vazio()) })),
    classificacoes: classificacoes(r.classes, meses, comContas),
    linhas: linhas.length,
  };
}
