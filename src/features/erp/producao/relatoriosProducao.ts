import { custoMedioAtual, produtoExemplo, PRODUTOS_EXEMPLO } from '../estoques/estoquesExemplo';
import type { FiltroRel, LinhaRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { CLIENTES_PEDIDO, PEDIDOS_EXEMPLO } from '../pedidos/pedidosExemplo';
import { AVISO_PRODUCAO, custoDaOp, OPS_EXEMPLO, STATUS_PRODUCAO, statusProducao } from './producaoExemplo';

// Relatórios da Produção do ERP (2026-12-02): as definições do ERP do Samuel (server/src/erp/relatorios/estoque.ts: producoes, a RL_Producoes
// do Elevor; produtos_componentes, a RL_ProducoesProdutosComponentes; e consumo_previsto_real, só do ERP), na tela de relatório do ERP
// (ErpRelatorioEstoquePage.tsx, em /erp/producao/relatorios/:relatorio). A conta roda sobre as OPs de exemplo (producaoExemplo.ts).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'empresa', largura: 448 };
const nome = (codigo: number) => `${codigo} - ${produtoExemplo(codigo)?.descricao ?? ''}`;

// ---------------- Relatório de Produções ----------------

const analitica = (f: Valores) => f.analise !== 'sintetica' && f.resumo_componentes !== 'true';
const custos = (f: Valores) => f.ocultar_custos !== 'true';
export function relatorioProducoes(f: Valores): LinhaRel[] {
  const lista = OPS_EXEMPLO.filter((o) => {
    const p = produtoExemplo(o.produto)!;
    const dia = f.periodo === 'fechamento' || f.periodo === 'estoque' ? o.fechamento : f.periodo === 'previsao' ? o.previsao : o.abertura;
    return (!f.empresa || o.empresa === Number(f.empresa)) && (!f.de || (!!dia && dia >= f.de)) && (!f.ate || (!!dia && dia <= f.ate))
      && (!f.status || o.status === Number(f.status)) && (!f.situacao || o.situacao === f.situacao) && (!f.cliente || o.cliente === Number(f.cliente))
      && (!f.categoria || p.categoria === f.categoria) && (!f.grupo || p.grupo === f.grupo) && (!f.produto || p.codigo === Number(f.produto))
      && (!f.referencia?.trim() || `${p.referencia} ${p.descricao}`.toLowerCase().includes(f.referencia.trim().toLowerCase()))
      && (!f.pedido || o.pedidos.some((x) => x.pedido === Number(f.pedido)));
  }).sort((a, b) => a.numero - b.numero);
  if (f.resumo_componentes === 'true') {
    const soma = new Map<number, { quantidade: number; custo: number }>();
    for (const c of lista.flatMap((o) => o.componentes)) {
      const s = soma.get(c.produto) ?? { quantidade: 0, custo: 0 };
      soma.set(c.produto, { quantidade: r4(s.quantidade + c.quantidade), custo: r2(s.custo + c.quantidade * c.custoMedio) });
    }
    return [...soma.entries()].map(([p, s]) => ({ produto: nome(p), unidade: produtoExemplo(p)?.unidade ?? '', ...s }))
      .sort((a, b) => String(a.produto).localeCompare(String(b.produto), 'pt-BR'));
  }
  if (f.analise === 'sintetica') {
    const soma = new Map<number, { ops: number; quantidade: number; custo: number }>();
    for (const o of lista) {
      const s = soma.get(o.produto) ?? { ops: 0, quantidade: 0, custo: 0 };
      soma.set(o.produto, { ops: s.ops + 1, quantidade: s.quantidade + o.quantidade, custo: r2(s.custo + custoDaOp(o)) });
    }
    return [...soma.entries()].map(([p, s]) => ({ produto: nome(p), ...s })).sort((a, b) => String(a.produto).localeCompare(String(b.produto), 'pt-BR'));
  }
  return lista.map((o) => ({
    id: o.numero, numero: o.numero, data_abertura: o.abertura, data_previsao: o.previsao, data_fechamento: o.fechamento, produto: nome(o.produto), quantidade: o.quantidade,
    status: o.situacao === 'cancelada' ? 'Cancelada' : statusProducao(o.status)?.descricao ?? '', pedidos: [...new Set(o.pedidos.map((x) => x.pedido))].join(', '), custo: custoDaOp(o),
  }));
}

const RELATORIO_PRODUCOES: RelatorioDef = {
  id: 'producoes', titulo: 'Relatório de Produções', elevor: 'RL_Producoes.aspx', aviso: AVISO_PRODUCAO,
  ajuda: 'Sintética junta as OPs por produto. Resumo de Componentes lista o consumo somado dos componentes das OPs filtradas.',
  filtros: [
    EMPRESA,
    { nome: 'cliente', rotulo: 'Cliente', tipo: 'opcoes', largura: 448, opcoes: CLIENTES_PEDIDO.map((p) => ({ valor: String(p.codigo), rotulo: `${p.nome} (${p.codigo})` })) },
    { nome: 'pedido', rotulo: 'Pedido', tipo: 'opcoes', largura: 156, opcoes: PEDIDOS_EXEMPLO.filter((p) => p.tipo === 'V').map((p) => ({ valor: String(p.numero), rotulo: `${p.numero} - ${p.data.split('-').reverse().join('/')}` })) },
    { nome: 'categoria', rotulo: 'Categoria', tipo: 'categoria', largura: 128 },
    { nome: 'grupo', rotulo: 'Grupo', tipo: 'grupo', largura: 448 },
    { nome: 'produto', rotulo: 'Produto', tipo: 'produto', largura: 448 },
    { nome: 'referencia', rotulo: 'Referência', tipo: 'texto', largura: 178 },
    { nome: 'status', rotulo: 'Status', tipo: 'opcoes', largura: 192, opcoes: STATUS_PRODUCAO.map((s) => ({ valor: String(s.id), rotulo: s.descricao })) },
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes', par: 'periodo' },
    { nome: 'periodo', rotulo: '', tipo: 'opcoes', padrao: 'abertura', obrigatorio: true, radio: true,
      opcoes: ops(['abertura', 'Data de Abertura'], ['previsao', 'Data de Previsão'], ['estoque', 'Data Atualização Estoque'], ['fechamento', 'Data de Fechamento']) },
    { nome: 'analise', rotulo: 'Tipo Análise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
    { nome: 'resumo_componentes', rotulo: 'Resumo Componentes', tipo: 'caixa' },
    { nome: 'ocultar_custos', rotulo: 'Ocultar Custos', tipo: 'caixa' },
    { nome: 'mostrar_lotes', rotulo: 'Mostrar Lotes/Grades', tipo: 'caixa', desabilitado: true, ajuda: 'O ERP não controla lote nem grade de produto; esta opção não muda o relatório.' },
    { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', padrao: 'normal', mais: true, opcoes: ops(['normal', 'Normal'], ['cancelada', 'Cancelada']) },
  ],
  colunas: [
    { nome: 'numero', rotulo: 'OP', tipo: 'inteiro', link: (l) => `/erp/producoes/${l.id}`, soSe: analitica },
    { nome: 'data_abertura', rotulo: 'Abertura', tipo: 'data', soSe: analitica },
    { nome: 'data_previsao', rotulo: 'Previsão', tipo: 'data', soSe: analitica },
    { nome: 'data_fechamento', rotulo: 'Fechamento', tipo: 'data', soSe: analitica },
    { nome: 'produto', rotulo: 'Produto' },
    { nome: 'unidade', rotulo: 'UN', soSe: (f) => f.resumo_componentes === 'true' },
    { nome: 'ops', rotulo: 'OPs', tipo: 'inteiro', total: true, soSe: (f) => f.analise === 'sintetica' && f.resumo_componentes !== 'true' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal', total: true },
    { nome: 'status', rotulo: 'Status', soSe: analitica },
    { nome: 'pedidos', rotulo: 'Pedidos', soSe: analitica },
    { nome: 'custo', rotulo: 'Custo', tipo: 'moeda', total: true, soSe: custos },
  ],
  gerar: relatorioProducoes,
};

// ---------------- Relatório de Produtos/Componentes ----------------

/** A composição (fórmula padrão) de cada produto com o custo dos componentes na empresa (custo médio ou o do cadastro). */
export function produtosComponentes(f: Valores): LinhaRel[] {
  const empresa = Number(f.empresa || 1);
  return PRODUTOS_EXEMPLO.filter((p) => p.componentes && (!f.grupo || p.grupo === f.grupo) && (!f.produto || p.codigo === Number(f.produto)) && (!f.tipoProduto || p.tipo === f.tipoProduto))
    .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'))
    .flatMap((p) => (p.componentes ?? []).filter(([c]) => !f.componente || c === Number(f.componente)).map(([c, q]) => {
      const comp = produtoExemplo(c)!;
      const unit = f.tipo_custo === 'medio' ? custoMedioAtual(empresa, 1, c) ?? null : comp.custo;
      return { produto: nome(p.codigo), componente: nome(c), unidade: comp.unidade, quantidade: q, perda: 0, custo_unit: unit, custo: r4(q * (unit ?? 0)) };
    }));
}

const PRODUTOS_COMPONENTES: RelatorioDef = {
  id: 'produtos-componentes', titulo: 'Relatório de Produtos/Componentes', elevor: 'RL_ProducoesProdutosComponentes.aspx', aviso: AVISO_PRODUCAO,
  ajuda: 'Composição (fórmula padrão) de cada produto com o custo dos componentes na empresa escolhida. Componente: mostra só a linha desse componente em cada produto que o usa. Custo Reposição: o ERP ainda não guarda; usa o custo atual.',
  filtros: [
    { ...EMPRESA, obrigatorio: true, padrao: '1', largura: 300 },
    { nome: 'grupo', rotulo: 'Grupos', tipo: 'grupo', largura: 448 },
    { nome: 'produto', rotulo: 'Produto', tipo: 'produto', largura: 448 },
    { nome: 'componente', rotulo: 'Componente', tipo: 'produto', largura: 448 },
    { nome: 'tipo_custo', rotulo: 'Tipo de Custo', tipo: 'opcoes', padrao: 'medio', obrigatorio: true, opcoes: ops(['medio', 'Custo Médio'], ['atual', 'Custo Atual'], ['reposicao', 'Custo Reposição']) },
    { nome: 'tipoProduto', rotulo: 'Tipo de produto', tipo: 'tipoProduto', largura: 198, mais: true },
  ],
  quebra: 'produto',
  colunas: [
    { nome: 'produto', rotulo: 'Produto' }, { nome: 'componente', rotulo: 'Componente' }, { nome: 'unidade', rotulo: 'UN' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal' }, { nome: 'perda', rotulo: 'Perda %', tipo: 'percentual' },
    { nome: 'custo_unit', rotulo: 'Custo Unit.', tipo: 'moeda' }, { nome: 'custo', rotulo: 'Custo', tipo: 'moeda', total: true },
  ],
  gerar: produtosComponentes,
};

// ---------------- Consumo Previsto × Real ----------------

/** OPs com estoque atualizado no período (pelo fechamento): o previsto pela fórmula contra o consumo real lançado, por componente. */
export function consumoPrevistoReal(f: Valores): LinhaRel[] {
  const soma = new Map<number, { previsto: number; real: number; custo: number }>();
  for (const o of OPS_EXEMPLO.filter((x) => x.estoqueAtualizado && x.situacao === 'normal' && (!f.empresa || x.empresa === Number(f.empresa))
    && (!f.de || x.fechamento >= f.de) && (!f.ate || x.fechamento <= f.ate))) {
    for (const c of o.componentes) {
      const s = soma.get(c.produto) ?? { previsto: 0, real: 0, custo: 0 };
      soma.set(c.produto, { previsto: r4(s.previsto + c.previsto), real: r4(s.real + c.quantidade), custo: Math.max(s.custo, c.custoMedio) });
    }
  }
  return [...soma.entries()].map(([p, s]) => {
    const diferenca = r4(s.real - s.previsto);
    return { componente: nome(p), unidade: produtoExemplo(p)?.unidade ?? '', previsto: s.previsto, real: s.real, diferenca,
      percentual: s.previsto ? r2((100 * diferenca) / s.previsto) : null, valor_diferenca: r2(diferenca * s.custo) };
  }).sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca));
}

const CONSUMO_PREVISTO_REAL: RelatorioDef = {
  id: 'consumo-previsto-real', titulo: 'Consumo Previsto × Real', elevor: '(só do ERP)', aviso: AVISO_PRODUCAO,
  ajuda: 'OPs gravadas no ERP com estoque atualizado no período: o previsto pela fórmula contra o consumo real lançado.',
  filtros: [EMPRESA, { nome: 'de', rotulo: 'Fechamento', tipo: 'data', padrao: 'inicio_mes', par: 'ate' }, { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' }],
  colunas: [
    { nome: 'componente', rotulo: 'Componente' }, { nome: 'unidade', rotulo: 'UN' }, { nome: 'previsto', rotulo: 'Previsto', tipo: 'decimal' },
    { nome: 'real', rotulo: 'Real', tipo: 'decimal' }, { nome: 'diferenca', rotulo: 'Diferença', tipo: 'decimal' },
    { nome: 'percentual', rotulo: 'Dif. %', tipo: 'percentual' }, { nome: 'valor_diferenca', rotulo: 'Valor da diferença', tipo: 'moeda', total: true },
  ],
  gerar: consumoPrevistoReal,
};

export const RELATORIOS_PRODUCAO: RelatorioDef[] = [RELATORIO_PRODUCOES, PRODUTOS_COMPONENTES, CONSUMO_PREVISTO_REAL];
export const relatorioProducao = (id: string | undefined) => RELATORIOS_PRODUCAO.find((r) => r.id === id) ?? null;
