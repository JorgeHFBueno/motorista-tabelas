import { collection, doc, getDocFromServer as getDoc, getDocsFromServer as getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../../firebase';
import type { FiltroRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { anosDaDre, calcularDre, colunasDre, rotulosDaDre, type ItemDre } from '../financeiro/dreRegras';
import {
  balancete, razao, saldosAntes, valoresContabeis, type BuscaLancamentos, type IndiceContabil, type LancamentoContabil,
} from './contabilidadeRegras';

// Contabilidade do ERP (2026-12-15): a leitura da Consulta de Lançamentos e os relatórios (Razão, Balancete e DRE Contábil), ao Gerar. As
// contas ficam em contabilidadeRegras.ts. Lê sempre do servidor (como os relatórios do Financeiro: o cache local pode ter só parte).
// The Manuscript, 01_FIRESTORE/COLECOES/erp-contabilidade.md e 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type Item = Record<string, string>;
export const AVISO_CONTABIL = 'Lançamentos contábeis do Elevor (backup de 18/03/2026), só para consulta: o ERP ainda não gera lançamentos (a decidir com o contador).';
const LIMITE = 2000;
const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'opcoes', catalogo: 'empresas', largura: 448 };

const lerCatalogo = async (nome: string): Promise<Item[]> => ((await getDoc(doc(db, 'erp-catalogos', nome))).get('itens') ?? [])
  .map((i: Record<string, unknown>) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')])));

/** Os lançamentos pelo número (o Elevor repete o número em outro dia ou empresa), ou do período (de uma conta, os mais antigos primeiro; de todas, os 1.000 mais novos). */
export async function consultarLancamentos(b: BuscaLancamentos): Promise<{ lista: LancamentoContabil[]; cheio: boolean }> {
  const c = collection(db, 'erp-contabilidade');
  if (b.por === 'numero') return { lista: (await getDocs(query(c, where('numero', '==', b.numero), limit(50)))).docs.map((d) => d.data() as LancamentoContabil), cheio: false };
  const restricoes = b.conta
    ? [where('contas', 'array-contains', b.conta), where('data', '>=', b.de), where('data', '<=', b.ate), orderBy('data'), limit(LIMITE)]
    : [where('data', '>=', b.de), where('data', '<=', b.ate), orderBy('data', 'desc'), limit(1000)];
  const lista = (await getDocs(query(c, ...restricoes))).docs.map((d) => d.data() as LancamentoContabil);
  return { lista, cheio: lista.length >= (b.conta ? LIMITE : 1000) };
}

/** Os índices dos anos com lançamento (erp-indices/contabil-{ano}), do primeiro até o último pedido, lidos um a um: as Rules liberam cada
 *  índice pelo nome, e uma consulta em lista não passaria. Os anos vêm do primeiro e do último lançamento: há lançamentos fora dos anos da
 *  contabilidade (os ajustes de 31/12/2000 do Elevor). Uma leitura por ano, com os anos vazios do meio. */
async function indicesAte(ultimo: number, primeiro = 0): Promise<IndiceContabil[]> {
  const c = collection(db, 'erp-contabilidade');
  const [de, ate] = (await Promise.all((['asc', 'desc'] as const).map((ordem) => getDocs(query(c, orderBy('data', ordem), limit(1))))))
    .map((s) => Number(String(s.docs[0]?.get('data') ?? '').slice(0, 4)));
  if (!de) return [];
  const inicio = Math.max(de, primeiro);
  const anos = Array.from({ length: Math.max(0, Math.min(ate, ultimo) - inicio + 1) }, (_, n) => inicio + n);
  return (await Promise.all(anos.map((a) => getDoc(doc(db, 'erp-indices', `contabil-${a}`))))).filter((d) => d.exists()).map((d) => d.data() as IndiceContabil);
}

const periodoValido = (f: Valores) => Boolean(f.de && f.ate && f.de <= f.ate);

export const RELATORIOS_CONTABILIDADE: RelatorioDef[] = [
  {
    id: 'razao', titulo: 'Razão', elevor: 'RL_Razao', aviso: AVISO_CONTABIL,
    ajuda: 'Os lançamentos de uma conta analítica no período, com a contrapartida (a outra conta do lançamento, ou "Diversas"), o débito, o crédito e o saldo depois de cada um (devedor positivo, credor negativo). O saldo anterior soma tudo desde o começo da contabilidade (nas contas de resultado, desde janeiro do ano). Cliente/Fornecedor filtra pelo código da pessoa do lançamento (o razão auxiliar de clientes ou fornecedores).',
    filtros: [
      EMPRESA,
      { nome: 'conta', rotulo: 'Conta', tipo: 'opcoes', catalogo: 'plano-contas', filtroCatalogo: (i) => i.analitica === '1', largura: 448 },
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
      { nome: 'pessoa', rotulo: 'Cliente/Fornecedor (código)', tipo: 'texto', largura: 98 },
    ],
    colunas: [
      { nome: 'data', rotulo: 'Data', tipo: 'data' }, { nome: 'numero', rotulo: 'Lançamento', link: (l) => `/erp/contabilidade?numero=${l.numero}` },
      { nome: 'historico', rotulo: 'Histórico' }, { nome: 'contrapartida', rotulo: 'Contrapartida' },
      { nome: 'debito', rotulo: 'Débito', tipo: 'moeda' }, { nome: 'credito', rotulo: 'Crédito', tipo: 'moeda' }, { nome: 'saldo', rotulo: 'Saldo', tipo: 'moeda' },
    ],
    carregar: async (f) => {
      if (!f.conta) return { linhas: [], aviso: 'Escolha a conta.' };
      if (!periodoValido(f)) return { linhas: [], aviso: 'Informe o período.' };
      const ano = Number(f.de.slice(0, 4));
      const [planos, indices, achados] = await Promise.all([
        lerCatalogo('plano-contas'), indicesAte(ano),
        consultarLancamentos({ por: 'periodo', de: `${f.de.slice(0, 7)}-01`, ate: f.ate, conta: f.conta }),
      ]);
      const conta = planos.find((p) => p.codigo === f.conta);
      if (!conta) return { linhas: [], aviso: 'Conta não encontrada no plano.' };
      const antes = saldosAntes(indices, planos, f.empresa ?? '', f.de.slice(0, 7)).get(conta.codigo) ?? 0;
      const linhas = f.pessoa ? razao(f, conta, achados.lista, 0, planos) : razao(f, conta, achados.lista, antes, planos);
      return {
        linhas,
        aviso: achados.cheio ? `A leitura parou em ${LIMITE.toLocaleString('pt-BR')} lançamentos; diminua o período.`
          : f.pessoa ? 'Com Cliente/Fornecedor, o saldo anterior conta só os dias do mês inicial antes da data (o índice não separa por pessoa).' : undefined,
      };
    },
  },
  {
    id: 'balancete', titulo: 'Balancete', elevor: 'RL_Balancete', aviso: AVISO_CONTABIL,
    ajuda: 'O saldo anterior, os débitos, os créditos e o saldo atual de cada conta (devedor positivo, credor negativo), em meses inteiros: o período vale do primeiro dia do mês inicial ao último do mês final. A conta sintética (em negrito) soma as que estão abaixo dela; Grau limita até onde o plano desce. As contas de resultado (Tipo Conta 04) recomeçam em janeiro. A última linha soma as analíticas: débitos e créditos iguais.',
    filtros: [
      EMPRESA,
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
      { nome: 'grau', rotulo: 'Grau', tipo: 'opcoes', padrao: '5', obrigatorio: true, largura: 80, opcoes: ops(['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']) },
      { nome: 'zeradas', rotulo: 'Mostrar contas zeradas', tipo: 'caixa' },
    ],
    colunas: [
      { nome: 'conta', rotulo: 'Conta' }, { nome: 'descricao', rotulo: 'Descrição' }, { nome: 'anterior', rotulo: 'Saldo anterior', tipo: 'moeda' },
      { nome: 'debito', rotulo: 'Débitos', tipo: 'moeda' }, { nome: 'credito', rotulo: 'Créditos', tipo: 'moeda' }, { nome: 'atual', rotulo: 'Saldo atual', tipo: 'moeda' },
    ],
    carregar: async (f) => {
      if (!periodoValido(f)) return { linhas: [], aviso: 'Informe o período.' };
      const [planos, indices] = await Promise.all([lerCatalogo('plano-contas'), indicesAte(Number(f.ate.slice(0, 4)))]);
      if (!indices.length) return { linhas: [], aviso: 'A contabilidade do Elevor ainda não foi importada.' };
      return { linhas: balancete(f, indices, planos) };
    },
  },
  {
    id: 'dre-contabil', titulo: 'DRE Contábil', elevor: 'Contabilidade (DRE)', aviso: AVISO_CONTABIL,
    ajuda: 'A DRE com a estrutura contábil do Elevor (cada linha soma contas do plano, com as analíticas abaixo delas, ou outras linhas) sobre os lançamentos contábeis: crédito − débito de cada conta, mês a mês. Linha "(-)": o que saiu aparece positivo e a linha que a usa tira. CMV fica zero (o Elevor não tem conta nele). Por Mês mostra até 12 meses; Por Ano, até 5; Comparativo põe o mesmo período do ano anterior ao lado.',
    filtros: [
      EMPRESA,
      { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
      { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes', par: 'sem_lancamento' },
      { nome: 'sem_lancamento', rotulo: 'Mostrar Contas sem Lançamento', tipo: 'caixa' },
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
      if (!periodoValido(f)) return { linhas: [], aviso: 'Informe o período.' };
      const anos = anosDaDre(f);
      if (anos.length > 6) return { linhas: [], aviso: 'O período pode ter até 5 anos.' };
      const [estrutura, planos, indices] = await Promise.all([
        getDoc(doc(db, 'erp-catalogos', 'dre-contabil')), lerCatalogo('plano-contas'), indicesAte(anos[anos.length - 1], anos[0]),
      ]);
      const itens = (estrutura.get('itens') ?? []) as ItemDre[];
      if (!itens.length) return { linhas: [], aviso: 'A estrutura da DRE Contábil (erp-catalogos/dre-contabil) ainda não foi importada.' };
      return { linhas: calcularDre(itens, planos, valoresContabeis(indices, f.empresa ?? ''), colunasDre(f), f.sem_lancamento === 'true') };
    },
  },
];
export const relatorioContabil = (id: string | undefined) => RELATORIOS_CONTABILIDADE.find((r) => r.id === id) ?? null;
