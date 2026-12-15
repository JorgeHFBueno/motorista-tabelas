import {
  collection, doc, documentId, getCountFromServer, getDocFromServer as getDoc, getDocsFromServer as getDocs, limit, orderBy, query, where, type QueryConstraint,
} from 'firebase/firestore';
import { db } from '../../../firebase';
import '../cadastros/catalogosErp';
import type { ColunaRel, FiltroRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { hoje } from '../estoques/estoquesExemplo';
import { PARTES_INDICE_PESSOAS, type EntradaPessoa } from '../pessoas/pessoasRegras';
import { UFS } from '../pessoas/pessoasExemplo';
import type { ReciboConsulta } from './baixasRegras';
import type { MovimentoErp, Saldos } from './bancosRegras';
import type { LinhaExtratoErp } from './conciliacaoRegras';
import { somarRealizado } from './orcamentoErp';
import { MESES_ORCAMENTO, type LinhaOrcado } from './orcamentoRegras';
import type { Projecao } from './projecoesRegras';
import {
  analiseDespesasReceitas, anosDaDre, calcularDre, colunasDre, ratear, rotulosDaDre, valoresDoRealizado, type ItemDre, type LancamentoAnalise,
} from './dreRegras';
import {
  adiantamentosRelatorio, contasPagarReceber, fluxoDeCaixa, maisDias, orcadoRealizado, pagamentosRecebimentos, pendenciasConciliacao, saldosBancarios, saldosNoDia,
  temExtrato, tituloRel, type Contexto, type TituloRel,
} from './relatoriosFinanceiroRegras';
import { AVISO_TITULOS_REAL, type LinhaTitulo, type TituloErp } from './titulosRegras';

// Relatórios do Financeiro com dados reais (2026-12-15): as definições (filtros e colunas do ERP do Samuel e do Elevor) e a leitura de
// cada um, ao Gerar. As contas ficam em relatoriosFinanceiroRegras.ts, e as da DRE e da Análise de Despesas e Receitas (reais desde a
// tarde de 2026-12-15, com a estrutura da DRE do Elevor) em dreRegras.ts. Custo de cada um no Manuscript:
// 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp. As leituras daqui vão sempre ao servidor (getDocFromServer): o cache local pode ter só parte de
// uma coleção (a aba escondida sai da rede, src/firebase.ts), e relatório com número de cache incompleto é pior que um erro.

type Item = Record<string, string>;
const LIMITE = 5000;
const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'opcoes', catalogo: 'empresas', largura: 448 };
const CONTA: FiltroRel = { nome: 'conta', rotulo: 'Bancos/Caixa', tipo: 'opcoes', catalogo: 'contas-bancarias', largura: 298 };

const textos = (itens: unknown): Item[] => (Array.isArray(itens) ? itens : []).filter((i) => i && typeof i === 'object')
  .map((i: Record<string, unknown>) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')])));
const lerCatalogo = async (nome: string) => textos((await getDoc(doc(db, 'erp-catalogos', nome))).get('itens'));
const porCodigo = (itens: Item[]) => new Map(itens.map((i) => [i.codigo, i]));

/** Os catálogos e o índice de pessoas que os relatórios usam (5 leituras). */
async function contexto(): Promise<Contexto> {
  const [empresas, contas, tiposDoc, ...partes] = await Promise.all([
    lerCatalogo('empresas'), lerCatalogo('contas-bancarias'), lerCatalogo('tipos-documento'),
    ...Array.from({ length: PARTES_INDICE_PESSOAS }, (_, n) => getDoc(doc(db, 'erp-indices', `pessoas-${n}`))),
  ]) as [Item[], Item[], Item[], ...Array<{ get: (c: string) => unknown }>];
  const pessoas = new Map<string, { nome: string; uf: string; cidade: string }>();
  for (const p of partes) for (const e of (p.get('itens') ?? []) as EntradaPessoa[]) pessoas.set(e.codigo, { nome: e.nome, uf: e.uf, cidade: e.cidade });
  return { empresas: porCodigo(empresas), contas: porCodigo(contas), tiposDoc: porCodigo(tiposDoc), pessoas };
}

/** Os títulos em aberto, pela lista pronta (2 leituras). */
async function titulosAbertos(tipos: Array<'P' | 'R'>): Promise<TituloRel[]> {
  const docs = await Promise.all(tipos.map((t) => getDoc(doc(db, 'erp-indices', `titulos-abertos-${t}`))));
  return docs.flatMap((d, k) => ((d.get('itens') ?? []) as Omit<LinhaTitulo, 'tipo'>[]).map((l) => ({ ...l, tipo: tipos[k], cancelado: false })));
}
/** Os recibos do período, os mais novos primeiro (até 1.000), como a Consulta de Recibos. */
const recibosDoPeriodo = async (de: string, ate: string) => (await getDocs(query(collection(db, 'erp-recibos'), where('data', '>=', de), where('data', '<=', ate),
  orderBy('data', 'desc'), limit(1000)))).docs.map((d) => d.data() as ReciboConsulta);
/** Os títulos das situações de adiantamento (tipo 99; até 3.000, o Elevor tem cerca de 400). */
const adiantamentos = async (situacoes: string[]) => (situacoes.length
  ? (await getDocs(query(collection(db, 'erp-titulos'), where('situacao', 'in', situacoes.slice(0, 10)), limit(3000)))).docs.map((d) => d.data() as TituloErp) : []);
const lerTitulos = async (restricoes: QueryConstraint[]) => (await getDocs(query(collection(db, 'erp-titulos'), ...restricoes, limit(LIMITE)))).docs.map((d) => d.data() as TituloErp);

/** Os títulos do Contas a Pagar/Receber: os abertos de hoje pela lista pronta; os outros pelo período (os baixados no período pelos recibos). */
async function titulosDoRelatorio(f: Valores): Promise<{ titulos: TituloRel[]; aviso?: string }> {
  const tipos: Array<'P' | 'R'> = f.tipo === 'A' ? ['P', 'R'] : [f.tipo as 'P' | 'R'];
  if (f.titulos === 'abertos' && !f.basePosicao && f.periodo !== 'baixa') return { titulos: await titulosAbertos(tipos) };
  const de = f.de || '0000-01-01', ate = f.ate || '9999-12-31';
  let lidos: TituloErp[];
  if (f.periodo === 'baixa') {
    const recibos = await recibosDoPeriodo(de, ate);
    const codigos = [...new Set(recibos.flatMap((r) => r.titulos))];
    const partes = await Promise.all(Array.from({ length: Math.ceil(codigos.length / 30) }, (_, k) =>
      getDocs(query(collection(db, 'erp-titulos'), where(documentId(), 'in', codigos.slice(k * 30, k * 30 + 30))))));
    lidos = partes.flatMap((p) => p.docs.map((d) => d.data() as TituloErp));
    if (recibos.length >= 1000) return { titulos: lidos.map(tituloRel), aviso: 'Lidos os 1.000 recibos mais novos do período; diminua o período para ver os outros.' };
  } else if (f.periodo === 'programacao') {
    // "Programadas Em": a programação, ou o vencimento de quem não tem programação.
    const [porProgramacao, porVencimento] = await Promise.all([
      lerTitulos([where('programacao', '>=', de), where('programacao', '<=', ate)]),
      Promise.all(tipos.map((t) => lerTitulos([where('tipo', '==', t), where('vencimento', '>=', de), where('vencimento', '<=', ate), orderBy('vencimento')]))),
    ]);
    lidos = [...porProgramacao, ...porVencimento.flat().filter((t) => !t.programacao)];
  } else {
    const campo = f.periodo === 'emissao' ? 'emissao' : 'vencimento';
    lidos = (await Promise.all(tipos.map((t) => lerTitulos([where('tipo', '==', t), where(campo, '>=', de), where(campo, '<=', ate), orderBy(campo)])))).flat();
  }
  const aviso = lidos.length >= LIMITE ? `A leitura parou em ${LIMITE.toLocaleString('pt-BR')} títulos; diminua o período.` : undefined;
  return { titulos: lidos.map(tituloRel), aviso };
}

/** O saldo de cada conta no fim do dia: os saldos mês a mês (1 leitura por conta) e os lançamentos do mês até o dia. */
async function saldosEm(dia: string): Promise<Record<string, number>> {
  const [saldos, movs] = await Promise.all([
    getDocs(collection(db, 'erp-saldos')),
    getDocs(query(collection(db, 'erp-movimentos'), where('data', '>=', `${dia.slice(0, 7)}-01`), where('data', '<=', dia))),
  ]);
  const porConta: Record<string, Saldos> = Object.fromEntries(saldos.docs.map((d) => [d.id, (d.get('meses') ?? {}) as Saldos]));
  return saldosNoDia(porConta, movs.docs.map((d) => d.data() as MovimentoErp), dia);
}

/** O que falta conciliar hoje em cada conta com extrato, contado no servidor (uma leitura a cada mil). */
async function pendentesPorConta(contas: Item[]): Promise<Record<string, { lancamentos: number; extrato: number }>> {
  const contar = async (colecao: string, ...r: QueryConstraint[]) => (await getCountFromServer(query(collection(db, colecao), ...r))).data().count;
  const comExtrato = contas.filter((c) => temExtrato(c));
  const r = await Promise.all(comExtrato.map(async (c) => {
    const [semConciliar, iniciais, extrato] = await Promise.all([
      contar('erp-movimentos', where('conta', '==', c.codigo), where('conciliacao', '==', null)),
      contar('erp-movimentos', where('conta', '==', c.codigo), where('saldoInicial', '==', true)),
      contar('erp-extratos', where('conta', '==', c.codigo), where('conciliacao', '==', null), where('ignorado', '==', false)),
    ]);
    return [c.codigo, { lancamentos: Math.max(0, semConciliar - iniciais), extrato }] as const;
  }));
  return Object.fromEntries(r);
}

/** As linhas do extrato e os lançamentos do período (de uma conta, ou de todas). */
async function doPeriodo<T>(colecao: string, f: Valores): Promise<T[]> {
  const r: QueryConstraint[] = [...(f.conta ? [where('conta', '==', f.conta)] : []), where('data', '>=', f.de || '0000-01-01'), where('data', '<=', f.ate || '9999-12-31'), limit(LIMITE)];
  return (await getDocs(query(collection(db, colecao), ...r))).docs.map((d) => d.data() as T);
}

/** O realizado de cada ano (erp-indices/realizado-{ano}, 1 leitura por ano); o ano que ainda não tem é somado agora (erpOrcamentoRealizado). */
async function realizadoDosAnos(anos: number[]): Promise<{ porAno: Record<number, Record<string, number>>; calculadoEm?: Date }> {
  const porAno: Record<number, Record<string, number>> = {};
  let calculadoEm: Date | undefined;
  await Promise.all(anos.map(async (ano) => {
    const ler = () => getDoc(doc(db, 'erp-indices', `realizado-${ano}`));
    let d = await ler();
    if (!d.exists()) { await somarRealizado(ano); d = await ler(); }
    porAno[ano] = (d.get('valores') ?? {}) as Record<string, number>;
    const em = d.get('calculadoEm')?.toDate?.() as Date | undefined;
    if (em && (!calculadoEm || em < calculadoEm)) calculadoEm = em;
  }));
  return { porAno, calculadoEm };
}

/** Os valores da Análise de Despesas e Receitas: o realizado (lançamentos no banco, ou títulos pela emissão) e o projetado (o saldo dos
 *  títulos e as projeções pendentes, pelo vencimento), cada um com o rateio do plano. */
async function lancamentosDaAnalise(f: Valores): Promise<{ lancamentos: LancamentoAnalise[]; aviso?: string }> {
  const de = f.de || '0000-01-01', ate = f.ate || '9999-12-31';
  const daEmpresa = (e: string) => !f.empresa || e === f.empresa;
  const r: LancamentoAnalise[] = [];
  let cheio = false;
  if (f.analise !== 'projetado' && f.regime !== 'competencia') {
    const movs = await doPeriodo<MovimentoErp>('erp-movimentos', { de, ate });
    cheio ||= movs.length >= LIMITE;
    for (const m of movs) {
      if (!daEmpresa(m.empresa) || m.saldoInicial || m.origem?.tipo === 'transferencia') continue;
      for (const l of m.rateio ?? []) r.push({ plano: l.plano, centro: l.centro ?? '', subcentro: l.subcentro ?? '', pessoa: m.nomePessoa || m.pessoa || '', valor: (m.natureza === 'E' ? 1 : -1) * l.valor });
    }
  }
  const porTitulos = async (campo: 'emissao' | 'vencimento') => (await Promise.all((['P', 'R'] as const).map((t) =>
    lerTitulos([where('tipo', '==', t), where(campo, '>=', de), where(campo, '<=', ate), orderBy(campo)])))).flat();
  if (f.analise !== 'projetado' && f.regime === 'competencia') {
    const titulos = await porTitulos('emissao');
    cheio ||= titulos.length >= LIMITE;
    for (const t of titulos) {
      if (t.cancelamento || !daEmpresa(t.empresa)) continue;
      for (const l of t.rateio) r.push({ plano: l.plano, centro: l.centro, subcentro: l.subcentro ?? '', pessoa: t.nomePessoa || t.pessoa, valor: (t.tipo === 'R' ? 1 : -1) * l.valor });
    }
  }
  if (f.analise !== 'realizado') {
    const [titulos, projecoes, c] = await Promise.all([porTitulos('vencimento'), lerCatalogo('projecoes'), contexto()]);
    cheio ||= titulos.length >= LIMITE;
    for (const t of titulos) {
      if (t.cancelamento || !(t.saldo > 0.005) || !daEmpresa(t.empresa)) continue;
      for (const l of ratear(t.saldo, t.rateio)) r.push({ ...l, pessoa: t.nomePessoa || t.pessoa, valor: (t.tipo === 'R' ? 1 : -1) * l.valor });
    }
    for (const x of projecoes as unknown as Projecao[]) {
      if (x.titulo || x.movimento || x.vencimento < de || x.vencimento > ate || !daEmpresa(x.empresa)) continue;
      r.push({ plano: x.plano, centro: x.centro, subcentro: '', pessoa: c.pessoas.get(x.pessoa)?.nome ?? x.pessoa, valor: (x.tipo === 'R' ? 1 : -1) * Number(x.valor) });
    }
  }
  return { lancamentos: r, aviso: cheio ? `Uma das leituras parou em ${LIMITE.toLocaleString('pt-BR')} documentos; diminua o período.` : undefined };
}

const COLUNAS_TITULO = (so: (...a: string[]) => (f: Valores) => boolean): ColunaRel[] => [
  { nome: 'pessoa', rotulo: 'Cliente/Fornecedor', soSe: so('vencimento', 'emissao', 'sintetica') },
  { nome: 'mes', rotulo: 'Mês', soSe: so('mensal') },
  { nome: 'tipoTitulo', rotulo: 'Tipo', soSe: so('totais') },
  { nome: 'resumo', rotulo: 'Situação', soSe: so('totais') },
  { nome: 'titulo', rotulo: 'Título', link: (l) => `/erp/titulos/${l.id}`, soSe: so('cliente', 'vencimento', 'emissao') },
  { nome: 'empresa', rotulo: 'Emp.', soSe: so('cliente', 'vencimento', 'emissao') },
  { nome: 'tipoDoc', rotulo: 'Doc.', soSe: so('cliente', 'vencimento', 'emissao') },
  { nome: 'emissao', rotulo: 'Emissão', tipo: 'data' as const, soSe: so('cliente', 'vencimento') },
  { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data' as const, soSe: so('cliente', 'emissao') },
  { nome: 'dias', rotulo: 'Dias', tipo: 'inteiro' as const, soSe: so('cliente', 'vencimento', 'emissao') },
  { nome: 'qtde', rotulo: 'Qtde', tipo: 'inteiro' as const, total: true, soSe: so('sintetica', 'mensal', 'totais') },
  { nome: 'valor', rotulo: 'Valor', tipo: 'moeda' as const, total: true },
  { nome: 'saldo', rotulo: 'Saldo', tipo: 'moeda' as const, total: true },
  { nome: 'juros', rotulo: 'Juros', tipo: 'moeda' as const, total: true },
  { nome: 'multa', rotulo: 'Multa', tipo: 'moeda' as const, total: true },
  { nome: 'descontos', rotulo: 'Descontos', tipo: 'moeda' as const, total: true },
  { nome: 'corrigido', rotulo: 'Total Corrigido', tipo: 'moeda' as const, total: true },
];
const so = (...analises: string[]) => (f: Valores) => analises.includes(f.analise);

const REAIS: RelatorioDef[] = [
  {
    id: 'contas-pagar-receber', titulo: 'Relatórios de Contas a Pagar/Receber', elevor: 'FN_Relatorios', aviso: AVISO_TITULOS_REAL,
    ajuda: 'Como o relatório do Elevor: escolha a data do período (vencimento, emissão, baixa ou programação) e a análise. "Abertos" sem Data Base (Posição) usa a lista dos abertos de hoje (o período filtra por ela). Com "Data Base (Posição)" o saldo é o que estava em aberto naquela data. Taxa (% ao mês), Multa, Desc Antec. (% ao mês) e Desc Pont. (%) calculam o valor corrigido até a "Data Base (Juros)".',
    filtros: [
      EMPRESA,
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'P', obrigatorio: true, opcoes: ops(['P', 'Pagar'], ['R', 'Receber'], ['A', 'Ambos']) },
      { nome: 'periodo', rotulo: 'Período', tipo: 'opcoes', padrao: 'vencimento', obrigatorio: true, largura: 167, par: 'de',
        opcoes: ops(['vencimento', 'Vencidas Em:'], ['emissao', 'Emitidas Em:'], ['baixa', 'Baixadas Em:'], ['programacao', 'Programadas Em:']) },
      { nome: 'de', rotulo: '', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
      { nome: 'analise', rotulo: 'Análise', tipo: 'opcoes', padrao: 'cliente', obrigatorio: true, radio: true,
        opcoes: ops(['cliente', 'Cliente'], ['vencimento', 'Vencimento'], ['emissao', 'Emissão'], ['sintetica', 'Sintética'], ['mensal', 'Valor Mensal'], ['totais', 'Totalizadores e Resumos']) },
      { nome: 'titulos', rotulo: 'Títulos', tipo: 'opcoes', padrao: 'abertos', obrigatorio: true, opcoes: ops(['geral', 'Geral'], ['abertos', 'Abertos']) },
      { nome: 'pessoa', rotulo: 'Cliente (código)', tipo: 'texto', largura: 85 },
      { nome: 'uf', rotulo: 'Estado - Cidade', tipo: 'opcoes', opcoes: UFS.map((u) => ({ valor: u, rotulo: u })), largura: 72, par: 'cidade' },
      { nome: 'cidade', rotulo: '', tipo: 'texto', largura: 368 },
      { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', catalogo: 'situacoes-titulo', largura: 448 },
      { nome: 'banco', rotulo: 'Banco', tipo: 'opcoes', catalogo: 'contas-bancarias', largura: 298 },
      { nome: 'taxa', rotulo: 'Taxa', tipo: 'texto', largura: 70, par: 'multa' },
      { nome: 'multa', rotulo: 'Multa:', tipo: 'texto', largura: 70, par: 'descAntec' },
      { nome: 'descAntec', rotulo: 'Desc Antec.:', tipo: 'texto', largura: 70, par: 'descPont' },
      { nome: 'descPont', rotulo: 'Desc Pont.:', tipo: 'texto', largura: 70 },
      { nome: 'baseJuros', rotulo: 'Data Base (Juros)', tipo: 'data', padrao: 'hoje', par: 'basePosicao' },
      { nome: 'basePosicao', rotulo: 'Data Base (Posição):', tipo: 'data' },
      { nome: 'plano', rotulo: 'Plano de contas', tipo: 'opcoes', catalogo: 'plano-contas', filtroCatalogo: (i) => i.analitica === '1', largura: 448, mais: true },
      { nome: 'centro', rotulo: 'Centro de custo', tipo: 'opcoes', catalogo: 'centros-custo', largura: 348, mais: true },
      { nome: 'numero', rotulo: 'Número', tipo: 'texto', largura: 85, mais: true },
    ],
    quebra: (f) => (['cliente', 'vencimento', 'emissao'].includes(f.analise) ? 'grupo' : undefined),
    colunas: COLUNAS_TITULO(so),
    carregar: async (f) => {
      const [c, { titulos, aviso }] = await Promise.all([contexto(), titulosDoRelatorio(f)]);
      return { linhas: contasPagarReceber(f, titulos, c, hoje()), aviso };
    },
  },
  {
    id: 'pagamentos-recebimentos', titulo: 'Pagamentos e Recebimentos do Período', elevor: 'FN_Relatorios (Baixadas Em)', aviso: AVISO_TITULOS_REAL,
    ajuda: 'As baixas (pagamentos e recebimentos) do período, pela data do recibo, com o principal, juros, multa, desconto e o valor pago ou recebido, agrupadas por conta, cliente/fornecedor ou dia. Lê até os 1.000 recibos mais novos do período.',
    filtros: [
      EMPRESA,
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'P', opcoes: ops(['P', 'Pagar'], ['R', 'Receber']) },
      { nome: 'de', rotulo: 'Baixa', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
      CONTA,
      { nome: 'pessoa', rotulo: 'Cliente/Fornecedor (código)', tipo: 'texto', largura: 85 },
      { nome: 'quebra', rotulo: 'Quebra por', tipo: 'opcoes', padrao: 'conta', obrigatorio: true, opcoes: ops(['conta', 'Conta'], ['pessoa', 'Cliente/Fornecedor'], ['dia', 'Dia']) },
    ],
    quebra: 'grupo',
    colunas: [
      { nome: 'data', rotulo: 'Data', tipo: 'data' }, { nome: 'recibo', rotulo: 'Recibo', tipo: 'inteiro', link: (l) => `/erp/recibos/${l.recibo}` },
      { nome: 'pessoa', rotulo: 'Cliente/Fornecedor' }, { nome: 'titulo', rotulo: 'Título', link: (l) => `/erp/titulos/${l.tituloId}` },
      { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data' },
      { nome: 'valor', rotulo: 'Principal', tipo: 'moeda', total: true }, { nome: 'juros', rotulo: 'Juros', tipo: 'moeda', total: true },
      { nome: 'multa', rotulo: 'Multa', tipo: 'moeda', total: true }, { nome: 'desconto', rotulo: 'Desconto', tipo: 'moeda', total: true },
      { nome: 'pago', rotulo: 'Pago/Recebido', tipo: 'moeda', total: true },
    ],
    carregar: async (f) => {
      const [c, recibos] = await Promise.all([contexto(), recibosDoPeriodo(f.de || '0000-01-01', f.ate || '9999-12-31')]);
      return { linhas: pagamentosRecebimentos(f, recibos, c), aviso: recibos.length >= 1000 ? 'Lidos os 1.000 recibos mais novos do período; diminua o período para ver os outros.' : undefined };
    },
  },
  {
    id: 'fluxo-caixa', titulo: 'Relatório de Fluxo de Caixa', elevor: 'RL_FluxoCaixa', aviso: AVISO_TITULOS_REAL,
    ajuda: 'Saldo nos bancos na véspera + o que falta receber − o que falta pagar (os títulos em aberto, pela programação ou vencimento). Atrasados entram na primeira linha. Projeção Pagamentos/Recebimentos: valor estimado somado em cada período. As projeções pendentes (Projeções Fluxo de Caixa) entram nas colunas de projeção.',
    filtros: [
      EMPRESA,
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'hoje', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'mais_30' },
      { nome: 'agrupar', rotulo: 'Tipo Período', tipo: 'opcoes', padrao: 'dia', obrigatorio: true, opcoes: ops(['dia', 'Diário'], ['semana', 'Semanal'], ['quinzena', 'Quinzenal'], ['mes', 'Mensal']) },
      { nome: 'resumoBancos', rotulo: 'Resumo Bancos', tipo: 'caixa' },
      { nome: 'projPag', rotulo: 'Projeção Pagamentos', tipo: 'texto', largura: 100 },
      { nome: 'projRec', rotulo: 'Projeção Recebimentos', tipo: 'texto', largura: 100 },
      { nome: 'projecoes', rotulo: 'Incluir as projeções cadastradas', tipo: 'caixa', padrao: 'true', mais: true },
    ],
    colunas: [
      { nome: 'periodo', rotulo: 'Período' }, { nome: 'recebimentos', rotulo: 'A receber', tipo: 'moeda', total: true },
      { nome: 'pagamentos', rotulo: 'A pagar', tipo: 'moeda', total: true }, { nome: 'projReceber', rotulo: 'Projeção receber', tipo: 'moeda', total: true },
      { nome: 'projPagar', rotulo: 'Projeção pagar', tipo: 'moeda', total: true }, { nome: 'saldoPeriodo', rotulo: 'Saldo do período', tipo: 'moeda', total: true },
      { nome: 'saldoAcumulado', rotulo: 'Saldo acumulado', tipo: 'moeda' },
    ],
    carregar: async (f) => {
      const de = f.de || hoje();
      const [abertos, contas, saldoVespera, projecoes] = await Promise.all([
        titulosAbertos(['P', 'R']), lerCatalogo('contas-bancarias'), saldosEm(maisDias(de, -1)), lerCatalogo('projecoes'),
      ]);
      return { linhas: fluxoDeCaixa(f, { abertos, contas, saldoVespera, projecoes: projecoes as unknown as Projecao[] }, hoje()) };
    },
  },
  {
    id: 'orcado-realizado', titulo: 'Orçado × Realizado', elevor: 'FN_Orcamento', aviso: AVISO_TITULOS_REAL,
    ajuda: 'O Orçamento Financeiro (Financeiro > Orçamento) contra o realizado pelo regime de caixa (os lançamentos no banco). Valores em módulo (despesa positiva). Mês: um mês ou o ano todo. O realizado é o somado no Orçamento; quando o ano ainda não tem, é somado agora.',
    filtros: [
      EMPRESA,
      { nome: 'ano', rotulo: 'Ano', tipo: 'inteiro', padrao: hoje().slice(0, 4), obrigatorio: true, largura: 80 },
      { nome: 'mes', rotulo: 'Mês', tipo: 'opcoes', obrigatorio: true, padrao: '', largura: 120,
        opcoes: [{ valor: '', rotulo: 'Ano todo' }, ...MESES_ORCAMENTO.map((n, i) => ({ valor: String(i + 1), rotulo: n }))] },
    ],
    colunas: [
      { nome: 'conta', rotulo: 'Conta' }, { nome: 'orcado', rotulo: 'Orçado', tipo: 'moeda', total: true },
      { nome: 'realizado', rotulo: 'Realizado', tipo: 'moeda', total: true }, { nome: 'diferenca', rotulo: 'Diferença', tipo: 'moeda', total: true },
      { nome: 'percentual', rotulo: '% realizado', tipo: 'percentual' },
    ],
    carregar: async (f) => {
      const ano = Number(f.ano);
      if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) return { linhas: [], aviso: 'Informe o ano (2000 a 2100).' };
      const ler = () => getDoc(doc(db, 'erp-indices', `realizado-${ano}`));
      let real = await ler();
      if (!real.exists()) { await somarRealizado(ano); real = await ler(); }
      const [planos, orcado] = await Promise.all([lerCatalogo('plano-contas'), getDoc(doc(db, 'erp-orcamento', String(ano)))]);
      const em = real.get('calculadoEm')?.toDate?.() as Date | undefined;
      return {
        linhas: orcadoRealizado(f, planos, (orcado.get('itens') ?? []) as LinhaOrcado[], (real.get('valores') ?? {}) as Record<string, number>),
        aviso: em ? `Realizado somado em ${em.toLocaleString('pt-BR')} (atualize no Orçamento Financeiro).` : undefined,
      };
    },
  },
  {
    id: 'saldos-bancarios', titulo: 'Saldos de Bancos/Caixa', elevor: 'FN_Bancos (Saldos)', aviso: AVISO_TITULOS_REAL,
    ajuda: 'O saldo de cada conta no fim do dia e, nas contas com extrato (corrente e aplicação), o que falta conciliar hoje no ERP e no extrato do banco.',
    filtros: [EMPRESA, { nome: 'data', rotulo: 'Saldo em', tipo: 'data', padrao: 'hoje', obrigatorio: true }],
    colunas: [
      { nome: 'conta', rotulo: 'Conta' }, { nome: 'tipo', rotulo: 'Tipo' }, { nome: 'empresa', rotulo: 'Empresa' },
      { nome: 'saldo', rotulo: 'Saldo', tipo: 'moeda', total: true }, { nome: 'a_conciliar', rotulo: 'Lançamentos a conciliar (hoje)', tipo: 'inteiro' },
      { nome: 'extrato_pendente', rotulo: 'Linhas do extrato a conciliar (hoje)', tipo: 'inteiro' },
    ],
    carregar: async (f) => {
      const [c, contas, saldo] = await Promise.all([contexto(), lerCatalogo('contas-bancarias'), saldosEm(f.data || hoje())]);
      const daEmpresa = contas.filter((x) => !f.empresa || x.empresa === f.empresa);
      return { linhas: saldosBancarios(f, contas, saldo, await pendentesPorConta(daEmpresa), c) };
    },
  },
  {
    id: 'pendencias-conciliacao', titulo: 'Pendências de Conciliação', elevor: 'FN_ConciliacaoBancaria', aviso: AVISO_TITULOS_REAL,
    ajuda: 'Linhas do extrato sem lançamento no ERP (fora as ignoradas) e lançamentos do ERP que não estão conciliados (fora o saldo inicial), nas contas com extrato.',
    filtros: [
      { nome: 'conta', rotulo: 'Conta', tipo: 'opcoes', catalogo: 'contas-bancarias', filtroCatalogo: (i) => i.tipo === 'B' || i.tipo === 'A', largura: 491 },
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'hoje' },
    ],
    quebra: 'conta',
    colunas: [
      { nome: 'conta', rotulo: 'Conta' }, { nome: 'lado', rotulo: 'Onde está' }, { nome: 'data', rotulo: 'Data', tipo: 'data' }, { nome: 'historico', rotulo: 'Histórico' },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true },
    ],
    carregar: async (f) => {
      const [c, extratos, movimentos] = await Promise.all([contexto(), doPeriodo<LinhaExtratoErp>('erp-extratos', f), doPeriodo<MovimentoErp>('erp-movimentos', f)]);
      const aviso = extratos.length >= LIMITE || movimentos.length >= LIMITE ? `A leitura parou em ${LIMITE.toLocaleString('pt-BR')} linhas; diminua o período.` : undefined;
      return { linhas: pendenciasConciliacao(f, extratos, movimentos, c), aviso };
    },
  },
  {
    id: 'adiantamentos', titulo: 'Consulta de Adiantamentos/Empréstimos', elevor: 'FN_AdiantamentosConsulta', aviso: AVISO_TITULOS_REAL,
    ajuda: 'Títulos com situação de adiantamento (Crédito/Adiantamento), pela emissão.',
    filtros: [
      EMPRESA,
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'A', obrigatorio: true,
        opcoes: ops(['P', 'Pagar(Adiantamento Recebido)'], ['R', 'Receber(Adiantamento Concedido)'], ['A', 'Ambos']) },
      { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', padrao: 'abertos', obrigatorio: true, opcoes: ops(['abertos', 'Abertos'], ['cancelados', 'Cancelados'], ['ambos', 'Ambos']) },
    ],
    colunas: [
      { nome: 'tipo', rotulo: 'Tipo' }, { nome: 'pessoa', rotulo: 'Cliente/Fornecedor' }, { nome: 'titulo', rotulo: 'Título', link: (l) => `/erp/titulos/${l.id}` },
      { nome: 'emissao', rotulo: 'Emissão', tipo: 'data' }, { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true }, { nome: 'saldo', rotulo: 'Saldo', tipo: 'moeda', total: true },
    ],
    carregar: async (f) => {
      const situacoes = (await lerCatalogo('situacoes-titulo')).filter((s) => s.tipo === '99').map((s) => s.codigo);
      return { linhas: adiantamentosRelatorio(f, await adiantamentos(situacoes)) };
    },
  },
  {
    id: 'dre', titulo: 'DRE Financeiro', elevor: 'RL_DREFinanceiro.aspx', aviso: AVISO_TITULOS_REAL,
    ajuda: 'A DRE com a estrutura do Elevor (cada linha soma contas do plano, com as analíticas abaixo delas, ou outras linhas), pelo regime de caixa: o realizado somado no Orçamento Financeiro, mês a mês, a partir dos lançamentos no banco (transferências não entram). O período vale em meses inteiros. Linha "(-)": o que saiu aparece positivo e a linha que a usa tira. CMV - Composição fica zero: o custo das vendas ainda não existe no ERP. Por Mês mostra até 12 meses; Por Ano, até 5; Comparativo põe o mesmo período do ano anterior ao lado.',
    filtros: [
      EMPRESA,
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes', par: 'sem_lancamento' },
      { nome: 'sem_lancamento', rotulo: 'Mostrar Contas sem Lançamento', tipo: 'caixa' },
      { nome: 'centro', rotulo: 'Centro de Custo', tipo: 'opcoes', catalogo: 'centros-custo', largura: 448 },
      { nome: 'agrupamento', rotulo: 'Agrupamento', tipo: 'opcoes', padrao: 'mes', obrigatorio: true, opcoes: ops(['periodo', 'Período'], ['mes', 'Por Mês'], ['ano', 'Por Ano'], ['comparativo', 'Comparativo']) },
    ],
    rotulos: rotulosDaDre,
    colunas: [
      { nome: 'linha', rotulo: 'Conta' },
      ...Array.from({ length: 12 }, (_, i) => ({ nome: `m${i + 1}`, rotulo: `mês ${i + 1}`, tipo: 'moeda' as const, soSe: (f: Valores) => f.agrupamento === 'mes' })),
      ...Array.from({ length: 5 }, (_, i) => ({ nome: `a${i + 1}`, rotulo: `ano ${i + 1}`, tipo: 'moeda' as const, soSe: (f: Valores) => f.agrupamento === 'ano' })),
      { nome: 'anterior', rotulo: 'Ano anterior', tipo: 'moeda', soSe: (f) => f.agrupamento === 'comparativo' },
      { nome: 'total', rotulo: 'Total', tipo: 'moeda' },
      { nome: 'variacao', rotulo: 'Variação %', tipo: 'percentual', soSe: (f) => f.agrupamento === 'comparativo' },
    ],
    carregar: async (f) => {
      if (!f.de || !f.ate || f.de > f.ate) return { linhas: [], aviso: 'Informe o período.' };
      const anos = anosDaDre(f);
      if (anos.length > 6) return { linhas: [], aviso: 'O período pode ter até 5 anos.' };
      const [estrutura, planos, real] = await Promise.all([
        getDoc(doc(db, 'erp-catalogos', 'dre-financeiro')), lerCatalogo('plano-contas'), realizadoDosAnos(anos),
      ]);
      const itens = (estrutura.get('itens') ?? []) as ItemDre[];
      if (!itens.length) return { linhas: [], aviso: 'A estrutura da DRE (erp-catalogos/dre-financeiro) ainda não foi importada.' };
      const linhas = calcularDre(itens, planos, valoresDoRealizado(real.porAno, f.empresa ?? '', f.centro ?? ''), colunasDre(f), f.sem_lancamento === 'true');
      return { linhas, aviso: real.calculadoEm ? `Realizado somado em ${real.calculadoEm.toLocaleString('pt-BR')} (atualize no Orçamento Financeiro).` : undefined };
    },
  },
  {
    id: 'analise-despesas-receitas', titulo: 'Análise de Despesas e Receitas', elevor: 'GR_AnaliseDespesasReceitas.aspx', aviso: AVISO_TITULOS_REAL,
    ajuda: 'Realizado = os lançamentos no banco com plano de contas (caixa; transferências não entram) ou os títulos pela emissão (competência). Projetado = o saldo dos títulos em aberto e as projeções pendentes, pelo vencimento. Sintética junta pela conta do 3º grau do plano (ex.: 3.3.1). As contas marcadas "Não Listar no Relatório Analise Despesas/Receitas" ficam fora. As caixas de Tipo Despesa/Receita do Elevor ficaram fora: o nome de cada código do plano ainda não foi conferido.',
    filtros: [
      EMPRESA,
      { nome: 'plano', rotulo: 'Plano Contas', tipo: 'opcoes', catalogo: 'plano-contas', largura: 448 },
      { nome: 'centro', rotulo: 'Centros de Custo', tipo: 'opcoes', catalogo: 'centros-custo', largura: 448 },
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'hoje' },
      { nome: 'analise', rotulo: 'Análise', tipo: 'opcoes', padrao: 'realizado', obrigatorio: true, opcoes: ops(['projetado', 'Projetado'], ['realizado', 'Realizado'], ['ambas', 'Ambas']) },
      { nome: 'tipo_analise', rotulo: 'Tipo Analise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
      { nome: 'regime', rotulo: 'Regime', tipo: 'opcoes', padrao: 'caixa', obrigatorio: true, opcoes: ops(['caixa', 'Caixa'], ['competencia', 'Competência']) },
      { nome: 'tipo_conta', rotulo: 'Tipo Conta', tipo: 'opcoes', padrao: 'ambas', obrigatorio: true, opcoes: ops(['despesas', 'Despesas'], ['receitas', 'Receitas'], ['ambas', 'Ambas']) },
      { nome: 'agrupar_subcentros', rotulo: 'Agrupar por Sub Centro de Custos', tipo: 'caixa' },
      { nome: 'por', rotulo: 'Agrupar por', tipo: 'opcoes', mais: true, opcoes: ops(['conta', 'Plano de contas'], ['centro', 'Centro de custo'], ['pessoa', 'Cliente/Fornecedor']) },
    ],
    colunas: [
      { nome: 'item', rotulo: 'Item' }, { nome: 'receitas', rotulo: 'Receitas', tipo: 'moeda', total: true }, { nome: 'despesas', rotulo: 'Despesas', tipo: 'moeda', total: true },
      { nome: 'resultado', rotulo: 'Resultado', tipo: 'moeda', total: true }, { nome: 'participacao', rotulo: '% das despesas', tipo: 'percentual' },
    ],
    carregar: async (f) => {
      const [{ lancamentos, aviso }, planos, centros, subcentros] = await Promise.all([
        lancamentosDaAnalise(f), lerCatalogo('plano-contas'), lerCatalogo('centros-custo'), lerCatalogo('subcentros-custo'),
      ]);
      return { linhas: analiseDespesasReceitas(f, lancamentos, planos, porCodigo(centros), porCodigo(subcentros)), aviso };
    },
  },
];

/** Os relatórios do Financeiro, todos com dados reais. */
export const RELATORIOS_FINANCEIRO: RelatorioDef[] = REAIS;
export const relatorioFinanceiro = (id: string | undefined) => RELATORIOS_FINANCEIRO.find((r) => r.id === id) ?? null;
