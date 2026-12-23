import { FIM_DO_MES as FIM, INICIO_DO_MES as INICIO } from '../diaDosDados';
import type { FiltroRel, RelatorioDef, Valores } from '../estoques/relatoriosEstoque';
import { FRETES_NFE, linkDaNota } from '../notas/notasRegras';
import { UFS } from '../pessoas/pessoasExemplo';

// Relatórios do Comercial (2026-12-02; dados reais desde 2026-12-23): as definições do ERP do Samuel (server/src/erp/relatorios/comercial.ts:
// pedidos, a RL_Pedidos do Elevor; carteira_entregar, só do ERP; expedições, canhotos e comissões), na tela de relatório do ERP
// (ErpRelatorioEstoquePage.tsx, em /erp/comercial/relatorios/:relatorio). O período abre no último mês do backup, e o filtro sem dado no
// Elevor aparece desligado. As contas ficam em relatoriosComercialRegras.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

/** A leitura importa o Firebase: carregada só ao Gerar, para as definições seguirem puras nos testes e no índice de relatórios. */
const leitura = () => import('./relatoriosComercialLeitura');

const AVISO = 'Dados reais do Elevor (backup de 18/03/2026), só para consulta.';
const ops = (...pares: Array<[string, string]>) => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const PESSOA = 'O código ou parte do nome.';
const EMPRESA: FiltroRel = { nome: 'empresa', rotulo: 'Empresa', tipo: 'opcoes', catalogo: 'empresas', largura: 448 };
const VENDEDOR: FiltroRel = { nome: 'vendedor', rotulo: 'Vendedor', tipo: 'opcoes', catalogo: 'vendedores', largura: 448 };
const OBRA: FiltroRel = { nome: 'subcentro', rotulo: 'Obra (subcentro)', tipo: 'opcoes', catalogo: 'subcentros-custo', largura: 448 };
const STATUS: FiltroRel = { nome: 'status', rotulo: 'Status', tipo: 'opcoes', catalogo: 'status-pedido', largura: 361 };
const CLIENTE: FiltroRel = { nome: 'cliente', rotulo: 'Cliente', tipo: 'texto', largura: 448, ajuda: PESSOA };
const TRANSPORTADOR: FiltroRel = { nome: 'transportador', rotulo: 'Transportador', tipo: 'texto', largura: 448, ajuda: PESSOA };

// ---------------- Relatório de Pedidos (RL_Pedidos) ----------------

const analitica = (f: Valores) => f.tipo_analise !== 'sintetica';
const mostra = (caixa: string) => (f: Valores) => analitica(f) && f[caixa] === 'true';
const SEM_DADO = 'O Elevor não tem esse dado; o filtro não é usado.';

const RELATORIO_PEDIDOS: RelatorioDef = {
  id: 'pedidos', titulo: 'Relatório de Pedidos', elevor: 'RL_Pedidos.aspx', aviso: AVISO,
  ajuda: 'Itens de pedido no período, com o que já foi entregue e o saldo. Análise agrupa com subtotal; Sintética mostra só os totais de cada grupo. '
    + 'Faturamento: Faturados = pedidos com quantidade em nota não cancelada. Banco: o do pedido ou o da Forma de Pagamento. '
    + 'As caixas "Mostrar..." acrescentam colunas (Analítica). Com o Número Pedido, o período não conta.',
  filtros: [
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'V', obrigatorio: true, opcoes: ops(['C', 'Compra'], ['V', 'Venda'], ['T', 'Todos']) },
    { ...EMPRESA, largura: 1015 },
    { ...CLIENTE, largura: 967 },
    { nome: 'categoria', rotulo: 'Categoria', tipo: 'opcoes', opcoes: [], largura: 1017, desabilitado: true, ajuda: SEM_DADO },
    { nome: 'grupo', rotulo: 'Grupo', tipo: 'opcoes', catalogo: 'grupos-produtos', largura: 1015, ajuda: 'Com os grupos que estão dentro dele.' },
    { nome: 'marca', rotulo: 'Marca', tipo: 'texto', largura: 967 },
    { nome: 'produto', rotulo: 'Produto', tipo: 'texto', largura: 971, ajuda: 'O código ou parte da descrição.' },
    { nome: 'fornecedor', rotulo: 'Fornecedor do Produto', tipo: 'opcoes', opcoes: [], largura: 971, desabilitado: true, ajuda: 'O índice dos produtos não guarda o fornecedor; o filtro não é usado.' },
    { ...VENDEDOR, largura: 1015 },
    { nome: 'periodo', rotulo: 'Período', tipo: 'opcoes', padrao: 'data', obrigatorio: true, largura: 363, par: 'de', opcoes: ops(['data', 'Emissão'], ['entrega', 'Entrega']) },
    { nome: 'de', rotulo: '', tipo: 'data', padrao: INICIO, par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: FIM },
    { nome: 'numero', rotulo: 'Número Pedido', tipo: 'texto', largura: 319, par: 'numero_origem' },
    { nome: 'numero_origem', rotulo: 'Número/Item Origem:', tipo: 'texto', largura: 157, par: 'item_origem', desabilitado: true },
    { nome: 'item_origem', rotulo: '', tipo: 'texto', largura: 157, desabilitado: true },
    { nome: 'rota', rotulo: 'Rotas de Entrega', tipo: 'opcoes', opcoes: [], largura: 317, par: 'regiao', desabilitado: true, ajuda: SEM_DADO },
    { nome: 'regiao', rotulo: 'Região:', tipo: 'opcoes', opcoes: [], largura: 361, desabilitado: true },
    STATUS,
    { nome: 'frete_conta', rotulo: 'Frete por Conta', tipo: 'opcoes', opcoes: ops(...Object.entries(FRETES_NFE)), largura: 1017 },
    { nome: 'situacao', rotulo: 'Situação', tipo: 'opcoes', padrao: 'normal', obrigatorio: true, par: 'faturamento', opcoes: ops(['normal', 'Normal'], ['cancelado', 'Cancelada']) },
    { nome: 'faturamento', rotulo: 'Faturamento:', tipo: 'opcoes', padrao: 'pendentes', obrigatorio: true,
      opcoes: ops(['geral', 'Geral'], ['pendentes', 'Pendentes'], ['faturados', 'Faturados']) },
    { nome: 'tipo_analise', rotulo: 'Tipo Análise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
    { nome: 'quebra', rotulo: 'Análise', tipo: 'opcoes', padrao: 'cliente', obrigatorio: true, radio: true,
      opcoes: ops(['produto', 'Produto'], ['cliente', 'Cliente/Forn'], ['pedido', 'Pedido'], ['entrega', 'Data Entrega'], ['obra', 'Obra']) },
    // ---- Mais Opções (na ordem do Elevor) ----
    { nome: 'banco', rotulo: 'Banco', tipo: 'opcoes', catalogo: 'contas-bancarias', largura: 1015, mais: true },
    { nome: 'centro', rotulo: 'Centros de Custo', tipo: 'opcoes', catalogo: 'centros-custo', largura: 971, mais: true },
    { nome: 'uf', rotulo: 'Estado', tipo: 'opcoes', opcoes: UFS.map((u) => ({ valor: u, rotulo: u })), largura: 200, mais: true },
    { nome: 'natureza', rotulo: 'Naturezas de Operação', tipo: 'opcoes', catalogo: 'naturezas-operacao', largura: 783, par: 'compras', mais: true },
    { nome: 'compras', rotulo: 'Compras', tipo: 'caixa', par: 'vendas', mais: true },
    { nome: 'vendas', rotulo: 'Vendas', tipo: 'caixa', mais: true },
    { nome: 'financeiro', rotulo: 'Situação do Financeiro', tipo: 'opcoes', radio: true, mais: true, desabilitado: true,
      ajuda: 'O Elevor não liga nenhum título ao pedido (só às notas dele, na ficha); o filtro não é usado.',
      opcoes: ops(['pago', 'Pago'], ['nao_pago', 'Não Pago'], ['nao_pago_gerado', 'Não Pago(Gerado Financeiro)'], ['parcial', 'Pago Parcial']) },
    { nome: 'mostrar_total', rotulo: 'Mostrar Total Pedido', tipo: 'caixa', mais: true },
    { nome: 'mostrar_notas', rotulo: 'Mostrar Notas', tipo: 'caixa', mais: true },
    { nome: 'mostrar_obs', rotulo: 'Mostrar OBS', tipo: 'caixa', mais: true },
    { nome: 'mostrar_vencimento', rotulo: 'Mostrar Vencimento', tipo: 'caixa', mais: true, ajuda: 'Os vencimentos da Forma de Pagamento do pedido.' },
    { nome: 'mostrar_producao', rotulo: 'Mostrar Produção', tipo: 'caixa', mais: true, ajuda: 'As OPs do pedido que produzem o item.' },
    { nome: 'agrupar_vendedor', rotulo: 'Agrupar por Vendedor', tipo: 'caixa', mais: true },
    { nome: 'sem_frete', rotulo: 'Desconsiderar valor do Frete', tipo: 'caixa', mais: true, ajuda: 'No Total Pedido.' },
    // do ERP (o Elevor não tem): obra do pedido e situação da entrega
    { ...OBRA, mais: true },
    { nome: 'opcao', rotulo: 'Entrega', tipo: 'opcoes', mais: true, opcoes: ops(['pendentes', 'Pendentes'], ['entregues', 'Entregues']) },
  ],
  quebra: (f) => (analitica(f) ? 'grupo' : undefined),
  colunas: [
    { nome: 'grupo', rotulo: 'Grupo', soSe: analitica },
    { nome: 'item_grupo', rotulo: 'Análise', soSe: (f) => !analitica(f) },
    { nome: 'numero', rotulo: 'Pedido', link: (l) => `/erp/pedidos/${l.pedido_id}`, soSe: analitica },
    { nome: 'data', rotulo: 'Emissão', tipo: 'data', soSe: analitica },
    { nome: 'entrega', rotulo: 'Entrega', tipo: 'data', soSe: analitica },
    { nome: 'cliente', rotulo: 'Cliente', soSe: analitica },
    { nome: 'status', rotulo: 'Status', soSe: analitica },
    { nome: 'produto', rotulo: 'Produto', soSe: analitica },
    { nome: 'quantidade', rotulo: 'Qtd', tipo: 'decimal', total: true },
    { nome: 'entregue', rotulo: 'Entregue', tipo: 'decimal', total: true },
    { nome: 'saldo', rotulo: 'Saldo', tipo: 'decimal', total: true },
    { nome: 'valor_unitario', rotulo: 'Valor Uni.', tipo: 'moeda', soSe: analitica },
    { nome: 'valor_total', rotulo: 'Total', tipo: 'moeda', total: true },
    { nome: 'valor_saldo', rotulo: 'Total a entregar', tipo: 'moeda', total: true },
    { nome: 'total_pedido', rotulo: 'Total Pedido', tipo: 'moeda', soSe: mostra('mostrar_total') },
    { nome: 'vencimentos', rotulo: 'Vencimento', soSe: mostra('mostrar_vencimento') },
    { nome: 'notas', rotulo: 'Notas', soSe: mostra('mostrar_notas') },
    { nome: 'producao', rotulo: 'Produção', soSe: mostra('mostrar_producao') },
    { nome: 'obs', rotulo: 'OBS', soSe: mostra('mostrar_obs') },
  ],
  carregar: async (f) => (await leitura()).gerarPedidos(f),
};

// ---------------- Carteira a Entregar (por obra e fase) ----------------

const CARTEIRA_ENTREGAR: RelatorioDef = {
  id: 'carteira-entregar', titulo: 'Carteira a Entregar (por obra e fase)', elevor: '(só do ERP)', aviso: AVISO,
  ajuda: 'O que ainda falta entregar dos pedidos de venda, por obra (o subcentro do pedido) e fase da obra, com o que já está em carga (expedição aberta). '
    + 'Os pedidos no status Finalizado ficam fora; os orçamentos e as propostas entram (filtre pelo Status). O entregue de cada fase sai das cargas finalizadas.',
  filtros: [
    EMPRESA, OBRA, CLIENTE, STATUS,
    { nome: 'ate', rotulo: 'Entrega até', tipo: 'data', ajuda: 'Só 3 pedidos do Elevor têm data de entrega: com este filtro, os sem data ficam fora.' },
  ],
  quebra: 'obra',
  colunas: [
    { nome: 'obra', rotulo: 'Obra' }, { nome: 'fase', rotulo: 'Fase' }, { nome: 'numero', rotulo: 'Pedido', link: (l) => `/erp/pedidos/${l.pedido_id}` },
    { nome: 'status', rotulo: 'Status' }, { nome: 'entrega', rotulo: 'Entrega', tipo: 'data' }, { nome: 'produto', rotulo: 'Produto' },
    { nome: 'quantidade', rotulo: 'Qtd Pedido', tipo: 'decimal' }, { nome: 'entregue', rotulo: 'Entregue', tipo: 'decimal' },
    { nome: 'em_carga', rotulo: 'Em carga', tipo: 'decimal' }, { nome: 'falta', rotulo: 'Falta', tipo: 'decimal', total: true },
  ],
  carregar: async (f) => (await leitura()).gerarCarteira(f),
};

// ---------------- Relatório de Expedições (2026-12-02) ----------------

const RELATORIO_EXPEDICOES: RelatorioDef = {
  id: 'expedicoes', titulo: 'Relatório de Expedições', elevor: 'CL_Expedicao.aspx', aviso: AVISO,
  ajuda: 'Cargas do período, pela data da expedição, com os pedidos, as obras (os subcentros dos pedidos) e a quantidade.',
  filtros: [
    EMPRESA,
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: INICIO, par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: FIM },
    { nome: 'status', rotulo: 'Status', tipo: 'opcoes', opcoes: ops(['aberta', 'Aberto'], ['finalizada', 'Finalizado']) },
    TRANSPORTADOR,
  ],
  colunas: [
    { nome: 'numero', rotulo: 'Nº', tipo: 'inteiro', link: (l) => `/erp/expedicoes/${l.id}` }, { nome: 'data', rotulo: 'Data', tipo: 'data' },
    { nome: 'saida', rotulo: 'Saída', tipo: 'data' }, { nome: 'status', rotulo: 'Status' }, { nome: 'transportador', rotulo: 'Transportador' },
    { nome: 'placa', rotulo: 'Placa' }, { nome: 'pedidos', rotulo: 'Pedidos' }, { nome: 'clientes', rotulo: 'Clientes' }, { nome: 'obras', rotulo: 'Obras' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'decimal', total: true }, { nome: 'observacao', rotulo: 'Observação' },
  ],
  carregar: async (f) => (await leitura()).gerarExpedicoes(f),
};

// ---------------- Relação de Canhotos (2026-12-02) ----------------

const canhotos = (f: Valores) => f.tipo_impressao !== 'etiquetas';
const RELACAO_CANHOTOS: RelatorioDef = {
  id: 'relacao-canhotos', titulo: 'Relação de Canhotos', elevor: 'RL_RelacaoCanhotos.aspx', aviso: AVISO,
  ajuda: 'Notas não canceladas do período, para imprimir e colher a data e a assinatura de quem recebeu (Canhotos) ou para etiquetar (Etiquetas Endereços). '
    + 'O transportador é o da nota; sem ele, o das expedições dos pedidos dela. Compras/Vendas restringem pela natureza; sem nenhuma marcada, entram todas.',
  filtros: [
    { ...EMPRESA, largura: 300 },
    { ...CLIENTE, rotulo: 'Cliente/Forn' },
    { ...TRANSPORTADOR, largura: 541 },
    VENDEDOR,
    { nome: 'numero', rotulo: 'Numero Nota', tipo: 'texto', largura: 100, ajuda: 'Um número ou vários, separados por vírgula. Com eles, o período não conta.' },
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: INICIO, par: 'ate' },
    { nome: 'ate', rotulo: 'à', tipo: 'data', padrao: FIM },
    { nome: 'tipo_impressao', rotulo: 'Tipo Impressão', tipo: 'opcoes', padrao: 'canhotos', obrigatorio: true, opcoes: ops(['canhotos', 'Canhotos'], ['etiquetas', 'Etiquetas Endereços']) },
    { nome: 'agrupar', rotulo: 'Agrupar por Transportador', tipo: 'caixa', padrao: 'true' },
    { nome: 'natureza', rotulo: 'Naturezas', tipo: 'opcoes', catalogo: 'naturezas-operacao', largura: 448, par: 'compras' },
    { nome: 'compras', rotulo: 'Compras', tipo: 'caixa', par: 'vendas' },
    { nome: 'vendas', rotulo: 'Vendas', tipo: 'caixa' },
  ],
  quebra: (f) => (f.agrupar === 'true' ? 'grupo_transportador' : undefined),
  colunas: [
    { nome: 'grupo_transportador', rotulo: 'Transportador', soSe: (f) => f.agrupar === 'true' },
    { nome: 'numero', rotulo: 'Nota', link: (l) => linkDaNota(String(l.id)) },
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
  carregar: async (f) => (await leitura()).gerarCanhotos(f),
};

// ---------------- Relatório de Comissões (2026-12-02) ----------------

const sintetica = (f: Valores) => f.analise === 'sintetica';
const RELATORIO_COMISSOES: RelatorioDef = {
  id: 'comissoes', titulo: 'Relatório de Comissões', elevor: 'RL_Comissoes.aspx', aviso: AVISO,
  ajuda: 'Liberada = baixas no período (comissão pelo recebido); Pendente = o que ainda está em aberto, pelo vencimento; o percentual é o do vendedor (cadastro de Vendedores). '
    + 'Hoje nenhum vendedor tem percentual no cadastro, e por isso não há comissão a mostrar.',
  filtros: [
    EMPRESA, VENDEDOR,
    { nome: 'de', rotulo: 'Período', tipo: 'data', padrao: INICIO, par: 'ate' },
    { nome: 'ate', rotulo: 'a', tipo: 'data', padrao: FIM },
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'opcoes', padrao: 'liberada', obrigatorio: true, opcoes: ops(['liberada', 'Liberada'], ['pendente', 'Pendente']) },
    { nome: 'analise', rotulo: 'Tipo Análise', tipo: 'opcoes', padrao: 'analitica', obrigatorio: true, opcoes: ops(['analitica', 'Analítica'], ['sintetica', 'Sintética']) },
  ],
  quebra: (f) => (sintetica(f) ? undefined : 'vendedor'),
  colunas: [
    { nome: 'vendedor', rotulo: 'Vendedor' }, { nome: 'data', rotulo: 'Data', tipo: 'data', soSe: (f) => !sintetica(f) },
    { nome: 'pedido', rotulo: 'Pedido', soSe: (f) => !sintetica(f) }, { nome: 'cliente', rotulo: 'Cliente', soSe: (f) => !sintetica(f) },
    { nome: 'titulo', rotulo: 'Título', soSe: (f) => !sintetica(f) }, { nome: 'recebido', rotulo: 'Valor Base', tipo: 'moeda', total: true },
    { nome: 'percentual', rotulo: 'Comissão %', tipo: 'percentual' }, { nome: 'comissao', rotulo: 'Comissão', tipo: 'moeda', total: true },
  ],
  carregar: async () => (await leitura()).gerarComissoes(),
};

export const RELATORIOS_COMERCIAL: RelatorioDef[] = [RELATORIO_PEDIDOS, CARTEIRA_ENTREGAR, RELATORIO_EXPEDICOES, RELACAO_CANHOTOS, RELATORIO_COMISSOES];
export const relatorioComercial = (id: string | undefined) => RELATORIOS_COMERCIAL.find((r) => r.id === id) ?? null;
