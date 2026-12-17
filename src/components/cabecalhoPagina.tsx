import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { matchPath, useLocation } from 'react-router-dom';

// Title of the current page, shown in the header (same model as the client portal). Each route has a default here; a page
// whose title depends on its data (a vehicle, a checklist) sets it with useTituloPagina. Only the Home has a subtitle.
// A page with a logo shows it instead of the title text (the title stays as the image's alt).
// The list is also the map of pages used by the header's back button (rotaAnterior).
export type TituloPagina = { titulo: string; subtitulo?: string; logo?: string };

// Logo do Friday (texto branco para o cabeçalho escuro) em todas as telas do Friday.
const FRIDAY = { titulo: 'Friday', logo: '/logo-friday.png' };
// Abastecedora Ledur logo (white with an amber shadow) on the fuel pages.
const ABASTECEDORA = { logo: '/logo-abastecedora-ledur.svg' };

const TITULOS: Array<{ padrao: string } & TituloPagina> = [
  // /login has no title: the header shows the logo there.
  { padrao: '/', titulo: 'Bem-vindo ao painel', subtitulo: 'Escolha uma área para começar a trabalhar.' },
  { padrao: '/perfil', titulo: 'Meu perfil' },
  { padrao: '/friday', ...FRIDAY },
  { padrao: '/friday/meu-trabalho', ...FRIDAY },
  { padrao: '/friday/arquivo', ...FRIDAY },
  { padrao: '/friday/importar-monday', ...FRIDAY },
  { padrao: '/friday/quadros/:id', ...FRIDAY },
  { padrao: '/friday/quadros/:id/automacoes', ...FRIDAY },
  // Any other Friday screen (e.g. /friday/historico) also gets the logo instead of falling back to the Ledur logo.
  { padrao: '/friday/*', ...FRIDAY },
  // Cronograma logos (hourglass): "Engenharia · Ledur" here, "Frota · Ledur" on the logistics one.
  { padrao: '/engenharia/cronograma', titulo: 'Cronograma de Obras', logo: '/logo-cronograma-engenharia.svg' },
  { padrao: '/engenharia/obras', titulo: 'Obras' },
  { padrao: '/engenharia/obras/:id', titulo: 'Detalhes da Obra' },
  { padrao: '/dev', titulo: 'DEV' },
  { padrao: '/the-manuscript/*', titulo: 'The Manuscript' },
  { padrao: '/logistica/combustivel/registros', titulo: 'Registros de combustível', ...ABASTECEDORA },
  { padrao: '/logistica/combustivel/registros/novo', titulo: 'Lançamento de combustível' },
  { padrao: '/cadastros/usuarios/novo', titulo: 'Cadastro de usuários' },
  { padrao: '/cadastros/editar/usuarios', titulo: 'Usuários' },
  { padrao: '/cadastros/apis', titulo: 'APIs' },
  { padrao: '/cadastros/uso', titulo: 'Uso do sistema' },
  { padrao: '/mecanica/veiculos', titulo: 'Veículos' },
  { padrao: '/mecanica/veiculos/:id', titulo: 'Detalhes do Veículo' },
  { padrao: '/mecanica/viagens', titulo: 'Viagens' },
  { padrao: '/mecanica/checklists', titulo: 'Registros' },
  { padrao: '/mecanica/checklists/:id', titulo: 'Checklist' },
  { padrao: '/mecanica/manutencoes', titulo: 'Registros' },
  { padrao: '/mecanica/manutencoes/:id', titulo: 'Manutenção' },
  { padrao: '/mecanica/lista-rapida', titulo: 'Registros' },
  { padrao: '/mecanica/cronograma', titulo: 'Cronograma Mecânica' },
  { padrao: '/logistica/kpi', titulo: 'KPI da frota' },
  { padrao: '/logistica/combustivel/bombas', titulo: 'Bombas', ...ABASTECEDORA },
  { padrao: '/logistica/cronograma', titulo: 'Cronograma Logístico', logo: '/logo-cronograma-frota.svg' },
  { padrao: '/comercial', titulo: 'Painel comercial' },
  { padrao: '/comercial/negocios', titulo: 'Negócios' },
  { padrao: '/comercial/contatos', titulo: 'Contatos comerciais' },
  { padrao: '/gestao/projetos', titulo: 'Projetos Estratégicos' },
  { padrao: '/gestao/faturamento', titulo: 'Faturamento' },
  { padrao: '/compras/painel', titulo: 'Compras' },
  { padrao: '/compras/cotacoes', titulo: 'Cotações' },
  { padrao: '/compras/pedidos', titulo: 'Pedidos de compra' },
  { padrao: '/gestao/resultado-obras', titulo: 'Resultado por obra' },
  { padrao: '/gestao/dashboard-financeiro', titulo: 'Dashboard financeiro' },
  { padrao: '/almoxarifado/manutencoes', titulo: 'Manutenções do almoxarifado' },
  { padrao: '/almoxarifado/movimentacao', titulo: 'Movimentação do almoxarifado' },
  { padrao: '/almoxarifado/maquinas', titulo: 'Máquinas do almoxarifado' },
  { padrao: '/escritorio/controle', titulo: 'Controle do escritório' },
  { padrao: '/automacoes', titulo: 'Central dos robôs' },
  // Marca ERP Ledur (2026-11-27): ERP em traço e o círculo em degradê entrando na seta do L da Ledur.
  { padrao: '/erp', titulo: 'ERP', logo: '/logo-erp-ledur.svg' },
  // Títulos das telas do Elevor.
  { padrao: '/erp/pessoas', titulo: 'Consulta de Clientes e Fornecedores' },
  { padrao: '/erp/pessoas/:codigo', titulo: 'Cadastro de Clientes e Fornecedores' },
  { padrao: '/erp/produtos', titulo: 'Consulta de Produtos' },
  { padrao: '/erp/produtos/:codigo', titulo: 'Cadastro de Produtos' },
  { padrao: '/erp/estoques', titulo: 'Conferência de Estoques' },
  { padrao: '/erp/estoques/kardex', titulo: 'Relatório de Kardex' },
  { padrao: '/erp/estoques/contagens', titulo: 'Consulta Contagem de Produtos/Volumes' },
  { padrao: '/erp/estoques/contagens/:codigo', titulo: 'Nova Contagem Produtos/Volumes' },
  { padrao: '/erp/estoques/acerto', titulo: 'Acerto de Estoque' },
  { padrao: '/erp/estoques/relatorios/:relatorio', titulo: 'Relatórios de Estoque' },
  { padrao: '/erp/notas', titulo: 'Consulta de Notas' },
  { padrao: '/erp/notas/entrada', titulo: 'Entrada de Fornecedor' },
  { padrao: '/erp/notas/emissao', titulo: 'Emissão de Nota Fiscal' },
  { padrao: '/erp/notas/emissao/:numero', titulo: 'Emissão de Nota Fiscal' },
  { padrao: '/erp/notas/entregas', titulo: 'Controle de Entregas' },
  { padrao: '/erp/notas/transito', titulo: 'Notas em Trânsito' },
  { padrao: '/erp/notas/:numero', titulo: 'Nota Fiscal' },
  { padrao: '/erp/titulos', titulo: 'Consulta Contas a Pagar/Receber' },
  { padrao: '/erp/titulos/:id', titulo: 'Lançamento de Títulos' },
  { padrao: '/erp/baixa', titulo: 'Baixa de Títulos' },
  { padrao: '/erp/exclusao-baixas', titulo: 'Exclusão de Baixas' },
  { padrao: '/erp/plano-contas', titulo: 'Consulta de Plano de Contas' },
  { padrao: '/erp/plano-contas/:id', titulo: 'Cadastro de Plano de Contas' },
  { padrao: '/erp/tipos-documento', titulo: 'Tipos de Documentos' },
  { padrao: '/erp/tipos-documento/:id', titulo: 'Cadastro de Tipo de Documento' },
  { padrao: '/erp/situacoes-titulo', titulo: 'Situação de Títulos' },
  { padrao: '/erp/situacoes-titulo/:id', titulo: 'Cadastro de Situação de Títulos' },
  { padrao: '/erp/condicoes-pagamento', titulo: 'Consulta Condições de Pagamento' },
  { padrao: '/erp/condicoes-pagamento/:id', titulo: 'Cadastro de Condições de Pagamento' },
  { padrao: '/erp/meios-pagamento', titulo: 'Consulta de Meios de Pagamento' },
  { padrao: '/erp/meios-pagamento/:id', titulo: 'Cadastro de Meios de Pagamento' },
  { padrao: '/erp/bandeiras-cartao', titulo: 'Consulta de Bandeiras de Cartão' },
  { padrao: '/erp/bandeiras-cartao/:id', titulo: 'Cadastro de Bandeiras de Cartão' },
  { padrao: '/erp/centros-custo', titulo: 'Consulta de Centros de Custo' },
  { padrao: '/erp/centros-custo/:id', titulo: 'Cadastro de Centro de Custo' },
  { padrao: '/erp/subcentros-custo', titulo: 'Consulta de Sub Centros de Custo' },
  { padrao: '/erp/subcentros-custo/:id', titulo: 'Cadastro de Sub Centro de Custo' },
  { padrao: '/erp/historicos', titulo: 'Consulta de Históricos' },
  { padrao: '/erp/historicos/:id', titulo: 'Cadastro de Históricos' },
  { padrao: '/erp/contas-bancarias', titulo: 'Consulta de Bancos/Caixa' },
  { padrao: '/erp/contas-bancarias/:id', titulo: 'Cadastro de Bancos/Caixa' },
  { padrao: '/erp/empresas', titulo: 'Consulta de Empresas' },
  { padrao: '/erp/empresas/:id', titulo: 'Cadastro de Empresas' },
  { padrao: '/erp/obras', titulo: 'Consulta de Obras' },
  { padrao: '/erp/obras/:id', titulo: 'Cadastro de Obras' },
  { padrao: '/erp/cad/:cadastro', titulo: 'Cadastros do ERP' },
  { padrao: '/erp/cad/:cadastro/:id', titulo: 'Cadastro do ERP' },
  { padrao: '/erp/financeiro/relatorios/:relatorio', titulo: 'Relatórios do Financeiro' },
  { padrao: '/erp/pedidos', titulo: 'Consulta de Pedidos' },
  { padrao: '/erp/pedidos/painel', titulo: 'Painel de Pedidos' },
  { padrao: '/erp/pedidos/:numero', titulo: 'Pedido' },
  { padrao: '/erp/comercial/relatorios/:relatorio', titulo: 'Relatórios de Pedidos' },
  { padrao: '/erp/expedicoes', titulo: 'Consulta de Expedições' },
  { padrao: '/erp/painel', titulo: 'Painel Gerencial' },
  { padrao: '/erp/painel-base', titulo: 'Painel da Base' },
  { padrao: '/erp/relatorios', titulo: 'Relatórios' },
  { padrao: '/erp/conf/usuarios', titulo: 'Configuração de Usuários' },
  { padrao: '/erp/conf/perfis', titulo: 'Perfis de Acesso' },
  { padrao: '/erp/conf/auditoria', titulo: 'Auditoria' },
  { padrao: '/erp/conf/minha-senha', titulo: 'Alterar Senha' },
  { padrao: '/erp/producoes', titulo: 'Consulta de Produções' },
  { padrao: '/erp/producoes/painel', titulo: 'Painel de Produções' },
  { padrao: '/erp/producoes/:numero', titulo: 'Lançamento de Produção' },
  { padrao: '/erp/producao/relatorios/:relatorio', titulo: 'Relatórios da Produção' },
  { padrao: '/erp/expedicoes/:numero', titulo: 'Lançamento de Expedição' },
  { padrao: '/erp/financeiro/projecoes', titulo: 'Projeções Fluxo de Caixa' },
  { padrao: '/erp/financeiro/orcamento', titulo: 'Orçamento Financeiro' },
  { padrao: '/erp/bancos', titulo: 'Bancos/Caixa' },
  { padrao: '/erp/financeiro/conciliacao', titulo: 'Conciliação Bancária' },
  { padrao: '/erp/cheques', titulo: 'Consulta de Cheques' },
  { padrao: '/erp/cheques/status', titulo: 'Status de Cheques' },
  { padrao: '/erp/cheques/:id', titulo: 'Inclusão de Cheques' },
  { padrao: '/erp/adiantamentos', titulo: 'Consulta de Adiantamentos/Empréstimos' },
  { padrao: '/erp/recibos', titulo: 'Consulta de Recibos' },
  { padrao: '/erp/recibos/:numero', titulo: 'Recibo' },
  { padrao: '/portal-cliente/clientes', titulo: 'Clientes do portal' },
  { padrao: '/portal-cliente/contratos', titulo: 'Contratos no portal' },
  { padrao: '/portal-cliente/contratos/:id', titulo: 'Contrato no portal' },
  { padrao: '/portal-cliente/atendimento', titulo: 'Atendimento do portal' },
  { padrao: '/portal-cliente/noticias', titulo: 'Notícias do portal' },
  { padrao: '/motorista', titulo: 'Motorista' },
  { padrao: '/motorista/saida', titulo: 'Saída' },
  { padrao: '/motorista/chegada', titulo: 'Chegada' },
  { padrao: '/motorista/maquina', titulo: 'Usar máquina' },
  { padrao: '/motorista/historico', titulo: 'Meu histórico' },
  { padrao: '/motorista/como-usar', titulo: 'Como usar' },
  { padrao: '/motorista/checklist', titulo: 'Checklist' },
  { padrao: '/motorista/checklist/itens', titulo: 'Checklist' },
  { padrao: '/motorista/checklist/avarias/:id', titulo: 'Checklist' },
  { padrao: '/motorista/checklist/historico', titulo: 'Checklist' },
  { padrao: '/motorista/checklist/historico/:id', titulo: 'Checklist' },
  { padrao: '/motorista/manutencao', titulo: 'Manutenção' },
  { padrao: '/motorista/manutencao/historico', titulo: 'Manutenção' },
  { padrao: '/motorista/manutencao/historico/:id', titulo: 'Manutenção' },
  { padrao: '/motorista/manutencao/:id', titulo: 'Manutenção' },
];

const tituloDaRota = (caminho: string): TituloPagina | null => {
  const encontrado = TITULOS.find(({ padrao }) => matchPath({ path: padrao, end: true }, caminho));
  return encontrado ? { titulo: encontrado.titulo, subtitulo: encontrado.subtitulo, logo: encontrado.logo } : null;
};

// A path that is a page of its own. A "/*" route (The Manuscript's documents) counts only at its root.
const ehPagina = (caminho: string) =>
  TITULOS.some(({ padrao }) => (padrao.endsWith('/*') ? padrao.slice(0, -2) === caminho : matchPath({ path: padrao, end: true }, caminho)));

// Where the header's back button goes: up the URL to the nearest page, until the Home
// (/cadastros/usuarios/novo -> /cadastros -> /). A group without a page of its own (/mecanica, /logistica) is skipped. Null on the Home.
export function rotaAnterior(caminho: string): string | null {
  const partes = caminho.split('/').filter(Boolean);
  if (partes.length === 0) return null;
  for (let fim = partes.length - 1; fim > 0; fim -= 1) {
    const ancestral = `/${partes.slice(0, fim).join('/')}`;
    if (ehPagina(ancestral)) return ancestral;
  }
  return '/';
}

type ContextoCabecalho = {
  titulo: TituloPagina | null;
  definir: (titulo: TituloPagina | null) => void;
};

const CabecalhoPaginaContext = createContext<ContextoCabecalho | null>(null);

export function CabecalhoPaginaProvider({ children }: { children: ReactNode }) {
  const [titulo, definir] = useState<TituloPagina | null>(null);
  const value = useMemo(() => ({ titulo, definir }), [titulo]);
  return <CabecalhoPaginaContext.Provider value={value}>{children}</CabecalhoPaginaContext.Provider>;
}

// Title shown in the header: the one set by the page, or the route default.
export function useCabecalhoPagina(): TituloPagina | null {
  const { pathname } = useLocation();
  const contexto = useContext(CabecalhoPaginaContext);
  return contexto?.titulo ?? tituloDaRota(pathname);
}

// A page sets its own title while it is open (e.g. "Checklist ABC1D23"); the route default comes back when it closes.
export function useTituloPagina(titulo: string | null | undefined) {
  const definir = useContext(CabecalhoPaginaContext)?.definir;
  useEffect(() => {
    if (!definir || !titulo) return;
    definir({ titulo });
    return () => definir(null);
  }, [definir, titulo]);
}
