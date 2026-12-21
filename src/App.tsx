import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import './App.css';
import Header from './components/Header';
import { CabecalhoPaginaProvider } from './components/cabecalhoPagina';
import PrivateRoute from './components/PrivateRoute';
import { editaArea, temCredencial, veArea } from './services/credenciais';
import { entraNoFriday } from './features/friday-gestao-interna/acesso';
import NetworkStatusBanner from './components/NetworkStatusBanner';
import PwaUpdateBanner from './components/PwaUpdateBanner';
import PwaUpdateOverlay from './components/PwaUpdateOverlay';
import ManifestoDaRota from './features/saida-chegada/ManifestoDaRota';
import AvisoInstalar from './features/saida-chegada/components/AvisoInstalar';
import RegistroDeUso from './features/uso-web/RegistroDeUso';

import LoadingFallback from './components/LoadingFallback';

const TabelaCombustivel = lazy(() => import('./components/TabelaCombustivel'));
const CombustivelNovoPage = lazy(() => import('./pages/CombustivelNovoPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const CadastroUsuarioNovoPage = lazy(() => import('./pages/CadastroUsuarioNovoPage'));
const CadastroUsuariosEditarPage = lazy(() => import('./pages/CadastroUsuariosEditarPage'));
const CadastroApisPage = lazy(() => import('./pages/CadastroApisPage'));
const UsoDoSistemaPage = lazy(() => import('./features/uso-web/UsoDoSistemaPage'));
const RegistrosPage = lazy(() => import('./pages/RegistrosPage'));
const ChecklistsPage = lazy(() => import('./pages/ChecklistsPage'));
const RevisoesPage = lazy(() => import('./pages/RevisoesPage'));
const CronogramaMecanicaPage = lazy(() => import('./features/cronograma-mecanica/CronogramaMecanicaPage'));
const ListaRapidaPage = lazy(() => import('./features/lista-rapida-mecanica/ListaRapidaPage'));
const RevisaoDetalheMecanicaPage = lazy(() => import('./pages/RevisaoDetalheMecanicaPage'));
const ChecklistDetalhePage = lazy(() => import('./pages/ChecklistDetalhePage'));
const FrotaVeiculosPage = lazy(() => import('./pages/FrotaVeiculosPage'));
const FrotaVeiculoDetalhesPage = lazy(() => import('./pages/FrotaVeiculoDetalhesPage'));
const FrotaAnalyticsPage = lazy(() => import('./pages/FrotaAnalyticsPage'));
const HomeDashboard = lazy(() => import('./pages/HomeDashboard'));
const BombasPage = lazy(() => import('./pages/BombasPage'));
const PrivacidadePage = lazy(() => import('./pages/PrivacidadePage'));
const CronogramaObrasPage = lazy(() => import('./features/cronograma-obras/CronogramaObrasPage'));
const LogisticaCronogramaPage = lazy(() => import('./features/cronograma-logistica/LogisticaCronogramaPage'));
const ClientesPortalPage = lazy(() => import('./features/portal-cliente/ClientesPortalPage'));
const ContratosPortalPage = lazy(() => import('./features/portal-cliente/ContratosPortalPage'));
const ContratoPortalPage = lazy(() => import('./features/portal-cliente/ContratoPortalPage'));
const AtendimentoPortalPage = lazy(() => import('./features/portal-cliente/AtendimentoPortalPage'));
const NoticiasPortalPage = lazy(() => import('./features/portal-cliente/NoticiasPortalPage'));
const ObrasPage = lazy(() => import('./features/obras/ObrasPage'));
const ComercialPainelPage = lazy(() => import('./features/comercial/ComercialPainelPage'));
const GestaoProjetosPage = lazy(() => import('./features/gestao-projetos/GestaoProjetosPage'));
const FaturamentoPage = lazy(() => import('./features/faturamento/FaturamentoPage'));
const ComprasPage = lazy(() => import('./features/compras/ComprasPage'));
const ResultadoObrasPage = lazy(() => import('./features/resultado-obras/ResultadoObrasPage'));
const DashboardFinanceiroPage = lazy(() => import('./features/dashboard-financeiro/DashboardFinanceiroPage'));
const ManutencoesAlmoxarifadoPage = lazy(() => import('./features/almoxarifado/ManutencoesAlmoxarifadoPage'));
const MovimentacaoAlmoxarifadoPage = lazy(() => import('./features/almoxarifado/MovimentacaoAlmoxarifadoPage'));
const MaquinasAlmoxarifadoPage = lazy(() => import('./features/almoxarifado/MaquinasAlmoxarifadoPage'));
const ControleEscritorioPage = lazy(() => import('./features/escritorio/ControlePage'));
const DdaEscritorioPage = lazy(() => import('./features/escritorio/DdaPage'));
const NegociosPage = lazy(() => import('./features/comercial/NegociosPage'));
const ContatosPage = lazy(() => import('./features/comercial/ContatosPage'));
const ObraDetalhesPage = lazy(() => import('./features/obras/ObraDetalhesPage'));
const ErpLayout = lazy(() => import('./features/erp/ErpLayout'));
const ErpInicioPage = lazy(() => import('./features/erp/ErpInicioPage'));
const ErpPessoasPage = lazy(() => import('./features/erp/pessoas/ErpPessoasPage'));
const ErpPessoaFichaPage = lazy(() => import('./features/erp/pessoas/ErpPessoaFichaPage'));
const ErpConferenciaEstoquesPage = lazy(() => import('./features/erp/estoques/ErpConferenciaEstoquesPage'));
const ErpKardexPage = lazy(() => import('./features/erp/estoques/ErpKardexPage'));
const ErpContagensPage = lazy(() => import('./features/erp/estoques/ErpContagensPage'));
const ErpContagemFichaPage = lazy(() => import('./features/erp/estoques/ErpContagemFichaPage'));
const ErpAcertoEstoquePage = lazy(() => import('./features/erp/estoques/ErpAcertoEstoquePage'));
const ErpRelatorioEstoquePage = lazy(() => import('./features/erp/estoques/ErpRelatorioEstoquePage'));
const ErpProdutosPage = lazy(() => import('./features/erp/produtos/ErpProdutosPage'));
const ErpProdutoFichaPage = lazy(() => import('./features/erp/produtos/ErpProdutoFichaPage'));
const ErpNotasPage = lazy(() => import('./features/erp/notas/ErpNotasPage'));
const ErpNotaPage = lazy(() => import('./features/erp/notas/ErpNotaPage'));
const ErpEntradaFornecedorPage = lazy(() => import('./features/erp/notas/ErpEntradaFornecedorPage'));
const ErpEmissaoNotaPage = lazy(() => import('./features/erp/notas/ErpEmissaoNotaPage'));
const ErpEntregasPage = lazy(() => import('./features/erp/notas/ErpEntregasPage'));
const ErpNotasTransitoPage = lazy(() => import('./features/erp/notas/ErpNotasTransitoPage'));
const ErpTitulosPage = lazy(() => import('./features/erp/financeiro/ErpTitulosPage'));
const ErpTituloPage = lazy(() => import('./features/erp/financeiro/ErpTituloPage'));
const ErpBaixaPage = lazy(() => import('./features/erp/financeiro/ErpBaixaPage'));
const ErpExclusaoBaixasPage = lazy(() => import('./features/erp/financeiro/ErpExclusaoBaixasPage'));
const ErpPlanoContasPage = lazy(() => import('./features/erp/financeiro/ErpPlanoContasPage'));
const ErpContaPlanoPage = lazy(() => import('./features/erp/financeiro/ErpContaPlanoPage'));
const ErpTiposDocumentoPage = lazy(() => import('./features/erp/financeiro/ErpTiposDocumentoPage'));
const ErpTipoDocumentoPage = lazy(() => import('./features/erp/financeiro/ErpTipoDocumentoPage'));
const ErpSituacoesTituloPage = lazy(() => import('./features/erp/financeiro/ErpSituacoesTituloPage'));
const ErpSituacaoTituloPage = lazy(() => import('./features/erp/financeiro/ErpSituacaoTituloPage'));
const ErpCondicoesPagamentoPage = lazy(() => import('./features/erp/financeiro/ErpCondicoesPagamentoPage'));
const ErpCondicaoPagamentoPage = lazy(() => import('./features/erp/financeiro/ErpCondicaoPagamentoPage'));
const ErpMeiosPagamentoPage = lazy(() => import('./features/erp/financeiro/ErpMeiosPagamentoPage'));
const ErpMeioPagamentoPage = lazy(() => import('./features/erp/financeiro/ErpMeioPagamentoPage'));
const ErpBandeirasCartaoPage = lazy(() => import('./features/erp/financeiro/ErpBandeirasCartaoPage'));
const ErpBandeiraCartaoPage = lazy(() => import('./features/erp/financeiro/ErpBandeiraCartaoPage'));
const ErpCentrosCustoPage = lazy(() => import('./features/erp/financeiro/ErpCentrosCustoPage'));
const ErpCentroCustoPage = lazy(() => import('./features/erp/financeiro/ErpCentroCustoPage'));
const ErpSubcentrosCustoPage = lazy(() => import('./features/erp/financeiro/ErpSubcentrosCustoPage'));
const ErpSubcentroCustoPage = lazy(() => import('./features/erp/financeiro/ErpSubcentroCustoPage'));
const ErpHistoricosPage = lazy(() => import('./features/erp/financeiro/ErpHistoricosPage'));
const ErpHistoricoPage = lazy(() => import('./features/erp/financeiro/ErpHistoricoPage'));
const ErpContasBancariasPage = lazy(() => import('./features/erp/financeiro/ErpContasBancariasPage'));
const ErpContaBancariaPage = lazy(() => import('./features/erp/financeiro/ErpContaBancariaPage'));
const ErpEmpresasPage = lazy(() => import('./features/erp/empresas/ErpEmpresasPage'));
const ErpEmpresaPage = lazy(() => import('./features/erp/empresas/ErpEmpresaPage'));
const ErpObrasPage = lazy(() => import('./features/erp/obras/ErpObrasPage'));
const ErpObraPage = lazy(() => import('./features/erp/obras/ErpObraPage'));
const ErpPedidosPage = lazy(() => import('./features/erp/pedidos/ErpPedidosPage'));
const ErpPedidoPage = lazy(() => import('./features/erp/pedidos/ErpPedidoPage'));
const ErpPainelPedidosPage = lazy(() => import('./features/erp/pedidos/ErpPainelPedidosPage'));
const ErpExpedicoesPage = lazy(() => import('./features/erp/pedidos/ErpExpedicoesPage'));
const ErpExpedicaoPage = lazy(() => import('./features/erp/pedidos/ErpExpedicaoPage'));
const ErpPainelGerencialPage = lazy(() => import('./features/erp/gerencial/ErpPainelGerencialPage'));
const ErpPainelBasePage = lazy(() => import('./features/erp/gerencial/ErpPainelBasePage'));
const ErpIndiceRelatoriosPage = lazy(() => import('./features/erp/gerencial/ErpIndiceRelatoriosPage'));
const ErpUsuariosPage = lazy(() => import('./features/erp/configuracoes/ErpUsuariosPage'));
const ErpPerfisPage = lazy(() => import('./features/erp/configuracoes/ErpPerfisPage'));
const ErpAuditoriaPage = lazy(() => import('./features/erp/configuracoes/ErpAuditoriaPage'));
const ErpMinhaSenhaPage = lazy(() => import('./features/erp/configuracoes/ErpMinhaSenhaPage'));
const ErpProducoesPage = lazy(() => import('./features/erp/producao/ErpProducoesPage'));
const ErpProducaoPage = lazy(() => import('./features/erp/producao/ErpProducaoPage'));
const ErpPainelProducoesPage = lazy(() => import('./features/erp/producao/ErpPainelProducoesPage'));
const ErpCadastroConsultaPage = lazy(() => import('./features/erp/cadastros/ErpCadastroConsultaPage'));
const ErpCadastroFichaPage = lazy(() => import('./features/erp/cadastros/ErpCadastroFichaPage'));
const ErpProjecoesPage = lazy(() => import('./features/erp/financeiro/ErpProjecoesPage'));
const ErpOrcamentoPage = lazy(() => import('./features/erp/financeiro/ErpOrcamentoPage'));
const ErpBancosPage = lazy(() => import('./features/erp/financeiro/ErpBancosPage'));
const ErpConciliacaoPage = lazy(() => import('./features/erp/financeiro/ErpConciliacaoPage'));
const ErpChequesPage = lazy(() => import('./features/erp/financeiro/ErpChequesPage'));
const ErpChequePage = lazy(() => import('./features/erp/financeiro/ErpChequePage'));
const ErpStatusChequesPage = lazy(() => import('./features/erp/financeiro/ErpStatusChequesPage'));
const ErpAdiantamentosPage = lazy(() => import('./features/erp/financeiro/ErpAdiantamentosPage'));
const ErpRecibosPage = lazy(() => import('./features/erp/financeiro/ErpRecibosPage'));
const ErpLancamentosContabeisPage = lazy(() => import('./features/erp/contabilidade/ErpLancamentosContabeisPage'));
const ErpReciboPage = lazy(() => import('./features/erp/financeiro/ErpReciboPage'));
const TheManuscriptPage = lazy(() => import('./pages/TheManuscriptPage'));
const ManuscriptMapaPage = lazy(() => import('./pages/ManuscriptMapaPage'));
const MeuPerfilPage = lazy(() => import('./pages/MeuPerfilPage'));
const FridayApp = lazy(() => import('./features/friday-gestao-interna/App'));
const DevToysPage = lazy(() => import('./features/dev-toys/DevToysPage'));
const TesteMkiPage = lazy(() => import('./features/testes/mki/TesteMkiPage'));
const CotacoesPage = lazy(() => import('./features/compras/cotacoes/CotacoesPage'));
const PedidosCompraPage = lazy(() => import('./features/compras/pedidos/PedidosCompraPage'));
const AutomacoesPage = lazy(() => import('./features/automacoes/AutomacoesPage'));
const AutomacaoDetalhePage = lazy(() => import('./features/automacoes/AutomacaoDetalhePage'));
const SaidaChegadaPage = lazy(() => import('./features/saida-chegada/SaidaChegadaPage'));
const HistoricoMotoristaPage = lazy(() => import('./features/saida-chegada/HistoricoMotoristaPage'));
const ComoUsarPage = lazy(() => import('./features/saida-chegada/ComoUsarPage'));
const UsoMaquinaPage = lazy(() => import('./features/uso-maquina/UsoMaquinaPage'));
const MotoristaPage = lazy(() => import('./features/saida-chegada/MotoristaPage'));
const ChecklistInicioPage = lazy(() => import('./features/checklist-mecanico/ChecklistInicioPage'));
const ChecklistItensPage = lazy(() => import('./features/checklist-mecanico/ChecklistItensPage'));
const ChecklistHistoricoPage = lazy(() => import('./features/checklist-mecanico/ChecklistHistoricoPage'));
const ChecklistAvariasPage = lazy(() => import('./features/checklist-mecanico/ChecklistAvariasPage'));
const RevisaoInicioPage = lazy(() => import('./features/revisao/RevisaoInicioPage'));
const RevisaoRegistroPage = lazy(() => import('./features/revisao/RevisaoRegistroPage'));
const RevisaoHistoricoPage = lazy(() => import('./features/revisao/RevisaoHistoricoPage'));
const RevisaoDetalhePage = lazy(() => import('./features/revisao/RevisaoDetalhePage'));
const PaginaNaoEncontradaPage = lazy(() => import('./pages/PaginaNaoEncontradaPage'));

console.log('[build]', import.meta.env.MODE, '__BUILD__', '1122');

export default function App() {
  return (
    <BrowserRouter>
      <ManifestoDaRota />
      <RegistroDeUso />
      <NetworkStatusBanner />
      <PwaUpdateOverlay />
      <PwaUpdateBanner />
      <CabecalhoPaginaProvider>
        <Header />
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="login" element={<LoginPage />} />
            <Route path="privacidade" element={<PrivacidadePage />} />
            {/* Acesso (The Manuscript, funcionarios.md): qualquer credencial ou área entra na Home e no Meu perfil; cada
                área da WEB pede ao menos "ver" (o "editar" é conferido nas telas, nas Rules e nas Functions); o adm2 entra
                em todas, salvo na DEV. */}
            <Route element={<PrivateRoute permite={() => true} />}>
              <Route index element={<HomeDashboard />} />
              <Route path="perfil" element={<MeuPerfilPage />} />
              {/* Endereço que não existe: a página do corvo (antes, tela em branco). */}
              <Route path="*" element={<PaginaNaoEncontradaPage />} />
            </Route>
            {/* /motorista (2026-11-18): Saída e Chegada (src/features/saida-chegada; credencial motorista) e, desde 2026-11-19,
                o Checklist e a Manutenção do mecânico (src/features/checklist-mecanico e src/features/revisao; credencial
                mecanico), com fila offline no aparelho. O Meu histórico é dos dois.
                O adm2 entra em tudo. The Manuscript, 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md. */}
            {/* Sem login, o próprio /motorista mostra o formulário (o app Motorista instalado não sai de /motorista). */}
            <Route element={<PrivateRoute permite={(p) => temCredencial(p, 'motorista', 'mecanico')} semSessao={<LoginPage destino="/motorista" aviso={<AvisoInstalar antesDoLogin />} />} />}>
              <Route path="motorista" element={<MotoristaPage />} />
              <Route path="motorista/como-usar" element={<ComoUsarPage />} />
              <Route path="motorista/historico" element={<HistoricoMotoristaPage />} />
              <Route element={<PrivateRoute permite={(p) => temCredencial(p, 'motorista')} />}>
                <Route path="motorista/saida" element={<SaidaChegadaPage key="saida" tipo="saida" />} />
                <Route path="motorista/chegada" element={<SaidaChegadaPage key="chegada" tipo="chegada" />} />
                <Route path="motorista/maquina" element={<UsoMaquinaPage />} />
              </Route>
              <Route element={<PrivateRoute permite={(p) => temCredencial(p, 'mecanico')} />}>
                <Route path="motorista/checklist" element={<ChecklistInicioPage />} />
                <Route path="motorista/checklist/itens" element={<ChecklistItensPage />} />
                <Route path="motorista/checklist/avarias/:id" element={<ChecklistAvariasPage />} />
                <Route path="motorista/checklist/historico" element={<ChecklistHistoricoPage />} />
                <Route path="motorista/checklist/historico/:id" element={<ChecklistDetalhePage />} />
                <Route path="motorista/manutencao" element={<RevisaoInicioPage />} />
                <Route path="motorista/manutencao/historico" element={<RevisaoHistoricoPage />} />
                <Route path="motorista/manutencao/historico/:id" element={<RevisaoDetalhePage />} />
                <Route path="motorista/manutencao/:id" element={<RevisaoRegistroPage />} />
              </Route>
            </Route>
            <Route element={<PrivateRoute permite={entraNoFriday} />}>
              <Route path="friday/*" element={<FridayApp />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'engenharia')} />}>
              <Route path="engenharia/cronograma" element={<CronogramaObrasPage />} />
              <Route path="engenharia/obras" element={<ObrasPage />} />
              <Route path="engenharia/obras/:id" element={<ObraDetalhesPage />} />
            </Route>
            {/* Comercial (CRM da WEB, 2026-11-23): The Manuscript, 17_COMERCIAL.md. Quem tem 'ver' abre tudo só para leitura. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'comercial')} />}>
              <Route path="comercial" element={<ComercialPainelPage />} />
              <Route path="comercial/negocios" element={<NegociosPage />} />
              <Route path="comercial/contatos" element={<ContatosPage />} />
            </Route>
            {/* Gestão (2026-12-02): Projetos estratégicos, sobre gestao-projetos; a edição é a aba Edição (o /gestao/projetos2 foi
                apagado em 2026-12-03). Aberto a qualquer funcionário ativo (2026-12-03): sem a área gestao, a tela mostra só os
                projetos em que a pessoa é responsável (as Rules só deixam ler esses). The Manuscript, 18_GESTAO_DE_PROJETOS.md. */}
            <Route element={<PrivateRoute permite={() => true} />}>
              <Route path="gestao/projetos" element={<GestaoProjetosPage />} />
            </Route>
            {/* Gestão › Faturamento (2026-12-03): receita bruta lida do ERP360 (Functions faturamentoResumo e faturamentoNotas), com
                área própria; veio do /MKI do ledur-dashboard-financeiro. The Manuscript, 20_FATURAMENTO.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'faturamento')} />}>
              <Route path="gestao/faturamento" element={<FaturamentoPage />} />
            </Route>
            {/* Compras (2026-12-16; The Manuscript, 21_COMPRAS.md): grupo e área próprios, com acesso diferente das outras áreas.
                'editar' vê e mexe em tudo: o Painel (o retrato que o robô do Financeiro envia pela comprasApi, lido pela comprasRetrato),
                as Cotações e todos os Pedidos. 'ver' só abre /compras/pedidos, na aba Meus pedidos. Os Pedidos gravam em compras-pedidos
                (desde 2026-12-16, com o quadro de Compras do Friday importado); as Cotações seguem com dados de teste (vieram de /testes). Até 2026-12-15, o Painel era /gestao/compras e depois /almoxarifado/compras. */}
            <Route element={<PrivateRoute permite={(p) => editaArea(p, 'compras')} />}>
              <Route path="compras/painel" element={<ComprasPage />} />
              <Route path="compras/cotacoes" element={<CotacoesPage />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'compras')} />}>
              <Route path="compras/pedidos" element={<PedidosCompraPage />} />
            </Route>
            {/* Gestão › Resultado por obra (2026-12-03): receita, custo e margem de cada obra lidos do ERP360 (Functions resultadoObras e
                resultadoObrasNotas), com área própria; veio do Painel de Obras do ledur-dashboard-financeiro. The Manuscript, 22_RESULTADO_POR_OBRA.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'resultado')} />}>
              <Route path="gestao/resultado-obras" element={<ResultadoObrasPage />} />
            </Route>
            {/* Gestão › Dashboard financeiro (2026-12-03): as abas Dashboard e Auditoria do /MKI do ledur-dashboard-financeiro, lidas do
                ERP360 (Functions dashboardFinanceiro, dashboardHistoricoObra e dashboardSql), com área própria. The Manuscript, 23_DASHBOARD_FINANCEIRO.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'dashboard')} />}>
              <Route path="gestao/dashboard-financeiro" element={<DashboardFinanceiroPage />} />
            </Route>
            {/* Central dos robôs (2026-12-11; esqueleto em /testes desde 2026-12-10): o que o vigia do Samuel envia pela
                automacoesApi. Área automacoes (por ora, só o adm2). The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'automacoes')} />}>
              <Route path="automacoes" element={<AutomacoesPage />} />
              <Route path="automacoes/:id" element={<AutomacaoDetalhePage />} />
            </Route>
            {/* Visual Retro (a prisão em pixel art): a credencial Retr0 (nem o adm2 entra sem ela) e a área, para ler os dados. */}
            <Route element={<PrivateRoute permite={(p) => temCredencial(p, 'retr0') && veArea(p, 'automacoes')} />}>
            </Route>
            {/* Almoxarifado (2026-12-02): Manutenções dos itens, digitadas à mão; Movimentação (2026-12-11), quem entra e por quê; Máquinas (2026-12-11), esqueleto sem gravação. The Manuscript, 19_ALMOXARIFADO.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'almoxarifado')} />}>
              <Route path="almoxarifado/manutencoes" element={<ManutencoesAlmoxarifadoPage />} />
              <Route path="almoxarifado/movimentacao" element={<MovimentacaoAlmoxarifadoPage />} />
              <Route path="almoxarifado/maquinas" element={<MaquinasAlmoxarifadoPage />} />
            </Route>
            {/* Escritório (2026-12-14): Controle, os gastos da estadia dos mestres nas obras. The Manuscript, 25_ESCRITORIO.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'escritorio')} />}>
              <Route path="escritorio/controle" element={<ControleEscritorioPage />} />
            </Route>
            {/* Escritório › DDA (2026-12-21): os boletos do DDA do Sicredi que o robô do Financeiro envia pela escritorioApi (lidos
                pela escritorioDda). Só quem edita a área: quem só vê o Controle não vê os boletos. The Manuscript, 25_ESCRITORIO.md. */}
            <Route element={<PrivateRoute permite={(p) => editaArea(p, 'escritorio')} />}>
              <Route path="escritorio/dda" element={<DdaEscritorioPage />} />
            </Route>
            {/* /testes: provas de conceito e de interface com dados fictícios (nada grava no Firestore). O MKIII foi para a
                produção (/engenharia/cronograma) em 2026-11-17. O MKI é o mock do detalhe da obra com os LOTEs em lista
                (2026-11-19), aberto a quem vê a Engenharia. O MKII foi para a Gestão em 2026-12-02 (hoje, a aba Edição de /gestao/projetos). */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'engenharia')} />}>
              <Route path="testes/mki" element={<TesteMkiPage />} />
            </Route>
            {/* Área DEV: só a credencial retr0, nem o adm2 entra sem ela. */}
            <Route element={<PrivateRoute permite={(p) => temCredencial(p, 'retr0')} />}>
              <Route path="dev" element={<DevToysPage />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'manuscript')} />}>
              <Route path="the-manuscript/mapa" element={<ManuscriptMapaPage />} />
              <Route path="the-manuscript/*" element={<TheManuscriptPage />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'cadastros')} />}>
              <Route path="cadastros/editar/usuarios" element={<CadastroUsuariosEditarPage />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => editaArea(p, 'cadastros')} />}>
              <Route path="cadastros/usuarios/novo" element={<CadastroUsuarioNovoPage />} />
            </Route>
            {/* APIs por área e as chaves delas: só o adm2, como as Rules de friday-chaves-api e cronoobra-chaves-api.
                Uso do sistema: só o adm2, como as Rules de uso-web. */}
            <Route element={<PrivateRoute permite={(p) => temCredencial(p, 'adm2')} />}>
              <Route path="cadastros/apis" element={<CadastroApisPage />} />
              <Route path="cadastros/uso" element={<UsoDoSistemaPage />} />
            </Route>
            {/* ERP próprio (2026-11-24): o início com o mosaico, Clientes e Fornecedores, Produtos, Estoques, Notas e Contas a Pagar/Receber em demonstração
                (sem gravação), com o menu lateral do ERP (ErpLayout); área ERP (o adm2 sempre). The Manuscript, 01_ROTAS_E_NAVEGACAO.md#erp. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'erp')} />}>
              <Route element={<ErpLayout />}>
                <Route path="erp" element={<ErpInicioPage />} />
                <Route path="erp/pessoas" element={<ErpPessoasPage />} />
                <Route path="erp/pessoas/:codigo" element={<ErpPessoaFichaPage />} />
                <Route path="erp/produtos" element={<ErpProdutosPage />} />
                <Route path="erp/produtos/:codigo" element={<ErpProdutoFichaPage />} />
                <Route path="erp/estoques" element={<ErpConferenciaEstoquesPage />} />
                <Route path="erp/estoques/kardex" element={<ErpKardexPage />} />
                <Route path="erp/estoques/contagens" element={<ErpContagensPage />} />
                <Route path="erp/estoques/contagens/:codigo" element={<ErpContagemFichaPage />} />
                <Route path="erp/estoques/acerto" element={<ErpAcertoEstoquePage />} />
                <Route path="erp/estoques/relatorios/:relatorio" element={<ErpRelatorioEstoquePage />} />
                <Route path="erp/notas" element={<ErpNotasPage />} />
                <Route path="erp/notas/entrada" element={<ErpEntradaFornecedorPage />} />
                <Route path="erp/notas/emissao" element={<ErpEmissaoNotaPage />} />
                <Route path="erp/notas/emissao/:numero" element={<ErpEmissaoNotaPage />} />
                <Route path="erp/notas/entregas" element={<ErpEntregasPage />} />
                <Route path="erp/notas/transito" element={<ErpNotasTransitoPage />} />
                <Route path="erp/notas/:numero" element={<ErpNotaPage />} />
                <Route path="erp/titulos" element={<ErpTitulosPage />} />
                <Route path="erp/titulos/:id" element={<ErpTituloPage />} />
                <Route path="erp/baixa" element={<ErpBaixaPage />} />
                <Route path="erp/exclusao-baixas" element={<ErpExclusaoBaixasPage />} />
                <Route path="erp/plano-contas" element={<ErpPlanoContasPage />} />
                <Route path="erp/plano-contas/:id" element={<ErpContaPlanoPage />} />
                <Route path="erp/tipos-documento" element={<ErpTiposDocumentoPage />} />
                <Route path="erp/tipos-documento/:id" element={<ErpTipoDocumentoPage />} />
                <Route path="erp/situacoes-titulo" element={<ErpSituacoesTituloPage />} />
                <Route path="erp/situacoes-titulo/:id" element={<ErpSituacaoTituloPage />} />
                <Route path="erp/condicoes-pagamento" element={<ErpCondicoesPagamentoPage />} />
                <Route path="erp/condicoes-pagamento/:id" element={<ErpCondicaoPagamentoPage />} />
                <Route path="erp/meios-pagamento" element={<ErpMeiosPagamentoPage />} />
                <Route path="erp/meios-pagamento/:id" element={<ErpMeioPagamentoPage />} />
                <Route path="erp/bandeiras-cartao" element={<ErpBandeirasCartaoPage />} />
                <Route path="erp/bandeiras-cartao/:id" element={<ErpBandeiraCartaoPage />} />
                <Route path="erp/centros-custo" element={<ErpCentrosCustoPage />} />
                <Route path="erp/centros-custo/:id" element={<ErpCentroCustoPage />} />
                <Route path="erp/subcentros-custo" element={<ErpSubcentrosCustoPage />} />
                <Route path="erp/subcentros-custo/:id" element={<ErpSubcentroCustoPage />} />
                <Route path="erp/historicos" element={<ErpHistoricosPage />} />
                <Route path="erp/historicos/:id" element={<ErpHistoricoPage />} />
                <Route path="erp/contas-bancarias" element={<ErpContasBancariasPage />} />
                <Route path="erp/contas-bancarias/:id" element={<ErpContaBancariaPage />} />
                <Route path="erp/empresas" element={<ErpEmpresasPage />} />
                <Route path="erp/empresas/:id" element={<ErpEmpresaPage />} />
                <Route path="erp/obras" element={<ErpObrasPage />} />
                <Route path="erp/obras/:id" element={<ErpObraPage />} />
                <Route path="erp/cad/:cadastro" element={<ErpCadastroConsultaPage />} />
                <Route path="erp/cad/:cadastro/:id" element={<ErpCadastroFichaPage />} />
                <Route path="erp/financeiro/relatorios/:relatorio" element={<ErpRelatorioEstoquePage modulo="financeiro" />} />
                <Route path="erp/contabilidade" element={<ErpLancamentosContabeisPage />} />
                <Route path="erp/contabilidade/relatorios/:relatorio" element={<ErpRelatorioEstoquePage modulo="contabilidade" />} />
                <Route path="erp/pedidos" element={<ErpPedidosPage />} />
                <Route path="erp/pedidos/painel" element={<ErpPainelPedidosPage />} />
                <Route path="erp/pedidos/:numero" element={<ErpPedidoPage />} />
                <Route path="erp/comercial/relatorios/:relatorio" element={<ErpRelatorioEstoquePage modulo="comercial" />} />
                <Route path="erp/expedicoes" element={<ErpExpedicoesPage />} />
                <Route path="erp/expedicoes/:numero" element={<ErpExpedicaoPage />} />
                <Route path="erp/painel" element={<ErpPainelGerencialPage />} />
                <Route path="erp/painel-base" element={<ErpPainelBasePage />} />
                <Route path="erp/relatorios" element={<ErpIndiceRelatoriosPage />} />
                <Route path="erp/conf/usuarios" element={<ErpUsuariosPage />} />
                <Route path="erp/conf/perfis" element={<ErpPerfisPage />} />
                <Route path="erp/conf/auditoria" element={<ErpAuditoriaPage />} />
                <Route path="erp/conf/minha-senha" element={<ErpMinhaSenhaPage />} />
                <Route path="erp/producoes" element={<ErpProducoesPage />} />
                <Route path="erp/producoes/painel" element={<ErpPainelProducoesPage />} />
                <Route path="erp/producoes/:numero" element={<ErpProducaoPage />} />
                <Route path="erp/producao/relatorios/:relatorio" element={<ErpRelatorioEstoquePage modulo="producao" />} />
                <Route path="erp/financeiro/projecoes" element={<ErpProjecoesPage />} />
                <Route path="erp/financeiro/orcamento" element={<ErpOrcamentoPage />} />
                <Route path="erp/bancos" element={<ErpBancosPage />} />
                <Route path="erp/financeiro/conciliacao" element={<ErpConciliacaoPage />} />
                <Route path="erp/cheques" element={<ErpChequesPage />} />
                <Route path="erp/cheques/status" element={<ErpStatusChequesPage />} />
                <Route path="erp/cheques/:id" element={<ErpChequePage />} />
                <Route path="erp/adiantamentos" element={<ErpAdiantamentosPage />} />
                <Route path="erp/recibos" element={<ErpRecibosPage />} />
                <Route path="erp/recibos/:numero" element={<ErpReciboPage />} />
              </Route>
            </Route>
            {/* Mecânica e Logística são grupos, como Engenharia: /mecanica e /logistica não têm página própria (2026-11-19:
                Frota virou Mecânica; Combustível e o KPI entraram na Logística). */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'mecanica')} />}>
              <Route path="mecanica/veiculos" element={<FrotaVeiculosPage />} />
              <Route path="mecanica/veiculos/:id" element={<FrotaVeiculoDetalhesPage />} />
              <Route path="mecanica/viagens" element={<RegistrosPage />} />
              <Route path="mecanica/checklists" element={<ChecklistsPage />} />
              <Route path="mecanica/checklists/:id" element={<ChecklistDetalhePage />} />
              <Route path="mecanica/manutencoes" element={<RevisoesPage />} />
              <Route path="mecanica/manutencoes/:id" element={<RevisaoDetalheMecanicaPage />} />
              <Route path="mecanica/lista-rapida" element={<ListaRapidaPage />} />
              <Route path="mecanica/cronograma" element={<CronogramaMecanicaPage />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'logistica')} />}>
              <Route path="logistica/kpi" element={<FrotaAnalyticsPage />} />
              <Route path="logistica/combustivel/registros" element={<TabelaCombustivel />} />
              <Route path="logistica/combustivel/bombas" element={<BombasPage />} />
              <Route path="logistica/cronograma" element={<LogisticaCronogramaPage />} />
            </Route>
            <Route element={<PrivateRoute permite={(p) => editaArea(p, 'logistica')} />}>
              <Route path="logistica/combustivel/registros/novo" element={<CombustivelNovoPage />} />
            </Route>
            {/* Portal do cliente, lado da equipe: The Manuscript, 16_PORTAL_DO_CLIENTE.md. */}
            <Route element={<PrivateRoute permite={(p) => veArea(p, 'portal')} />}>
              <Route path="portal-cliente/clientes" element={<ClientesPortalPage />} />
              <Route path="portal-cliente/contratos" element={<ContratosPortalPage />} />
              <Route path="portal-cliente/contratos/:id" element={<ContratoPortalPage />} />
              <Route path="portal-cliente/atendimento" element={<AtendimentoPortalPage />} />
              <Route path="portal-cliente/noticias" element={<NoticiasPortalPage />} />
            </Route>
          </Routes>
        </Suspense>
      </CabecalhoPaginaProvider>
    </BrowserRouter>
  );
}
