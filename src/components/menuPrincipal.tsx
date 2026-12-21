import type { ReactNode } from 'react';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import ListAltIcon from '@mui/icons-material/ListAlt';
import DirectionsCarFilledIcon from '@mui/icons-material/DirectionsCarFilled';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import InsightsOutlinedIcon from '@mui/icons-material/InsightsOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import OilBarrelOutlinedIcon from '@mui/icons-material/OilBarrelOutlined';
import EngineeringIcon from '@mui/icons-material/Engineering';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ConstructionIcon from '@mui/icons-material/Construction';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import QueryStatsOutlinedIcon from '@mui/icons-material/QueryStatsOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import NewspaperOutlinedIcon from '@mui/icons-material/NewspaperOutlined';
import AirportShuttleOutlinedIcon from '@mui/icons-material/AirportShuttleOutlined';
import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined';
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined';
import ViewKanbanOutlinedIcon from '@mui/icons-material/ViewKanbanOutlined';
import ContactsOutlinedIcon from '@mui/icons-material/ContactsOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import HandymanOutlinedIcon from '@mui/icons-material/HandymanOutlined';
import TransferWithinAStationOutlinedIcon from '@mui/icons-material/TransferWithinAStationOutlined';
import PrecisionManufacturingOutlinedIcon from '@mui/icons-material/PrecisionManufacturingOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import RequestQuoteOutlinedIcon from '@mui/icons-material/RequestQuoteOutlined';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import IconeDev from '../features/dev-toys/IconeDev';
import IconeErp from '../features/erp/IconeErp';
import IconeFriday from '../features/friday-gestao-interna/IconeFriday';
import type { AuthorizationProfile } from '../services/authorizationProfile';
import { editaArea, temAlgumaCredencial, temCredencial, veArea, type Credencial } from '../services/credenciais';
import type { Area } from '../services/areasWeb';

// 'qualquer': qualquer credencial ou área; 'retr0': só a credencial retr0 (DEV); { editar }: editar uma das áreas;
// { credencial }: uma das credenciais do app (o adm2 entra); senão, ver uma das áreas.
type Acesso = 'qualquer' | 'retr0' | Area[] | { editar: Area[] } | { credencial: Credencial[] };

// Áreas do sistema: cards da Home e menu lateral aberto pelo cabeçalho nas demais páginas.
export type MenuPrincipalItem = {
  label: string;
  icon: ReactNode;
  color: string;
  accent: string;
  to?: string;
  // Página única (sem subitens): o que ela é, para a busca de páginas (2026-12-17).
  descricao?: string;
  // Quem vê: 'qualquer', 'retr0' ou quem vê uma das áreas (o adm2 vê tudo, salvo a DEV).
  acesso: Acesso;
  // Subitens do grupo: o card da Home mostra a descrição. Sem acesso próprio, vale o do grupo; o grupo aparece se algum subitem aparecer.
  children?: Array<{ label: string; to: string; icon: ReactNode; descricao: string; acesso?: Acesso }>;
  // Item desenhado como telinha CRT, só com o ícone (área DEV): card escuro na Home, sem texto no menu lateral.
  crt?: true;
  // Só aparece no celular ou tablet (tela de toque); a rota continua aberta pelo endereço.
  soCelular?: true;
  // Fica fora dos cards da Home (tem botão próprio no cabeçalho), mas continua no menu lateral.
  foraDaHome?: true;
};

// Ordem padrão (2026-11-30), em duas colunas na Home: Friday | ERP, Comercial | Portal do cliente, Engenharia | Cadastros,
// Logística | Mecânica, DEV. Cada pessoa pode arrastar e reordenar; a ordem fica no navegador (ordemMenu.ts).
export const menuPrincipal: MenuPrincipalItem[] = [
  {
    // Saída e Chegada (2026-11-18, credencial motorista) e Checklist (2026-11-19, credencial mecanico) no WEB; o adm2 entra.
    // Não é uma área. Os botões ficam na página /motorista, que é também o início do app Motorista instalado.
    // 2026-11-19: o cartão só aparece no celular, onde o motorista e o mecânico usam.
    label: 'Motorista',
    icon: <AirportShuttleOutlinedIcon fontSize="large" />,
    // Azul-marinho da Ledur, como o app Flutter.
    color: '#EEF2F6',
    accent: '#12293B',
    to: '/motorista',
    descricao: 'Saída, chegada, checklist e manutenção, como no app Motorista',
    acesso: { credencial: ['motorista', 'mecanico'] },
    soCelular: true,
  },
  {
    label: 'The Manuscript',
    icon: <MenuBookRoundedIcon fontSize="large" />,
    color: '#EDF3F7',
    accent: '#174F76',
    to: '/the-manuscript/mapa',
    descricao: 'Documentação do sistema: coleções, APIs, telas e o app',
    acesso: ['manuscript'],
    // 2026-11-30: na Home virou o botão do cabeçalho; no menu lateral continua.
    foraDaHome: true,
  },
  {
    label: 'Friday',
    icon: <IconeFriday fontSize="large" />,
    color: '#EAF4FF',
    accent: '#1F4E8C',
    to: '/friday',
    descricao: 'Quadros internos, tarefas, avisos e prazos',
    acesso: ['friday'],
  },
  {
    // ERP próprio (2026-11-24): área ERP (o adm2 sempre); ícone: o círculo e o L da marca ERP Ledur (2026-11-27). The Manuscript, 01_ROTAS_E_NAVEGACAO.md#erp.
    label: 'ERP',
    icon: <IconeErp fontSize="large" />,
    color: '#EEF2F6',
    accent: '#12293B',
    to: '/erp',
    descricao: 'ERP próprio: pessoas, produtos, estoques e financeiro',
    acesso: ['erp'],
  },
  {
    // CRM da WEB (2026-11-23; The Manuscript, 17_COMERCIAL.md): veio da pasta CRM LEDUR do Friday.
    label: 'Comercial',
    icon: <TrendingUpOutlinedIcon fontSize="large" />,
    color: '#FBF3E8',
    accent: '#B86E1C',
    acesso: ['comercial'],
    children: [
      { label: 'Painel', to: '/comercial', icon: <InsightsOutlinedIcon />, descricao: 'Funil, conversão, ganhos e perdas por origem e responsável' },
      { label: 'Negócios', to: '/comercial/negocios', icon: <ViewKanbanOutlinedIcon />, descricao: 'Funil de vendas privado e público, com proposta, arquivos e histórico' },
      { label: 'Contatos', to: '/comercial/contatos', icon: <ContactsOutlinedIcon />, descricao: 'Clientes, leads, parceiros e fornecedores' },
    ],
  },
  {
    // Gestão (2026-12-02; The Manuscript, 18_GESTAO_DE_PROJETOS.md): Projetos estratégicos, protótipo sem gravação. O Faturamento
    // (2026-12-03; 20_FATURAMENTO.md), o Resultado por obra (22_RESULTADO_POR_OBRA.md) e o Dashboard financeiro
    // (23_DASHBOARD_FINANCEIRO.md) têm área própria: aparecem a quem vê a área deles, com ou sem a gestao. As Compras foram
    // para o Almoxarifado em 2026-12-15.
    label: 'Gestão',
    icon: <FlagOutlinedIcon fontSize="large" />,
    color: '#EDF5F4',
    accent: '#2A7F7A',
    acesso: ['gestao'],
    children: [
      { label: 'Projetos', to: '/gestao/projetos', icon: <FlagOutlinedIcon />, descricao: 'Projetos e ações estratégicas: etapas, responsáveis e prazos' },
      { label: 'Faturamento', to: '/gestao/faturamento', icon: <PaidOutlinedIcon />, descricao: 'Receita bruta do grupo por mês, tipo e empresa, lida do ERP', acesso: ['faturamento'] },
      { label: 'Resultado por obra', to: '/gestao/resultado-obras', icon: <QueryStatsIcon />, descricao: 'Receita, custo, contribuição e margem de cada obra, por competência e caixa', acesso: ['resultado'] },
      { label: 'Dashboard financeiro', to: '/gestao/dashboard-financeiro', icon: <SpaceDashboardOutlinedIcon />, descricao: 'Competência e caixa, obras, empresas, custos, tributos e reconciliação, com a Auditoria', acesso: ['dashboard'] },
    ],
  },
  {
    // Almoxarifado (2026-12-02; The Manuscript, 19_ALMOXARIFADO.md): as Manutenções dos itens, a Movimentação (2026-12-11) e as Máquinas (2026-12-11, esqueleto).
    label: 'Almoxarifado',
    icon: <Inventory2OutlinedIcon fontSize="large" />,
    color: '#F4F1EA',
    accent: '#7A5C2E',
    acesso: ['almoxarifado'],
    children: [
      { label: 'Manutenções', to: '/almoxarifado/manutencoes', icon: <HandymanOutlinedIcon />, descricao: 'O que foi feito em cada item do almoxarifado, e quando' },
      { label: 'Movimentação', to: '/almoxarifado/movimentacao', icon: <TransferWithinAStationOutlinedIcon />, descricao: 'Quem entrou no almoxarifado, quando saiu e por quê' },
      { label: 'Máquinas', to: '/almoxarifado/maquinas', icon: <PrecisionManufacturingOutlinedIcon />, descricao: 'Retiradas, devoluções e manutenções de cada máquina (em demonstração)' },
    ],
  },
  {
    // Compras (2026-12-16; The Manuscript, 21_COMPRAS.md): área própria com acesso diferente das outras. 'editar' vê tudo; 'ver'
    // só os Pedidos (a aba Meus pedidos), para controlar quem pode pedir. Cotações e Pedidos ainda com dados de teste.
    label: 'Compras',
    icon: <ShoppingCartOutlinedIcon fontSize="large" />,
    color: '#F2F6EC',
    accent: '#5E7A2E',
    acesso: ['compras'],
    children: [
      { label: 'Painel', to: '/compras/painel', icon: <InsightsOutlinedIcon />, descricao: 'Gasto com material por empresa, categoria, produto e fornecedor, e o aumento de preços', acesso: { editar: ['compras'] } },
      { label: 'Cotações', to: '/compras/cotacoes', icon: <RequestQuoteOutlinedIcon />, descricao: 'Conversas do WhatsApp com os fornecedores e as propostas comparadas com a última compra (propostas em teste)', acesso: { editar: ['compras'] } },
      { label: 'Pedidos', to: '/compras/pedidos', icon: <ListAltIcon />, descricao: 'Pedidos de material: os seus e, para o Compras, todos (dados de teste)' },
    ],
  },
  {
    // Escritório (2026-12-14; The Manuscript, 25_ESCRITORIO.md): o Controle dos gastos da estadia dos mestres nas obras.
    label: 'Escritório',
    icon: <ApartmentOutlinedIcon fontSize="large" />,
    color: '#EEF3F7',
    accent: '#3B6A8C',
    acesso: ['escritorio'],
    children: [
      { label: 'Controle', to: '/escritorio/controle', icon: <EventNoteOutlinedIcon />, descricao: 'Aluguel, água, luz, telefone e alimentação dos mestres em cada obra, com vencimentos' },
      // DDA (2026-12-21): só para quem edita o Escritório (quem só vê o Controle não vê os boletos).
      { label: 'DDA', to: '/escritorio/dda', icon: <ReceiptLongOutlinedIcon />, descricao: 'Boletos do DDA do Sicredi contra as empresas: vencendo, em aberto e os que saíram da lista', acesso: { editar: ['escritorio'] } },
    ],
  },
  {
    // Lado da equipe do portal do cliente (The Manuscript, 16_PORTAL_DO_CLIENTE.md).
    label: 'Portal do cliente',
    icon: <HandshakeOutlinedIcon fontSize="large" />,
    color: '#EAF2F8',
    accent: '#2F6B98',
    acesso: ['portal'],
    children: [
      { label: 'Clientes', to: '/portal-cliente/clientes', icon: <PeopleAltOutlinedIcon />, descricao: 'Logins dos clientes e os CNPJ/CPF de cada um' },
      { label: 'Contratos', to: '/portal-cliente/contratos', icon: <DescriptionOutlinedIcon />, descricao: 'Contratos publicados para os clientes' },
      { label: 'Atendimento', to: '/portal-cliente/atendimento', icon: <SupportAgentOutlinedIcon />, descricao: 'Chamados abertos pelos clientes' },
      { label: 'Notícias', to: '/portal-cliente/noticias', icon: <NewspaperOutlinedIcon />, descricao: 'Notícias mostradas aos clientes' },
    ],
  },
  {
    label: 'Engenharia',
    icon: <EngineeringIcon fontSize="large" />,
    color: '#F2F0FA',
    accent: '#6B5CA5',
    acesso: ['engenharia'],
    children: [
      { label: 'Cronograma', to: '/engenharia/cronograma', icon: <CalendarMonthIcon />, descricao: 'Andamento das obras, mestres e prazos contratuais' },
      { label: 'Obras', to: '/engenharia/obras', icon: <ConstructionIcon />, descricao: 'Lista das obras e o detalhe de cada uma' },
    ],
  },
  {
    // Gerencial (até 2026-12-11, "Cadastros"; as rotas continuam em /cadastros e a área de permissão continua `cadastros`).
    // 2026-12-03: saíram Novo usuário (o botão fica na tela de Usuários) e Meu perfil (fica no menu do usuário, no cabeçalho).
    // 2026-12-11: entrou Automações (a Central dos robôs, área automacoes), que tinha grupo próprio.
    label: 'Gerencial',
    icon: <AssignmentIndIcon fontSize="large" />,
    color: '#EAF2F8',
    accent: '#2F6B98',
    acesso: ['cadastros'],
    children: [
      { label: 'Usuários', to: '/cadastros/editar/usuarios', icon: <PeopleAltOutlinedIcon />, descricao: 'Contas do sistema, credenciais e o QR/PIN do Kiosk' },
      { label: 'APIs', to: '/cadastros/apis', icon: <KeyOutlinedIcon />, descricao: 'Chaves das APIs de cada área para robôs, planilhas e o Claude', acesso: { credencial: ['adm2'] } },
      { label: 'Uso do sistema', to: '/cadastros/uso', icon: <QueryStatsOutlinedIcon />, descricao: 'Quais telas da WEB são abertas, por quem e quando', acesso: { credencial: ['adm2'] } },
      { label: 'Automações', to: '/automacoes', icon: <SmartToyOutlinedIcon />, descricao: 'Se cada robô rodou e deu certo, o histórico, os problemas e o caderno de casos', acesso: ['automacoes'] },
    ],
  },
  {
    label: 'Logística',
    icon: <LocalShippingOutlinedIcon fontSize="large" />,
    color: '#EEF3FA',
    accent: '#3A6EA5',
    acesso: ['logistica'],
    // Ordem em grade de duas colunas: KPI | Comb. Registros, Comb. Bombas | Cronograma.
    children: [
      { label: 'KPI', to: '/logistica/kpi', icon: <InsightsOutlinedIcon />, descricao: 'Indicadores da frota desde 01/01/2025' },
      { label: 'Comb. Registros', to: '/logistica/combustivel/registros', icon: <ReceiptLongOutlinedIcon />, descricao: 'Histórico e lançamento de abastecimentos' },
      { label: 'Comb. Bombas', to: '/logistica/combustivel/bombas', icon: <OilBarrelOutlinedIcon />, descricao: 'Estoque, montante e entradas de diesel' },
      { label: 'Cronograma', to: '/logistica/cronograma', icon: <CalendarMonthIcon />, descricao: 'Quem sai, para qual obra, com qual veículo e por quê' },
    ],
  },
  {
    label: 'Mecânica',
    icon: <DirectionsCarFilledIcon fontSize="large" />,
    color: '#EEF5F1',
    accent: '#2E9D6F',
    acesso: ['mecanica'],
    // Ordem em grade de duas colunas: Veículos | Registros, Viagens | Cronograma Mecânica (2026-12-17). Viagens era o antigo
    // "Registros" (/mecanica/viagens; até 2026-12-17, /mecanica/registros); Registros agora é a tela com as abas Checklists e Manutenções, uma em
    // cada rota (/mecanica/checklists e /mecanica/manutencoes, até 2026-12-17 /mecanica/revisoes).
    children: [
      { label: 'Veículos', to: '/mecanica/veiculos', icon: <LocalShippingOutlinedIcon />, descricao: 'Frota, manutenções e custos de cada veículo' },
      { label: 'Registros', to: '/mecanica/checklists', icon: <FactCheckOutlinedIcon />, descricao: 'Checklists e manutenções de veículos e máquinas' },
      { label: 'Viagens', to: '/mecanica/viagens', icon: <ListAltIcon />, descricao: 'Saídas e chegadas registradas no app, no Cronograma ou no Fulltrack' },
      { label: 'Cronograma Mecânica', to: '/mecanica/cronograma', icon: <BuildOutlinedIcon />, descricao: 'Que veículo esteve ou está no mecânico, dia a dia' },
    ],
  },
  {
    label: 'DEV',
    icon: <IconeDev fontSize="large" />,
    color: '#080603',
    accent: '#FFB000',
    to: '/dev',
    acesso: 'retr0',
    crt: true,
  },
];

const temAcesso = (profile: AuthorizationProfile | null, acesso: Acesso) =>
  acesso === 'qualquer' ? temAlgumaCredencial(profile)
    : acesso === 'retr0' ? temCredencial(profile, 'retr0')
      : Array.isArray(acesso) ? veArea(profile, ...acesso)
        : 'credencial' in acesso ? temCredencial(profile, ...acesso.credencial) : editaArea(profile, ...acesso.editar);

// Cada área aparece para quem a vê (areas); o adm2 vê tudo, salvo a DEV (retr0). Um grupo mostra só os subitens
// que a pessoa pode abrir e some sem nenhum. Quem só tem credenciais do app não vê área (o Meu perfil fica no menu do
// usuário); o motorista e o mecânico, no celular, veem o cartão Motorista.
export const ehCelular = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

export function filtrarMenuPrincipal(profile: AuthorizationProfile | null, celular = ehCelular()): MenuPrincipalItem[] {
  return menuPrincipal.flatMap((item) => {
    if (item.soCelular && !celular) return [];
    if (!item.children) return temAcesso(profile, item.acesso) ? [item] : [];
    const children = item.children.filter((child) => temAcesso(profile, child.acesso ?? item.acesso));
    return children.length ? [{ ...item, children }] : [];
  });
}

// Busca de páginas (2026-12-17): pelo título (com o nome do grupo) e pela descrição, sem acento nem maiúsculas; todas as
// palavras precisam aparecer. Quem acerta no título vem primeiro; no mais, vale a ordem do menu. Recebe o menu já
// filtrado pelo acesso da pessoa (filtrarMenuPrincipal), então só acha o que ela pode abrir.
export type PaginaEncontrada = { label: string; grupo?: string; to: string; descricao?: string; icon: ReactNode; area: MenuPrincipalItem };

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function buscarPaginas(itens: MenuPrincipalItem[], termo: string): PaginaEncontrada[] {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];
  const paginas: PaginaEncontrada[] = itens.flatMap((area) => area.children
    ? area.children.map((c) => ({ label: c.label, grupo: area.label, to: c.to, descricao: c.descricao, icon: c.icon, area }))
    : area.to ? [{ label: area.label, to: area.to, descricao: area.descricao, icon: area.icon, area }] : []);
  return paginas
    .flatMap((pagina) => {
      const titulo = semAcento(`${pagina.grupo ?? ''} ${pagina.label}`);
      const texto = `${titulo} ${semAcento(pagina.descricao ?? '')}`;
      if (!palavras.every((p) => texto.includes(p))) return [];
      return [{ pagina, peso: palavras.every((p) => titulo.includes(p)) ? 0 : 1 }];
    })
    .sort((a, b) => a.peso - b.peso)
    .map(({ pagina }) => pagina);
}
