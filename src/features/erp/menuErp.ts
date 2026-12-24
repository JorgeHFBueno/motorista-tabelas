import type { SvgIconComponent } from '@mui/icons-material';
import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import AreaChartOutlined from '@mui/icons-material/AreaChartOutlined';
import AssessmentOutlined from '@mui/icons-material/AssessmentOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import AttachMoneyOutlined from '@mui/icons-material/AttachMoneyOutlined';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import BalanceOutlined from '@mui/icons-material/BalanceOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import FactoryOutlined from '@mui/icons-material/FactoryOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import HandshakeOutlined from '@mui/icons-material/HandshakeOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import LocalOfferOutlined from '@mui/icons-material/LocalOfferOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import MonetizationOnOutlined from '@mui/icons-material/MonetizationOnOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import PeopleOutline from '@mui/icons-material/PeopleOutline';
import PersonOutline from '@mui/icons-material/PersonOutline';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import RadioButtonCheckedOutlined from '@mui/icons-material/RadioButtonCheckedOutlined';
import ReceiptOutlined from '@mui/icons-material/ReceiptOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined';
import TrendingUpOutlined from '@mui/icons-material/TrendingUpOutlined';
import TuneOutlined from '@mui/icons-material/TuneOutlined';

// Menu lateral do ERP (2026-11-25, pedido do responsável): a mesma árvore do menu do Elevor como o ERP do Samuel a montou
// (web/src/layout/menu.ts: grupos, ordem, nomes e ícones do Elevor, só com o que o ERP dele tem). O "Kardex" abre o Relatório
// de Kardex e o "Kardex (consulta)", a tela do Kardex (desde 2026-12-03, com o relatório). As Configurações dele viraram as do painel (2026-12-23): Usuários e
// acesso abre Cadastros > Usuários (as áreas por módulo do ERP), Alterar Senha abre o perfil, e a Auditoria lê erp-historico. O menu
// mostra só as telas que a pessoa abre (acessoErp.ts). Item com `para` abre a tela; sem `para` aparece "em breve".
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type ItemMenuErp = { rotulo: string; para?: string; icone?: SvgIconComponent; filhos?: ItemMenuErp[] };
export type ModuloErp = { rotulo: string; icone: SvgIconComponent; filhos: ItemMenuErp[] };

export const MENU_ERP: ModuloErp[] = [
  {
    rotulo: 'Cadastros', icone: BadgeOutlined, filhos: [
      { rotulo: 'Clientes', icone: PersonOutline, filhos: [
        { rotulo: 'Consulta de Clientes e Fornecedores', para: '/erp/pessoas' },
        { rotulo: 'Cadastro de Clientes e Fornecedores', para: '/erp/pessoas/novo' },
        { rotulo: 'Vendedores', para: '/erp/cad/vendedores' },
      ] },
      { rotulo: 'Produtos', icone: Inventory2Outlined, filhos: [
        { rotulo: 'Consulta de Produtos', para: '/erp/produtos' },
        { rotulo: 'Cadastro de Produtos', para: '/erp/produtos/novo' },
        { rotulo: 'Grupos de Produtos', para: '/erp/cad/grupos-produtos' },
        { rotulo: 'Unidades', para: '/erp/cad/unidades' }, { rotulo: 'Marcas', para: '/erp/cad/marcas' },
      ] },
      { rotulo: 'Fiscal', icone: AccountBalanceOutlined, filhos: [
        { rotulo: 'Naturezas de Operação', para: '/erp/cad/naturezas-operacao' }, { rotulo: 'Aliquotas Interestaduais', para: '/erp/cad/aliquotas-interestaduais' },
      ] },
      { rotulo: 'Financeiro', icone: PaymentsOutlined, filhos: [{ rotulo: 'Bancos/Caixa', para: '/erp/contas-bancarias' }, { rotulo: 'Plano de Contas', para: '/erp/plano-contas' },
        { rotulo: 'Tipos de Documentos', para: '/erp/tipos-documento' },
        { rotulo: 'Situações de Títulos', para: '/erp/situacoes-titulo' },
        { rotulo: 'Condições de Pagamento', para: '/erp/condicoes-pagamento' },
        { rotulo: 'Meios de Pagamento', para: '/erp/meios-pagamento' },
        { rotulo: 'Bandeiras de Cartão', para: '/erp/bandeiras-cartao' },
        { rotulo: 'Centros de Custo', para: '/erp/centros-custo' },
        { rotulo: 'Sub Centros de Custo', para: '/erp/subcentros-custo' },
        { rotulo: 'Históricos', para: '/erp/historicos' }] },
      { rotulo: 'Empresas', icone: BusinessOutlined, filhos: [{ rotulo: 'Consulta de Empresas', para: '/erp/empresas' }] },
      { rotulo: 'Cidades', icone: PlaceOutlined, filhos: [{ rotulo: 'Cidades', para: '/erp/cad/cidades' }] },
      { rotulo: 'Obras', icone: ApartmentOutlined, filhos: [
        { rotulo: 'Consulta de Obras', para: '/erp/obras' }, { rotulo: 'Cadastro de Obras', para: '/erp/obras/novo' }, { rotulo: 'Fases da Obra', para: '/erp/cad/fases-obra' },
      ] },
      { rotulo: 'Motivos', icone: LocalOfferOutlined, filhos: [{ rotulo: 'Motivos', para: '/erp/cad/motivos' }] },
      { rotulo: 'Mensagens', icone: ChatOutlined, filhos: [{ rotulo: 'Mensagens', para: '/erp/cad/mensagens' }] },
    ],
  },
  {
    rotulo: 'Comercial', icone: HandshakeOutlined, filhos: [
      { rotulo: 'Notas', icone: DescriptionOutlined, filhos: [
        { rotulo: 'Emissão de Nota Fiscal', para: '/erp/notas/emissao' },
        { rotulo: 'Entrada de Fornecedor', para: '/erp/notas/entrada' },
        { rotulo: 'Consulta de Notas', para: '/erp/notas' },
        { rotulo: 'Controle de Entregas', para: '/erp/notas/entregas' },
        { rotulo: 'Notas em Trânsito', para: '/erp/notas/transito' },
        { rotulo: 'Notas Recebidas', para: '/erp/notas/recebidas' },
        { rotulo: 'Relação de Canhotos', para: '/erp/comercial/relatorios/relacao-canhotos' },
      ] },
      { rotulo: 'Pedidos', icone: AssignmentOutlined, filhos: [
        { rotulo: 'Novo Pedido', para: '/erp/pedidos/novo' },
        { rotulo: 'Consulta de Pedidos', para: '/erp/pedidos' },
        { rotulo: 'Relatórios de Pedidos', para: '/erp/comercial/relatorios/pedidos' },
        { rotulo: 'Painel de Pedidos', para: '/erp/pedidos/painel' },
        { rotulo: 'Configurador de Status', para: '/erp/cad/status-pedido' },
        { rotulo: 'Carteira a Entregar', para: '/erp/comercial/relatorios/carteira-entregar' },
      ] },
      { rotulo: 'Preços', icone: AttachMoneyOutlined, filhos: [{ rotulo: 'Tabelas de Preços', para: '/erp/cad/tabelas-preco' }] },
      { rotulo: 'Comissões', icone: PeopleOutline, filhos: [
        { rotulo: 'Relatório de Comissões', para: '/erp/comercial/relatorios/comissoes' },
        { rotulo: 'Vendedores (percentual)', para: '/erp/cad/vendedores' },
      ] },
      { rotulo: 'Expedição', icone: LocalShippingOutlined, filhos: [
        { rotulo: 'Expedições', para: '/erp/expedicoes' },
        { rotulo: 'Nova Expedição', para: '/erp/expedicoes/nova' },
        { rotulo: 'Relatório de Expedições', para: '/erp/comercial/relatorios/expedicoes' },
      ] },
    ],
  },
  {
    rotulo: 'Estoques', icone: Inventory2Outlined, filhos: [
      { rotulo: 'Relatórios', icone: AssignmentOutlined, filhos: [
        { rotulo: 'Relação de Notas', para: '/erp/estoques/relatorios/notas' },
        { rotulo: 'Conferência de Estoques', para: '/erp/estoques' },
        { rotulo: 'Posição de Estoque (valor)', para: '/erp/estoques/relatorios/posicao' },
        { rotulo: 'Kardex', para: '/erp/estoques/relatorios/kardex' },
        { rotulo: 'Kardex (consulta)', para: '/erp/estoques/kardex' },
        { rotulo: 'Curva ABC', para: '/erp/estoques/relatorios/curva-abc' },
        { rotulo: 'Giro de Estoque', para: '/erp/estoques/relatorios/giro' },
        { rotulo: 'Relatório de Produtos sem Giro', para: '/erp/estoques/relatorios/sem-giro' },
        { rotulo: 'Relação de Acertos', para: '/erp/estoques/relatorios/acertos' },
      ] },
      { rotulo: 'Contagem', icone: RadioButtonCheckedOutlined, filhos: [
        { rotulo: 'Consulta Contagem de Produtos/Volumes', para: '/erp/estoques/contagens' },
        { rotulo: 'Nova Contagem Produtos/Volumes', para: '/erp/estoques/contagens/nova' },
      ] },
      { rotulo: 'Acerto de Estoque', para: '/erp/estoques/acerto', icone: TuneOutlined },
    ],
  },
  {
    rotulo: 'Financeiro', icone: PaymentsOutlined, filhos: [
      { rotulo: 'Contas a Pagar/Receber', icone: AttachMoneyOutlined, filhos: [
        { rotulo: 'Consulta Títulos', para: '/erp/titulos' },
        { rotulo: 'Lançamento de Títulos', para: '/erp/titulos/novo' },
        { rotulo: 'Baixa de Títulos', para: '/erp/baixa' },
        { rotulo: 'Relatórios de Contas a Pagar/Receber', para: '/erp/financeiro/relatorios/contas-pagar-receber' },
        { rotulo: 'Pagamentos e Recebimentos', para: '/erp/financeiro/relatorios/pagamentos-recebimentos' },
        { rotulo: 'Exclusão de Baixas', para: '/erp/exclusao-baixas' },
      ] },
      { rotulo: 'Bancos/Caixa', icone: MonetizationOnOutlined, filhos: [
        { rotulo: 'Bancos/Caixa', para: '/erp/bancos' },
        { rotulo: 'Conciliação Bancária', para: '/erp/financeiro/conciliacao' },
        { rotulo: 'Regras de Lançamento Automático', para: '/erp/cad/regras-conciliacao' },
        { rotulo: 'Saldos', para: '/erp/financeiro/relatorios/saldos-bancarios' },
        { rotulo: 'Pendências de Conciliação', para: '/erp/financeiro/relatorios/pendencias-conciliacao' },
      ] },
      { rotulo: 'Cheques', icone: AccountBalanceWalletOutlined, filhos: [
        { rotulo: 'Inclusão Cheques', para: '/erp/cheques/novo' },
        { rotulo: 'Consulta de Cheques', para: '/erp/cheques' },
        { rotulo: 'Status de Cheques', para: '/erp/cheques/status' },
      ] },
      { rotulo: 'Fluxo Caixa', icone: TrendingUpOutlined, filhos: [
        { rotulo: 'Projeções', para: '/erp/financeiro/projecoes' },
        { rotulo: 'Relatório', para: '/erp/financeiro/relatorios/fluxo-caixa' },
      ] },
      { rotulo: 'Adiantamentos/ Empréstimos', icone: SwapHorizOutlined, filhos: [{ rotulo: 'Adiantamentos/ Empréstimos', para: '/erp/adiantamentos' }] },
      { rotulo: 'Recibos', icone: ReceiptOutlined, filhos: [{ rotulo: 'Consulta de Recibos', para: '/erp/recibos' }] },
      { rotulo: 'Orçamento', icone: CalculateOutlined, filhos: [{ rotulo: 'Orçamento Financeiro', para: '/erp/financeiro/orcamento' }] },
      { rotulo: 'Orçado × Realizado', icone: BalanceOutlined, filhos: [{ rotulo: 'Orçado × Realizado', para: '/erp/financeiro/relatorios/orcado-realizado' }] },
    ],
  },
  {
    // Contábil (2026-12-15): a contabilidade do Elevor, só consulta (o ERP ainda não gera lançamentos).
    rotulo: 'Contábil', icone: AccountBalanceOutlined, filhos: [
      { rotulo: 'Contabilidade', icone: BalanceOutlined, filhos: [
        { rotulo: 'Consulta de Lançamentos', para: '/erp/contabilidade' },
        { rotulo: 'Razão', para: '/erp/contabilidade/relatorios/razao' },
        { rotulo: 'Balancete', para: '/erp/contabilidade/relatorios/balancete' },
        { rotulo: 'DRE Contábil', para: '/erp/contabilidade/relatorios/dre-contabil' },
      ] },
    ],
  },
  {
    rotulo: 'Produção', icone: FactoryOutlined, filhos: [
      { rotulo: 'Produção (MRP)', icone: FactoryOutlined, filhos: [
        { rotulo: 'Lançamento de Produção', para: '/erp/producoes/novo' },
        { rotulo: 'Consulta de Produções', para: '/erp/producoes' },
        { rotulo: 'Painel de Produções', para: '/erp/producoes/painel' },
        { rotulo: 'Relatório de Produções', para: '/erp/producao/relatorios/producoes' },
        { rotulo: 'Relatório de Produtos/Componentes', para: '/erp/producao/relatorios/produtos-componentes' },
        { rotulo: 'Configurador de Status', para: '/erp/cad/status-producao' },
        { rotulo: 'Consumo Previsto × Real', para: '/erp/producao/relatorios/consumo-previsto-real' },
      ] },
    ],
  },
  {
    rotulo: 'Gerencial', icone: TrendingUpOutlined, filhos: [
      { rotulo: 'Painéis', icone: AreaChartOutlined, filhos: [{ rotulo: 'Painel Gerencial', para: '/erp/painel' }, { rotulo: 'Painel da Base', para: '/erp/painel-base' }] },
      { rotulo: 'Relatórios', icone: AssignmentOutlined, filhos: [
        { rotulo: 'Análise de Despesas e Receitas', para: '/erp/financeiro/relatorios/analise-despesas-receitas' },
        { rotulo: 'Todos os relatórios', para: '/erp/relatorios' },
      ] },
      { rotulo: 'DRE Financeiro', icone: AssessmentOutlined, para: '/erp/financeiro/relatorios/dre' },
    ],
  },
  {
    rotulo: 'Configurações', icone: SettingsOutlined, filhos: [
      { rotulo: 'Usuários e acesso', icone: PeopleOutline, para: '/cadastros/editar/usuarios' },
      { rotulo: 'Auditoria', icone: HistoryOutlined, para: '/erp/conf/auditoria' },
      { rotulo: 'Alterar Senha', icone: KeyOutlined, para: '/perfil' },
    ],
  },
];

/** O menu só com as telas que a pessoa abre; grupo e módulo vazios saem. */
export function menuPermitido(abre: (para: string) => boolean): ModuloErp[] {
  const filtrar = (itens: ItemMenuErp[]): ItemMenuErp[] => itens.flatMap((i) => {
    if (!i.filhos) return !i.para || abre(i.para) ? [i] : [];
    const filhos = filtrar(i.filhos);
    return filhos.length ? [{ ...i, filhos }] : [];
  });
  return MENU_ERP.map((m) => ({ ...m, filhos: filtrar(m.filhos) })).filter((m) => m.filhos.length);
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const combinaBusca = (rotulo: string, busca: string) => semAcento(rotulo).includes(semAcento(busca.trim()));

/** Caminho (rótulos, do módulo até o item) da tela atual, para o menu abrir já nele; vazio se a tela não está no menu. */
export function caminhoDaTela(pathname: string): string[] {
  // A ficha (/erp/pessoas/1021) fica sob a consulta; "novo"/"nova" têm item próprio.
  const casa = (para: string) => pathname === para || (!/\/(novo|nova)$/.test(para) && pathname.startsWith(`${para}/`) && !/\/(novo|nova)$/.test(pathname));
  let melhor: string[] = [];
  let tamanho = 0;
  const achar = (itens: ItemMenuErp[], pai: string[]) => {
    for (const i of itens) {
      const caminho = [...pai, i.rotulo];
      if (i.para && casa(i.para) && i.para.length > tamanho) { melhor = caminho; tamanho = i.para.length; }
      if (i.filhos) achar(i.filhos, caminho);
    }
  };
  for (const m of MENU_ERP) achar(m.filhos, [m.rotulo]);
  return melhor;
}
