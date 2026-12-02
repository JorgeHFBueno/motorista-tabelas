import { produtoExemplo } from '../estoques/estoquesExemplo';
import type { FiltroRel, LinhaRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { CONTAS_BANCARIAS_EXEMPLO } from '../financeiro/contasBancariasExemplo';
import { FASES_EXEMPLO, OBRAS_EXEMPLO } from '../obras/obrasExemplo';
import { PESSOAS_EXEMPLO as PESSOAS_EXEMPLO_REL, UFS, VENDEDORES_EXEMPLO } from '../pessoas/pessoasExemplo';
import {
  AVISO_PEDIDOS, CENTROS_PEDIDO, FORNECEDORES_PEDIDO, CLIENTES_PEDIDO, MODALIDADES_FRETE, NATUREZAS_PEDIDO, obraDoPedido, PEDIDOS_EXEMPLO, pessoaDoPedido,
  pedidoExemplo, STATUS_PEDIDO, totalItem, valorPedido, VENDEDORES, type ItemPedido, type PedidoExemplo,
} from './pedidosExemplo';
import { naturezaExemplo } from '../notas/notasExemplo';
import { emCarga, EXPEDICOES_EXEMPLO } from './expedicoesDados';
import { opsDoPedido } from '../producao/producaoExemplo';
import { AVISO_EXPEDICOES, totaisDaExpedicao } from './expedicoesExemplo';
import { AVISO_NOTAS_SAIDA, linkNota as linkNotaRel, relacaoCanhotos, TITULOS_DOS_PEDIDOS, TODAS_NOTAS } from '../notas/notasSaidaExemplo';

// Relatórios de Pedidos do ERP (2026-12-02): as definições do ERP do Samuel (server/src/erp/relatorios/comercial.ts: pedidos, a
// RL_Pedidos do Elevor, e carteira_entregar, só do ERP) com os mesmos filtros e colunas, na tela de relatório do ERP
// (ErpRelatorioEstoquePage.tsx, em /erp/comercial/relatorios/:relatorio). A conta, que lá é SQL, aqui roda sobre os pedidos de
// exemplo (pedidosExemplo.ts). Filtro sem dado na demonstração (títulos, rotas, tabela de comissões) aparece desligado, e o
// período "Vencimento" (pelos títulos do pedido) e os quadros de resumo ficam de fora até existirem.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const r2 = (v: number) => Math.round(v * 100) / 100;
const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const lista = (itens: string[]) => itens.map((i) => ({ valor: i, rotulo: i }));
const SEM_DADO = 'Na demonstração não há esse dado; o filtro não é usado.';
const SEM_TITULOS = 'Vem dos títulos gerados pelo pedido, que ainda não existem na demonstração; o filtro não é usado.';
const PESSOAS = [...new Map([...CLIENTES_PEDIDO, ...FORNECEDORES_PEDIDO].map((p) => [p.codigo, p])).values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
const OPCOES_PESSOAS = PESSOAS.map((p) => ({ valor: String(p.codigo), rotulo: `${p.nome} (${p.codigo})` }));
const OPCOES_OBRAS = OBRAS_EXEMPLO.map((o) => ({ valor: String(o.id), rotulo: o.nome }));
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'empresa', largura: 1015 };
const nomeProduto = (codigo: number) => `${codigo} - ${produtoExemplo(codigo)?.descricao ?? ''}`;
const entregaDo = (p: PedidoExemplo, i: ItemPedido) => i.dataEntrega || p.dataEntrega;

// ---------------- Relatório de Pedidos (RL_Pedidos) ----------------

const ANALISES = ops(['produto', 'Produto'], ['cliente', 'Cliente/Forn'], ['pedido', 'Pedido'], ['entrega', 'Data Entrega'], ['componentes', 'Componentes'], ['obra', 'Obra']);
const analitica = (f: Valores) => f.tipo_analise !== 'sintetica';
const mostra = (caixa: string) => (f: Valores) => analitica(f) && f[caixa] === 'true';

/** As linhas do relatório (uma por item, ou por componente do item na análise Componentes), com o grupo da Análise. */
export function relatorioPedidos(f: Valores): LinhaRel[] {
  const pedidos = PEDIDOS_EXEMPLO.filter((p) => {
    const c = pessoaDoPedido(p);
    const n = p.natureza ? naturezaExemplo(p.natureza) : undefined;
    const faturado = p.notas.length > 0;
    return (!f.empresa || p.empresa === Number(f.empresa)) && (f.tipo === 'T' || !f.tipo || p.tipo === f.tipo)
      && (!f.numero?.trim() || String(p.numero) === f.numero.trim()) && (!f.cliente || p.cliente === Number(f.cliente)) && (!f.obra || p.obra === Number(f.obra))
      && (!f.situacao || p.situacao === f.situacao) && (!f.vendedor || p.vendedor === f.vendedor) && (!f.status || p.status === Number(f.status))
      && (!f.numero_origem?.trim() || p.numeroOrigem.toLowerCase().includes(f.numero_origem.trim().toLowerCase()))
      && (!f.frete_conta || p.modalidadeFrete === f.frete_conta)
      && (f.faturamento !== 'faturados' || faturado) && (f.faturamento !== 'pendentes' || !faturado)
      && (!f.banco || p.pagamentos.some((g) => g.banco === Number(f.banco))) && (!f.centro || p.centro === Number(f.centro))
      && (!f.uf || c?.uf === f.uf) && (!f.natureza || p.natureza === Number(f.natureza))
      // Compras/Vendas pela natureza (sem natureza: pedido de compra é compra, de venda é venda); as duas ou nenhuma = todas
      && (!(f.compras === 'true' && f.vendas !== 'true') || (n ? n.compra : p.tipo === 'C'))
      && (!(f.vendas === 'true' && f.compras !== 'true') || (n ? n.venda : p.tipo === 'V'));
  });
  const linhas: LinhaRel[] = [];
  for (const p of pedidos) {
    const c = pessoaDoPedido(p);
    for (const i of p.itens) {
      const pr = produtoExemplo(i.produto)!;
      const entrega = entregaDo(p, i);
      const data = f.periodo === 'entrega' ? entrega : p.data;
      if ((f.de && (!data || data < f.de)) || (f.ate && (!data || data > f.ate))) continue;
      if ((f.categoria && pr.categoria !== f.categoria) || (f.grupo && pr.grupo !== f.grupo) || (f.marca && pr.marca !== f.marca)
        || (f.produto && pr.codigo !== Number(f.produto)) || (f.fornecedor && pr.fornecedor !== f.fornecedor)) continue;
      if (f.opcao === 'pendentes' && i.entregue >= i.quantidade) continue;
      if (f.opcao === 'entregues' && i.entregue < i.quantidade) continue;
      const componentes = f.quebra === 'componentes';
      const partes: Array<[number, number]> = componentes ? (pr.componentes ?? []) : [[pr.codigo, 1]];
      for (const [codigo, fator] of partes) {
        let grupo = f.quebra === 'produto' ? nomeProduto(pr.codigo) : componentes ? nomeProduto(codigo) : f.quebra === 'pedido' ? `Pedido ${p.numero}`
          : f.quebra === 'obra' ? obraDoPedido(p)?.nome ?? '(sem obra)' : f.quebra === 'entrega' ? (entrega ? entrega.split('-').reverse().join('/') : '(sem data)')
          : c?.nome ?? '(sem cliente)';
        if (f.agrupar_vendedor === 'true') grupo = `${p.vendedor || '(sem vendedor)'} / ${grupo}`;
        const total = componentes ? null : totalItem(i);
        linhas.push({
          grupo, pedido_id: p.numero, numero: p.numero, data: p.data, entrega, cliente: c?.nome ?? '',
          produto: componentes ? `${nomeProduto(pr.codigo)} > ${nomeProduto(codigo)}` : nomeProduto(pr.codigo),
          quantidade: i.quantidade * fator, entregue: i.entregue * fator, saldo: (i.quantidade - i.entregue) * fator,
          valor_unitario: componentes ? null : i.valorUnitario, valor_total: total,
          valor_saldo: componentes ? null : r2((i.quantidade - i.entregue) * (i.quantidade ? total! / i.quantidade : 0)), item: i.item,
          numero_origem: p.numeroOrigem, total_pedido: f.mostrar_total === 'true' ? r2(valorPedido(p) - (f.sem_frete === 'true' ? p.frete : 0)) : null,
          obs: f.mostrar_obs === 'true' ? p.observacoes : null, notas: f.mostrar_notas === 'true' ? p.notas.join(', ') : null,
          producao: f.mostrar_producao === 'true' ? opsDoPedido(p.numero, i.item).map((o) => o.numero).join(', ') : null,
        });
      }
    }
  }
  if (!analitica(f)) {
    const grupos = new Map<string, LinhaRel>();
    for (const l of linhas) {
      const g = grupos.get(String(l.grupo)) ?? { item_grupo: l.grupo, quantidade: 0, entregue: 0, saldo: 0, valor_total: 0, valor_saldo: 0 };
      for (const k of ['quantidade', 'entregue', 'saldo', 'valor_total', 'valor_saldo']) g[k] = r2(Number(g[k] ?? 0) + Number(l[k] ?? 0));
      grupos.set(String(l.grupo), g);
    }
    return [...grupos.values()].sort((a, b) => String(a.item_grupo).localeCompare(String(b.item_grupo), 'pt-BR'));
  }
  return linhas.sort((a, b) => String(a.grupo).localeCompare(String(b.grupo), 'pt-BR') || Number(a.numero) - Number(b.numero) || Number(a.item) - Number(b.item));
}

const RELATORIO_PEDIDOS: RelatorioDef = {
  id: 'pedidos', titulo: 'Relatório de Pedidos', elevor: 'RL_Pedidos.aspx', aviso: AVISO_PEDIDOS,
  ajuda: 'Itens de pedido no período, com o que já foi entregue e o saldo. Análise agrupa com subtotal; Sintética mostra só os totais de cada grupo. '
    + 'Componentes abre cada item na fórmula do produto (quantidade dos componentes). Faturamento: Faturados = pedidos com nota não cancelada ligada a eles. '
    + 'Banco: o da Forma de Pagamento do pedido. As caixas "Mostrar..." acrescentam colunas (Analítica).',
  filtros: [
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'V', obrigatorio: true, opcoes: ops(['C', 'Compra'], ['V', 'Venda'], ['T', 'Todos']) },
    EMPRESA,
    { nome: 'cliente', rotulo: 'Cliente', tipo: 'opcoes', opcoes: OPCOES_PESSOAS, largura: 967 },
    { nome: 'categoria', rotulo: 'Categoria', tipo: 'categoria', largura: 1017 },
    { nome: 'grupo', rotulo: 'Grupo', tipo: 'grupo', largura: 1015 },
    { nome: 'marca', rotulo: 'Marca', tipo: 'marca', largura: 967 },
    { nome: 'produto', rotulo: 'Produto', tipo: 'produto', largura: 971 },
    { nome: 'fornecedor', rotulo: 'Fornecedor do Produto', tipo: 'fornecedor', largura: 971 },
    { nome: 'vendedor', rotulo: 'Vendedor', tipo: 'opcoes', opcoes: lista(VENDEDORES.map((v) => v.nome)), largura: 1015 },
    { nome: 'periodo', rotulo: 'Período', tipo: 'opcoes', padrao: 'data', obrigatorio: true, largura: 363, par: 'de', opcoes: ops(['data', 'Emissão'], ['entrega', 'Entrega']) },
    { nome: 'de', rotulo: '', tipo: 'data', padrao: 'inicio_ano', par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
    { nome: 'numero', rotulo: 'Número Pedido', tipo: 'texto', largura: 319, par: 'numero_origem' },
    { nome: 'numero_origem', rotulo: 'Número/Item Origem:', tipo: 'texto', largura: 157, par: 'item_origem' },
    { nome: 'item_origem', rotulo: '', tipo: 'texto', largura: 157, desabilitado: true,
      ajuda: 'O ERP guarda só o Número de origem do pedido; o Item de origem (item do pedido do cliente) não existe no ERP e não filtra.' },
    { nome: 'rota', rotulo: 'Rotas de Entrega', tipo: 'opcoes', opcoes: [], largura: 317, par: 'regiao', desabilitado: true, ajuda: SEM_DADO },
    { nome: 'regiao', rotulo: 'Região:', tipo: 'opcoes', opcoes: [], largura: 361, desabilitado: true },
    { nome: 'status', rotulo: 'Status', tipo: 'opcoes', opcoes: STATUS_PEDIDO.map((s) => ({ valor: String(s.id), rotulo: s.descricao })), largura: 361 },
    { nome: 'frete_conta', rotulo: 'Frete por Conta', tipo: 'opcoes', opcoes: ops(...MODALIDADES_FRETE), largura: 1017 },
    { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', padrao: 'normal', obrigatorio: true, par: 'faturamento', opcoes: ops(['normal', 'Normal'], ['cancelado', 'Cancelada']) },
    { nome: 'faturamento', rotulo: 'Faturamento:', tipo: 'opcoes', padrao: 'pendentes', obrigatorio: true,
      opcoes: ops(['geral', 'Geral'], ['pendentes', 'Pendentes'], ['faturados', 'Faturados']) },
    { nome: 'tipo_analise', rotulo: 'Tipo Análise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
    { nome: 'quebra', rotulo: 'Análise', tipo: 'opcoes', padrao: 'cliente', obrigatorio: true, radio: true, opcoes: ANALISES },
    // ---- Mais Opções (na ordem do Elevor) ----
    { nome: 'banco', rotulo: 'Banco', tipo: 'opcoes', opcoes: CONTAS_BANCARIAS_EXEMPLO.map((b) => ({ valor: String(b.id), rotulo: b.descricao })), largura: 1015, mais: true },
    { nome: 'centro', rotulo: 'Centros de Custo', tipo: 'opcoes', opcoes: CENTROS_PEDIDO.map((c) => ({ valor: String(c.id), rotulo: c.descricao })), largura: 971, mais: true },
    { nome: 'uf', rotulo: 'Estado - Cidade', tipo: 'opcoes', opcoes: lista(UFS), largura: 200, mais: true },
    { nome: 'natureza', rotulo: 'Naturezas de Operação', tipo: 'opcoes', opcoes: NATUREZAS_PEDIDO.map((n) => ({ valor: String(n.codigo), rotulo: n.descricao })), largura: 783, par: 'compras', mais: true },
    { nome: 'compras', rotulo: 'Compras', tipo: 'caixa', par: 'vendas', mais: true },
    { nome: 'vendas', rotulo: 'Vendas', tipo: 'caixa', mais: true },
    { nome: 'financeiro', rotulo: 'Situação do Financeiro', tipo: 'opcoes', radio: true, mais: true, desabilitado: true, ajuda: SEM_TITULOS,
      opcoes: ops(['pago', 'Pago'], ['nao_pago', 'Não Pago'], ['nao_pago_gerado', 'Não Pago(Gerado Financeiro)'], ['parcial', 'Pago Parcial']) },
    { nome: 'mostrar_total', rotulo: 'Mostrar Total Pedido', tipo: 'caixa', mais: true },
    { nome: 'mostrar_origem', rotulo: 'Mostrar Nr.Origem', tipo: 'caixa', mais: true },
    { nome: 'mostrar_notas', rotulo: 'Mostrar Notas', tipo: 'caixa', mais: true },
    { nome: 'mostrar_obs', rotulo: 'Mostrar OBS', tipo: 'caixa', mais: true },
    { nome: 'mostrar_comissoes', rotulo: 'Mostrar Tabela Comissões', tipo: 'caixa', mais: true, desabilitado: true,
      ajuda: 'O ERP não tem tabela de comissões por produto/faixa (só o percentual do vendedor, usado no Relatório de Comissões); esta caixa não muda o relatório.' },
    { nome: 'mostrar_vencimento', rotulo: 'Mostrar Vencimento', tipo: 'caixa', mais: true, desabilitado: true, ajuda: SEM_TITULOS },
    { nome: 'mostrar_producao', rotulo: 'Mostrar Produção', tipo: 'caixa', mais: true },
    { nome: 'agrupar_vendedor', rotulo: 'Agrupar por Vendedor', tipo: 'caixa', mais: true },
    { nome: 'sem_frete', rotulo: 'Desconsiderar valor do Frete', tipo: 'caixa', mais: true },
    // do ERP (o Elevor não tem): obra do pedido e situação da entrega
    { nome: 'obra', rotulo: 'Obra', tipo: 'opcoes', opcoes: OPCOES_OBRAS, largura: 448, mais: true },
    { nome: 'opcao', rotulo: 'Entrega', tipo: 'opcoes', mais: true, opcoes: ops(['pendentes', 'Pendentes'], ['entregues', 'Entregues']) },
  ],
  quebra: (f) => (analitica(f) ? 'grupo' : undefined),
  colunas: [
    { nome: 'grupo', rotulo: 'Grupo' },
    { nome: 'item_grupo', rotulo: 'Análise', soSe: (f) => !analitica(f) },
    { nome: 'numero', rotulo: 'Pedido', tipo: 'inteiro', link: (l) => `/erp/pedidos/${l.pedido_id}`, soSe: analitica },
    { nome: 'numero_origem', rotulo: 'Nr. Origem', soSe: mostra('mostrar_origem') },
    { nome: 'data', rotulo: 'Emissão', tipo: 'data', soSe: analitica },
    { nome: 'entrega', rotulo: 'Entrega', tipo: 'data', soSe: analitica },
    { nome: 'cliente', rotulo: 'Cliente', soSe: analitica },
    { nome: 'produto', rotulo: 'Produto', soSe: analitica },
    { nome: 'quantidade', rotulo: 'Qtd', tipo: 'decimal', total: true },
    { nome: 'entregue', rotulo: 'Entregue', tipo: 'decimal', total: true },
    { nome: 'saldo', rotulo: 'Saldo', tipo: 'decimal', total: true },
    { nome: 'valor_unitario', rotulo: 'Valor Uni.', tipo: 'moeda', soSe: analitica },
    { nome: 'valor_total', rotulo: 'Total', tipo: 'moeda', total: true },
    { nome: 'valor_saldo', rotulo: 'Total a entregar', tipo: 'moeda', total: true },
    { nome: 'total_pedido', rotulo: 'Total Pedido', tipo: 'moeda', soSe: mostra('mostrar_total') },
    { nome: 'notas', rotulo: 'Notas', soSe: mostra('mostrar_notas') },
    { nome: 'producao', rotulo: 'Produção', soSe: mostra('mostrar_producao') },
    { nome: 'obs', rotulo: 'OBS', soSe: mostra('mostrar_obs') },
  ],
  gerar: relatorioPedidos,
};

// ---------------- Carteira a Entregar (por obra e fase) ----------------

/** O que falta entregar dos pedidos de venda normais, por obra e fase (o item sem fases é uma linha só); "Em carga" vem das expedições abertas. */
export function carteiraEntregar(f: Valores): LinhaRel[] {
  const linhas: LinhaRel[] = [];
  const fase = (id: number | null) => FASES_EXEMPLO.find((x) => x.id === id)?.descricao ?? '—';
  for (const p of PEDIDOS_EXEMPLO) {
    if (p.tipo !== 'V' || p.situacao !== 'normal' || (f.empresa && p.empresa !== Number(f.empresa)) || (f.obra && p.obra !== Number(f.obra))
      || (f.cliente && p.cliente !== Number(f.cliente))) continue;
    const obra = obraDoPedido(p)?.nome ?? `(sem obra) ${pessoaDoPedido(p)?.nome ?? ''}`;
    for (const i of p.itens) {
      const entrega = entregaDo(p, i);
      if (f.ate && (!entrega || entrega > f.ate)) continue;
      const pr = produtoExemplo(i.produto)!;
      const partes = i.fases.length ? i.fases.map((x, k) => ({ fase: fase(x.fase), quantidade: x.quantidade, entregue: x.entregue, carga: emCarga(p.numero, i.item, k) }))
        : [{ fase: '—', quantidade: i.quantidade, entregue: i.entregue, carga: emCarga(p.numero, i.item, null) }];
      for (const x of partes) {
        const falta = x.quantidade - x.entregue;
        if (falta <= 0) continue;
        linhas.push({
          obra, fase: x.fase, pedido_id: p.numero, numero: p.numero, entrega, produto: nomeProduto(pr.codigo), quantidade: x.quantidade, entregue: x.entregue,
          em_carga: x.carga, falta, peso_kg: Math.round(falta * (pr.pesoBruto ?? 0) * 10) / 10, item: i.item,
        });
      }
    }
  }
  return linhas.sort((a, b) => String(a.obra).localeCompare(String(b.obra), 'pt-BR') || String(a.fase).localeCompare(String(b.fase), 'pt-BR')
    || Number(a.numero) - Number(b.numero) || Number(a.item) - Number(b.item));
}

const CARTEIRA_ENTREGAR: RelatorioDef = {
  id: 'carteira-entregar', titulo: 'Carteira a Entregar (por obra e fase)', elevor: '(só do ERP)', aviso: AVISO_PEDIDOS,
  ajuda: 'O que ainda falta entregar dos pedidos de venda, por obra e fase da obra, com o que já está em carga (expedição aberta).',
  filtros: [
    { ...EMPRESA, largura: 448 },
    { nome: 'obra', rotulo: 'Obra', tipo: 'opcoes', opcoes: OPCOES_OBRAS, largura: 448 },
    { nome: 'cliente', rotulo: 'Cliente', tipo: 'opcoes', opcoes: CLIENTES_PEDIDO.map((p) => ({ valor: String(p.codigo), rotulo: `${p.nome} (${p.codigo})` })), largura: 448 },
    { nome: 'ate', rotulo: 'Entrega até', tipo: 'data' },
  ],
  quebra: 'obra',
  colunas: [
    { nome: 'obra', rotulo: 'Obra' }, { nome: 'fase', rotulo: 'Fase' }, { nome: 'numero', rotulo: 'Pedido', tipo: 'inteiro', link: (l) => `/erp/pedidos/${l.pedido_id}` },
    { nome: 'entrega', rotulo: 'Entrega', tipo: 'data' }, { nome: 'produto', rotulo: 'Produto' }, { nome: 'quantidade', rotulo: 'Pedido', tipo: 'decimal' },
    { nome: 'entregue', rotulo: 'Entregue', tipo: 'decimal' }, { nome: 'em_carga', rotulo: 'Em carga', tipo: 'decimal' },
    { nome: 'falta', rotulo: 'Falta', tipo: 'decimal', total: true }, { nome: 'peso_kg', rotulo: 'Peso (kg)', tipo: 'decimal', total: true },
  ],
  gerar: carteiraEntregar,
};

// ---------------- Relatório de Expedições (2026-12-02) ----------------

/** As cargas do período (pela data da expedição), com pedidos, obras, quantidade e peso estimado (peso bruto do produto). */
export function relatorioExpedicoes(f: Valores): LinhaRel[] {
  return EXPEDICOES_EXEMPLO.filter((x) => (!f.empresa || x.empresa === Number(f.empresa)) && (!f.de || x.data >= f.de) && (!f.ate || x.data <= f.ate)
    && (!f.status || x.status === f.status) && (!f.transportador || x.transportador === Number(f.transportador)))
    .sort((a, b) => a.data.localeCompare(b.data) || a.numero - b.numero)
    .map((x) => {
      const t = totaisDaExpedicao(x);
      return {
        id: x.numero, numero: x.numero, data: x.data, saida: x.dataSaida, status: x.status === 'aberta' ? 'Aberto' : 'Finalizado',
        transportador: PESSOAS.find((p) => p.codigo === x.transportador)?.nome ?? '', placa: x.placa, pedidos: t.pedidos.join(', '), obras: t.obras.join(', '),
        quantidade: t.quantidade, peso_kg: Math.round(t.peso * 10) / 10,
      };
    });
}

const RELATORIO_EXPEDICOES: RelatorioDef = {
  id: 'expedicoes', titulo: 'Relatório de Expedições', elevor: 'CL_Expedicao.aspx', aviso: AVISO_EXPEDICOES,
  ajuda: 'Cargas do período com quantidade e peso estimado (peso bruto do cadastro do produto).',
  filtros: [
    { ...EMPRESA, largura: 448 },
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
    { nome: 'status', rotulo: 'Status', tipo: 'opcoes', opcoes: ops(['aberta', 'Aberto'], ['finalizada', 'Finalizado']) },
    { nome: 'transportador', rotulo: 'Transportador', tipo: 'opcoes', largura: 448,
      opcoes: PESSOAS.filter((p) => p.papeis.includes('transportador')).map((p) => ({ valor: String(p.codigo), rotulo: p.nome })) },
  ],
  colunas: [
    { nome: 'numero', rotulo: 'Nº', tipo: 'inteiro', link: (l) => `/erp/expedicoes/${l.id}` }, { nome: 'data', rotulo: 'Data', tipo: 'data' },
    { nome: 'saida', rotulo: 'Saída', tipo: 'data' }, { nome: 'status', rotulo: 'Status' }, { nome: 'transportador', rotulo: 'Transportador' },
    { nome: 'placa', rotulo: 'Placa' }, { nome: 'pedidos', rotulo: 'Pedidos' }, { nome: 'obras', rotulo: 'Obras' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal', total: true }, { nome: 'peso_kg', rotulo: 'Peso (kg)', tipo: 'decimal', total: true },
  ],
  gerar: relatorioExpedicoes,
};

// ---------------- Relação de Canhotos (2026-12-02) ----------------

const canhotos = (f: Valores) => f.tipo_impressao !== 'etiquetas';
const RELACAO_CANHOTOS: RelatorioDef = {
  id: 'relacao-canhotos', titulo: 'Relação de Canhotos', elevor: 'RL_RelacaoCanhotos.aspx', aviso: AVISO_NOTAS_SAIDA,
  ajuda: 'Notas não canceladas do período, para imprimir e colher a data e a assinatura de quem recebeu (Canhotos) ou para etiquetar (Etiquetas Endereços). '
    + 'Transportador e Vendedor vêm da expedição e do pedido ligados à nota. Compras/Vendas restringem pela natureza; sem nenhuma marcada, entram todas.',
  filtros: [
    { ...EMPRESA, largura: 300 },
    { nome: 'cliente', rotulo: 'Cliente/Form', tipo: 'opcoes', largura: 448, opcoes: lista([...new Set(TODAS_NOTAS.map((n) => n.pessoa))].sort()) },
    { nome: 'transportador', rotulo: 'Transportador', tipo: 'opcoes', largura: 541,
      opcoes: PESSOAS.filter((p) => p.papeis.includes('transportador')).map((p) => ({ valor: String(p.codigo), rotulo: p.nome })) },
    { nome: 'vendedor', rotulo: 'Vendedor', tipo: 'opcoes', largura: 448, opcoes: lista(VENDEDORES.map((v) => v.nome)) },
    { nome: 'numero', rotulo: 'Numero Nota', tipo: 'texto', largura: 100, ajuda: 'Um número ou vários, separados por vírgula.' },
    { nome: 'de', rotulo: 'Período', tipo: 'data', par: 'ate' },
    { nome: 'ate', rotulo: 'à', tipo: 'data' },
    { nome: 'tipo_impressao', rotulo: 'Tipo Impressão', tipo: 'opcoes', padrao: 'canhotos', obrigatorio: true, opcoes: ops(['canhotos', 'Canhotos'], ['etiquetas', 'Etiquetas Endereços']) },
    { nome: 'agrupar', rotulo: 'Agrupar por Transportador', tipo: 'caixa', padrao: 'true' },
    { nome: 'natureza', rotulo: 'Naturezas', tipo: 'opcoes', largura: 448, par: 'compras', opcoes: NATUREZAS_PEDIDO.map((n) => ({ valor: String(n.codigo), rotulo: n.descricao })) },
    { nome: 'compras', rotulo: 'Compras', tipo: 'caixa', par: 'vendas' },
    { nome: 'vendas', rotulo: 'Vendas', tipo: 'caixa' },
  ],
  quebra: (f) => (f.agrupar === 'true' ? 'grupo_transportador' : undefined),
  colunas: [
    { nome: 'grupo_transportador', rotulo: 'Transportador', soSe: (f) => f.agrupar === 'true' },
    { nome: 'numero', rotulo: 'Nota', tipo: 'inteiro', link: (l) => linkNotaRel(Number(l.id)) },
    { nome: 'serie', rotulo: 'Série', soSe: canhotos },
    { nome: 'emissao', rotulo: 'Emissão', tipo: 'data', soSe: canhotos },
    { nome: 'pessoa', rotulo: 'Cliente/Fornecedor' },
    { nome: 'endereco', rotulo: 'Endereço', soSe: (f) => !canhotos(f) },
    { nome: 'bairro', rotulo: 'Bairro', soSe: (f) => !canhotos(f) },
    { nome: 'cidade', rotulo: 'Cidade' },
    { nome: 'cep', rotulo: 'CEP', soSe: (f) => !canhotos(f) },
    { nome: 'transportador', rotulo: 'Transportador', soSe: (f) => f.agrupar !== 'true' },
    { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', total: true, soSe: canhotos },
    { nome: 'recebimento', rotulo: 'Data Recebimento', soSe: canhotos },
    { nome: 'assinatura', rotulo: 'Identificação e Assinatura do Recebedor', soSe: canhotos },
  ],
  gerar: (f) => relacaoCanhotos(f),
};

// ---------------- Relatório de Comissões (2026-12-02) ----------------

const percentualDo = (vendedor: string) => { const v = VENDEDORES_EXEMPLO.find(([n]) => n === vendedor); return v ? Number(v[2].replace(',', '.')) || 0 : 0; };
const sintetica = (f: Valores) => f.analise === 'sintetica';
/** Liberada = baixas no período dos títulos gerados por pedidos (comissão pelo recebido); Pendente = o saldo em aberto desses títulos,
 *  pelo vencimento. O percentual é o do vendedor do pedido (cadastro de Vendedores). */
export function relatorioComissoes(f: Valores): LinhaRel[] {
  const docs = [...new Set((f.documento ?? '').split(/[,;]+/).map((x) => x.trim()).filter(Boolean))];
  const base = TITULOS_DOS_PEDIDOS.flatMap((t) => {
    const p = pedidoExemplo(t.pedido)!;
    const pe = PESSOAS_EXEMPLO_REL.find((x) => x.codigo === t.cliente);
    const pct = percentualDo(p.vendedor);
    if ((f.vendedor && p.vendedor !== f.vendedor) || (f.sem_comissao === 'true' && !(pct > 0)) || (f.cliente && String(t.cliente) !== f.cliente)
      || (docs.length && !docs.includes(t.numero)) || (f.empresa && t.empresa !== Number(f.empresa))) return [];
    const comum = {
      vendedor: p.vendedor || '(sem vendedor)', pedido_id: p.numero, pedido: p.numero, cliente: pe?.nome ?? '', cidade: pe ? `${pe.cidade} - ${pe.uf}` : '',
      titulo: `${t.numero}/${t.sequencia}`, venda: valorPedido(p), percentual: pct,
      produtos: f.produtos === 'true' ? [...new Set(p.itens.map((i) => nomeProduto(i.produto)))].join(', ') : null,
    };
    if (f.tipo === 'pendente') {
      if (!(t.saldo > 0) || (f.de && t.vencimento < f.de) || (f.ate && t.vencimento > f.ate)) return [];
      return [{ ...comum, data: t.vencimento, recebido: t.saldo, comissao: r2((t.saldo * pct) / 100) }];
    }
    return t.baixas.filter((b) => (!f.de || b.data >= f.de) && (!f.ate || b.data <= f.ate))
      .map((b) => ({ ...comum, data: b.data, recebido: b.valor, comissao: r2((b.valor * pct) / 100) }));
  });
  const porTipo = f.agrupamento === 'tipo';
  if (sintetica(f)) {
    const grupos = new Map<string, LinhaRel>();
    for (const l of base) {
      const g = grupos.get(l.vendedor) ?? { vendedor: porTipo ? 'Principal' : null, vendedor_nome: l.vendedor, recebido: 0, percentual: l.percentual, comissao: 0 };
      g.recebido = r2(Number(g.recebido) + l.recebido); g.comissao = r2(Number(g.comissao) + l.comissao);
      grupos.set(l.vendedor, g);
    }
    return [...grupos.values()].sort((a, b) => String(a.vendedor_nome).localeCompare(String(b.vendedor_nome), 'pt-BR'));
  }
  return base.map((l) => ({ ...l, vendedor: porTipo ? 'Principal' : l.vendedor, vendedor_linha: l.vendedor }))
    .sort((a, b) => String(a.vendedor).localeCompare(String(b.vendedor), 'pt-BR') || a.vendedor_linha.localeCompare(b.vendedor_linha, 'pt-BR') || a.data.localeCompare(b.data));
}

const RELATORIO_COMISSOES: RelatorioDef = {
  id: 'comissoes', titulo: 'Relatório de Comissões', elevor: 'RL_Comissoes.aspx', aviso: AVISO_NOTAS_SAIDA,
  ajuda: 'Liberada = baixas no período de títulos gerados a partir de pedidos (comissão pelo recebido). Pendente = o que ainda está em aberto nesses títulos, pelo vencimento. '
    + 'O percentual é o do vendedor do pedido (cadastro de Vendedores). Na demonstração os títulos de pedido são os das notas de saída de exemplo, ainda não recebidos: '
    + 'a Liberada fica vazia e a Pendente mostra o que está em aberto.',
  filtros: [
    { ...EMPRESA, largura: 448 },
    { nome: 'analise_vendedores', rotulo: 'Tipo de Análise dos Vendedores', tipo: 'opcoes', padrao: 'todos', obrigatorio: true, desabilitado: true,
      ajuda: 'No ERP o pedido só tem o vendedor principal (não há vendedor gerente). Todos os vendedores que aparecem são o principal; por isso a opção fica parada em Todos.',
      opcoes: ops(['principal', 'Principal'], ['todos', 'Todos'], ['gerente', 'Gerente']) },
    { nome: 'vendedor', rotulo: 'Vendedor', tipo: 'opcoes', opcoes: lista(VENDEDORES.map((v) => v.nome)), largura: 448 },
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: 'inicio_mes', par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: 'fim_mes' },
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'liberada', obrigatorio: true, opcoes: ops(['liberada', 'Liberada'], ['pendente', 'Pendente']) },
    { nome: 'analise', rotulo: 'Tipo Análise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
    { nome: 'agrupamento', rotulo: 'Tipo de Agrupamento dos Vendedores', tipo: 'opcoes', padrao: 'vendedor', obrigatorio: true,
      opcoes: ops(['vendedor', 'Vendedor'], ['tipo', 'Tipo de Vendedor (Gerente/Principal)']) },
    { nome: 'produtos', rotulo: 'Mostrar Produtos', tipo: 'caixa' },
    { nome: 'cidade', rotulo: 'Mostrar Cidade Cliente', tipo: 'caixa' },
    { nome: 'sem_comissao', rotulo: 'Não Mostrar Vendas Sem Comissão', tipo: 'caixa' },
    { nome: 'total_venda', rotulo: 'Mostrar Percentual e Valor Total Venda Comissionada', tipo: 'caixa' },
    // "Mais Opções:" do Elevor
    { nome: 'setor', rotulo: 'Setor', tipo: 'opcoes', opcoes: [], largura: 322, mais: true, desabilitado: true, ajuda: 'O ERP não guarda o setor do vendedor; este filtro não é usado.' },
    { nome: 'documento', rotulo: 'Documento', tipo: 'texto', largura: 178, mais: true, ajuda: 'Número do título (documento) gerado pelo pedido. Vários: separe por vírgula.' },
    { nome: 'cliente', rotulo: 'Cliente', tipo: 'opcoes', largura: 268, mais: true, opcoes: CLIENTES_PEDIDO.map((p) => ({ valor: String(p.codigo), rotulo: `${p.nome} (${p.codigo})` })) },
  ],
  quebra: (f) => (sintetica(f) && f.agrupamento !== 'tipo' ? undefined : 'vendedor'),
  colunas: [
    { nome: 'vendedor', rotulo: 'Vendedor' },
    { nome: 'vendedor_nome', rotulo: 'Vendedor', soSe: sintetica },
    { nome: 'vendedor_linha', rotulo: 'Vendedor', soSe: (f) => !sintetica(f) && f.agrupamento === 'tipo' },
    { nome: 'data', rotulo: 'Data', tipo: 'data', soSe: (f) => !sintetica(f) },
    { nome: 'pedido', rotulo: 'Pedido', tipo: 'inteiro', link: (l) => `/erp/pedidos/${l.pedido_id}`, soSe: (f) => !sintetica(f) },
    { nome: 'cliente', rotulo: 'Cliente', soSe: (f) => !sintetica(f) },
    { nome: 'cidade', rotulo: 'Cidade', soSe: (f) => !sintetica(f) && f.cidade === 'true' },
    { nome: 'produtos', rotulo: 'Produtos', soSe: (f) => !sintetica(f) && f.produtos === 'true' },
    { nome: 'titulo', rotulo: 'Título', soSe: (f) => !sintetica(f) },
    { nome: 'venda', rotulo: 'Total Venda', tipo: 'moeda', soSe: (f) => !sintetica(f) && f.total_venda === 'true' },
    { nome: 'recebido', rotulo: 'Valor Base', tipo: 'moeda', total: true },
    { nome: 'percentual', rotulo: 'Comissão %', tipo: 'percentual' },
    { nome: 'comissao', rotulo: 'Comissão', tipo: 'moeda', total: true },
  ],
  gerar: relatorioComissoes,
};

export const RELATORIOS_COMERCIAL: RelatorioDef[] = [RELATORIO_PEDIDOS, CARTEIRA_ENTREGAR, RELATORIO_EXPEDICOES, RELACAO_CANHOTOS, RELATORIO_COMISSOES];
export const relatorioComercial = (id: string | undefined) => RELATORIOS_COMERCIAL.find((r) => r.id === id) ?? null;
