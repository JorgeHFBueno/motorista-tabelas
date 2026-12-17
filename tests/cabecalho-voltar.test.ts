import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rotaAnterior } from '../src/components/cabecalhoPagina';
import { filtrarMenuPrincipal } from '../src/components/menuPrincipal';
import { emptyAuthorizationProfile, type AuthorizationProfile } from '../src/services/authorizationProfileCore';

test('Voltar do cabeçalho sobe pela URL até a página mais próxima, até a Home (2026-11-10)', () => {
  assert.equal(rotaAnterior('/'), null);
  assert.equal(rotaAnterior('/logistica/combustivel/registros/novo'), '/logistica/combustivel/registros');
  assert.equal(rotaAnterior('/perfil'), '/');
  assert.equal(rotaAnterior('/engenharia/obras/abc'), '/engenharia/obras');
  assert.equal(rotaAnterior('/portal-cliente/contratos/abc'), '/portal-cliente/contratos');
  assert.equal(rotaAnterior('/friday/quadros/q1/automacoes'), '/friday/quadros/q1');
  assert.equal(rotaAnterior('/friday/quadros/q1'), '/friday');
});

test('grupo sem página própria é pulado: /mecanica, /cadastros, /logistica e /logistica/combustivel não existem, então voltam para a Home', () => {
  assert.equal(rotaAnterior('/cadastros/usuarios/novo'), '/');
  assert.equal(rotaAnterior('/cadastros/editar/usuarios'), '/');
  assert.equal(rotaAnterior('/logistica/combustivel/registros'), '/');
  assert.equal(rotaAnterior('/logistica/combustivel/bombas'), '/');
  assert.equal(rotaAnterior('/mecanica/veiculos/abc'), '/mecanica/veiculos');
  assert.equal(rotaAnterior('/mecanica/checklists/abc'), '/mecanica/checklists');
  assert.equal(rotaAnterior('/mecanica/manutencoes/abc'), '/mecanica/manutencoes');
  assert.equal(rotaAnterior('/mecanica/manutencoes'), '/');
  assert.equal(rotaAnterior('/mecanica/veiculos'), '/');
  assert.equal(rotaAnterior('/logistica/kpi'), '/');
});

test('documentos do The Manuscript voltam à raiz do Reader', () => {
  assert.equal(rotaAnterior('/the-manuscript/03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md'), '/the-manuscript');
  assert.equal(rotaAnterior('/the-manuscript/mapa'), '/the-manuscript');
  assert.equal(rotaAnterior('/the-manuscript'), '/');
});

test('o Voltar fica só no cabeçalho: as páginas não têm mais o seu', () => {
  const header = readFileSync('src/components/Header.tsx', 'utf8');
  assert.match(header, /aria-label="Voltar"/);
  for (const arquivo of [
    'src/pages/CadastroUsuarioNovoPage.tsx',
    'src/pages/CadastroUsuariosEditarPage.tsx',
    'src/pages/CombustivelNovoPage.tsx',
    'src/pages/FrotaAnalyticsPage.tsx',
    'src/pages/FrotaVeiculoDetalhesPage.tsx',
    'src/pages/ChecklistDetalhePage.tsx',
    'src/features/obras/ObraDetalhesPage.tsx',
    'src/features/portal-cliente/ContratoPortalPage.tsx',
  ]) {
    assert.doesNotMatch(readFileSync(arquivo, 'utf8'), />\s*Voltar|ArrowBack/, arquivo);
  }
});

test('menu e rotas de 2026-11-10: Cadastros e Combustível são grupos, sem /checklist (o Checklist voltou em /motorista em 2026-11-19), legenda só na Home', () => {
  const menu = readFileSync('src/components/menuPrincipal.tsx', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  const titulos = readFileSync('src/components/cabecalhoPagina.tsx', 'utf8');
  assert.match(menu, /label: 'Usuários', to: '\/cadastros\/editar\/usuarios'/);
  // 2026-12-03: Novo usuário saiu do menu; o botão fica na tela de Usuários.
  assert.doesNotMatch(menu, /label: 'Novo usuário'/);
  assert.match(menu, /label: 'Comb. Registros', to: '\/logistica\/combustivel\/registros'/);
  assert.match(menu, /label: 'Comb. Bombas', to: '\/logistica\/combustivel\/bombas'/);
  assert.doesNotMatch(menu, /to: '\/(cadastros|combustivel|logistica|mecanica|checklist)'/);
  // 2026-11-19: Frota virou Mecânica e Combustível entrou na Logística; as rotas antigas foram apagadas, sem redirecionar.
  assert.doesNotMatch(app, /path="(cadastros|combustivel[^"]*|frota[^"]*|bombas|checklist[^"]*)"/);
  assert.doesNotMatch(app, /CadastrosPage/);
  assert.equal(titulos.match(/subtitulo: '/g)?.length, 1);
});

const perfil = (credenciais: Partial<AuthorizationProfile>): AuthorizationProfile => ({ ...emptyAuthorizationProfile(), exists: true, ativo: true, ...credenciais });
const grupo = (p: AuthorizationProfile, label: string) => filtrarMenuPrincipal(p).find((item) => item.label === label)?.children?.map((c) => c.label);

test('Cadastros sem Novo usuário e Meu perfil (2026-12-03): ficam no botão de Usuários e no menu do usuário', () => {
  assert.deepEqual(grupo(perfil({ areas: { cadastros: 'editar' } }), 'Cadastros'), ['Usuários']);
  assert.deepEqual(grupo(perfil({ areas: { cadastros: 'ver' } }), 'Cadastros'), ['Usuários']);
  assert.equal(grupo(perfil({ motorista: true }), 'Cadastros'), undefined);
  assert.deepEqual(filtrarMenuPrincipal(perfil({ motorista: true }), true).map((i) => i.label), ['Motorista']);
  assert.match(readFileSync('src/components/Header.tsx', 'utf8'), /<MenuItem component=\{Link\} to="\/perfil"/);
  assert.match(readFileSync('src/pages/CadastroUsuariosEditarPage.tsx', 'utf8'), /to="\/cadastros\/usuarios\/novo"/);
  assert.equal(filtrarMenuPrincipal(perfil({ adm2: true })).some((i) => i.label === 'Meu perfil'), false);
  assert.deepEqual(filtrarMenuPrincipal(perfil({})), []);
});

test('Saída e Chegada (2026-11-18) e Checklist (2026-11-19) no WEB: cartão Motorista para motorista, mecânico e adm2, levando a /motorista', () => {
  // O cartão é um link direto para /motorista, onde ficam os botões de cada credencial; só no celular (2026-11-19).
  const motorista = (p: AuthorizationProfile, celular = true) => filtrarMenuPrincipal(p, celular).find((item) => item.label === 'Motorista');
  // Mecânico = vê a área Mecânica (2026-12-17); a credencial sozinha não vale mais na WEB.
  for (const quem of [perfil({ motorista: true }), perfil({ areas: { mecanica: 'ver' } }), perfil({ areas: { mecanica: 'editar' } }), perfil({ adm2: true })]) {
    assert.equal(motorista(quem)?.to, '/motorista');
    assert.equal(motorista(quem)?.children, undefined);
    assert.equal(motorista(quem, false), undefined);
  }
  // No computador, o motorista não vê área (até 2026-12-03, Cadastros só com o Meu perfil, que foi para o menu do usuário).
  assert.deepEqual(filtrarMenuPrincipal(perfil({ motorista: true }), false).map((i) => i.label), []);
  for (const outro of [{ frentista: true }, { mecanico: true }, { areas: { compras: 'ver' as const } }]) {
    assert.equal(motorista(perfil(outro)), undefined, JSON.stringify(outro));
  }
  assert.equal(motorista(perfil({ motorista: true, ativo: false })), undefined);
  // As telas do motorista voltam para /motorista, não para a Home.
  assert.equal(rotaAnterior('/motorista/saida'), '/motorista');
  assert.equal(rotaAnterior('/motorista/como-usar'), '/motorista');
  assert.equal(rotaAnterior('/motorista'), '/');
  assert.equal(rotaAnterior('/motorista/checklist/itens'), '/motorista/checklist');
  assert.equal(rotaAnterior('/motorista/checklist/historico/abc'), '/motorista/checklist/historico');
  assert.equal(rotaAnterior('/motorista/checklist'), '/motorista');
  // Manutenção (2026-11-19): o registro e o histórico voltam para /motorista/manutencao.
  assert.equal(rotaAnterior('/motorista/manutencao'), '/motorista');
  assert.equal(rotaAnterior('/motorista/maquina'), '/motorista');
  assert.equal(rotaAnterior('/motorista/manutencao/AbC123'), '/motorista/manutencao');
  assert.equal(rotaAnterior('/motorista/manutencao/historico'), '/motorista/manutencao');
  assert.equal(rotaAnterior('/motorista/manutencao/historico/AbC123'), '/motorista/manutencao/historico');
});

test('subitens da Home mostram uma descrição, não o caminho', () => {
  const home = readFileSync('src/pages/HomeDashboard.tsx', 'utf8');
  assert.match(home, /\{child\.descricao\}/);
  assert.doesNotMatch(home, /\{child\.to\}/);
  for (const item of filtrarMenuPrincipal(perfil({ adm2: true }))) {
    for (const child of item.children ?? []) assert.ok(child.descricao.length > 0 && !child.descricao.startsWith('/'), child.label);
  }
});

test('Home ocupa o resto da tela sem chutar a altura do cabeçalho (sem rolagem à toa)', () => {
  const home = readFileSync('src/pages/HomeDashboard.tsx', 'utf8');
  const css = readFileSync('src/App.css', 'utf8');
  assert.doesNotMatch(home, /100vh/);
  assert.match(home, /flex: 1/);
  assert.match(css, /#root \{[^}]*display: flex;[^}]*flex-direction: column;/);
});

test('Registros e Bombas de combustível mostram a logo Abastecedora Ledur no lugar do título (2026-11-10)', () => {
  const cabecalho = readFileSync('src/components/cabecalhoPagina.tsx', 'utf8');
  for (const rota of ['/logistica/combustivel/registros', '/logistica/combustivel/bombas']) {
    assert.match(cabecalho, new RegExp(`padrao: '${rota}', titulo: '[^']+', \\.\\.\\.ABASTECEDORA`), rota);
  }
  assert.match(cabecalho, /logo: '\/logo-abastecedora-ledur\.svg'/);
  assert.match(readFileSync('public/logo-abastecedora-ledur.svg', 'utf8'), /^<svg /);
  // O título continua como texto alternativo da imagem.
  assert.match(readFileSync('src/components/Header.tsx', 'utf8'), /src=\{pagina\.logo\} alt=\{pagina\.titulo\}/);
});

test('Friday: logo no cabeçalho de todas as telas e o "F" da logo no menu (2026-11-10)', () => {
  const cabecalho = readFileSync('src/components/cabecalhoPagina.tsx', 'utf8');
  assert.match(cabecalho, /const FRIDAY = \{ titulo: 'Friday', logo: '\/logo-friday\.png' \}/);
  assert.equal(cabecalho.match(/padrao: '\/friday[^']*', \.\.\.FRIDAY/g)?.length, cabecalho.match(/padrao: '\/friday/g)?.length);
  // Every Friday screen, including ones without their own entry (/friday/historico), and Back still goes to /friday.
  assert.match(cabecalho, /padrao: '\/friday\/\*', \.\.\.FRIDAY/);
  assert.equal(rotaAnterior('/friday/historico'), '/friday');
  assert.deepEqual([...readFileSync('public/logo-friday.png').subarray(1, 4)].map((c) => String.fromCharCode(c)).join(''), 'PNG');
  const menu = readFileSync('src/components/menuPrincipal.tsx', 'utf8');
  assert.match(menu, /label: 'Friday',\s*icon: <IconeFriday /);
  assert.doesNotMatch(menu, /ViewKanban/);
});

test('Cronogramas de Engenharia e Logística mostram a logo da ampulheta no cabeçalho (2026-11-12)', () => {
  const cabecalho = readFileSync('src/components/cabecalhoPagina.tsx', 'utf8');
  for (const [rota, arquivo] of [['/engenharia/cronograma', 'engenharia'], ['/logistica/cronograma', 'frota']]) {
    assert.match(cabecalho, new RegExp(`padrao: '${rota}', titulo: '[^']+', logo: '/logo-cronograma-${arquivo}\\.svg'`), rota);
    const svg = readFileSync(`public/logo-cronograma-${arquivo}.svg`, 'utf8');
    assert.match(svg, /^<svg /);
    // No background of its own: it sits on the blue header, and the gaps between the pieces use the header color.
    assert.doesNotMatch(svg, /#0E1116/i);
  }
});

test('Credenciais Kiosk saiu do menu e virou o botão de QR nas Ações de Usuários (2026-11-10)', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const menu = readFileSync('src/components/menuPrincipal.tsx', 'utf8');
  assert.doesNotMatch(app + menu + readFileSync('src/components/cabecalhoPagina.tsx', 'utf8'), /usuarios\/kiosk|KioskCredentialsPage|Credenciais Kiosk/);
  const tabela = readFileSync('src/components/AdminUsersEditTable.tsx', 'utf8');
  assert.match(tabela, /\{isKioskCredentialEligible\(row\) && \(/);
  assert.match(tabela, /onClick=\{\(\) => onKiosk\(row\)\}><QrCode2RoundedIcon/);
  assert.match(readFileSync('src/pages/CadastroUsuariosEditarPage.tsx', 'utf8'), /<KioskCredenciaisDialog user=\{kioskDe\}/);
  // Os status são buscados por Usuários ao abrir (a partida a frio da Function fica escondida), não pelo popup.
  const usuarios = readFileSync('src/pages/CadastroUsuariosEditarPage.tsx', 'utf8');
  assert.match(usuarios, /lotes\.map\(getKioskCredentialStatus\)/);
  assert.match(usuarios, /void carregarKiosk\(elegiveisKiosk\.split\(','\)\)/);
  // Popup na ordem pedida: Atualizado em | por, QR | PIN, ações do QR | do PIN.
  const popup = readFileSync('src/components/kiosk/KioskCredenciaisDialog.tsx', 'utf8');
  assert.doesNotMatch(popup, /getKioskCredentialStatus/);
  const ordem = ['rotulo="Atualizado em"', 'rotulo="Atualizado por"', 'rotulo="QR"', 'rotulo="PIN"', "setAcaoQr('provision')", "setAcaoPin(pinConfigurado ? 'change' : 'set')"].map((t) => popup.indexOf(t));
  assert.ok(ordem.every((p, i) => p > 0 && (i === 0 || p > ordem[i - 1])), String(ordem));
});

test('Usuários: filtro com Apenas ativos e Novo usuário, sem Login, e cada toque abre o seu popup (2026-11-10)', () => {
  const pagina = readFileSync('src/pages/CadastroUsuariosEditarPage.tsx', 'utf8');
  assert.match(pagina, /useState\(true\);\s*const \[editing/); // Apenas ativos começa ligado
  assert.match(pagina, /label="Apenas ativos"/);
  assert.doesNotMatch(pagina, /soSemFuncionario|Só contas sem funcionário/);
  // Novo usuário fica na barra do filtro, depois do campo de busca.
  assert.ok(pagina.indexOf('label="Filtrar por nome') < pagina.indexOf('to="/cadastros/usuarios/novo"'));
  const tabela = readFileSync('src/components/AdminUsersEditTable.tsx', 'utf8');
  assert.doesNotMatch(tabela, /field: 'login'|@mui\/x-data-grid/); // tabela simples do MUI: a DataGrid travava 0,2–0,5 s por tecla
  assert.match(tabela, /const Linha = memo\(/);
  // Gravar troca só a linha da pessoa; recarregar a lista inteira chamava a adminApi de novo.
  assert.match(pagina, /useAdminUsers\(\{ refreshOnChange: false \}\)/);
  assert.match(pagina, /onEdit=\{abrirEdicao\}/);
  for (const modo of ['completo', 'credenciais', 'situacao']) assert.match(tabela, new RegExp(`onEdit\\(row, '${modo}'\\)`), modo);
  const popup = readFileSync('src/components/AdminUserEditModal.tsx', 'utf8');
  for (const dado of ['Nome', 'Login', 'E-mail do cadastro', 'Situação', 'Conta criada em', 'Último acesso', 'UID']) assert.match(popup, new RegExp(`rotulo="${dado}"`), dado);
});

test('Nova entrada de diesel fica no card da bomba, abaixo do seletor', () => {
  const bombas = readFileSync('src/pages/BombasPage.tsx', 'utf8');
  const seletor = bombas.indexOf("'aria-label': 'Selecionar bomba'");
  const botao = bombas.search(/Nova entrada de diesel\r?\n/);
  const fimDoCard = bombas.indexOf('{cards.map(');
  assert.ok(seletor > 0 && seletor < botao && botao < fimDoCard);
});

test('grupo Compras (2026-12-16): editar vê Painel, Cotações e Pedidos; ver só os Pedidos', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /permite=\{\(p\) => editaArea\(p, 'compras'\)\} \/>\}>\s*<Route path="compras\/painel" element=\{<ComprasPage \/>\} \/>\s*<Route path="compras\/cotacoes" element=\{<CotacoesPage \/>\} \/>/);
  assert.match(app, /permite=\{\(p\) => veArea\(p, 'compras'\)\} \/>\}>\s*<Route path="compras\/pedidos" element=\{<PedidosCompraPage \/>\} \/>/);
  assert.doesNotMatch(app, /path="(gestao\/compras|almoxarifado\/compras|testes\/cotacoes|testes\/pedidos-compra)"/);
  assert.deepEqual(grupo(perfil({ areas: { compras: 'editar' } }), 'Compras'), ['Painel', 'Cotações', 'Pedidos']);
  assert.deepEqual(grupo(perfil({ areas: { compras: 'ver' } }), 'Compras'), ['Pedidos']);
  assert.equal(grupo(perfil({ areas: { almoxarifado: 'editar' } }), 'Compras'), undefined);
  assert.equal(grupo(perfil({ areas: { almoxarifado: 'editar' } }), 'Almoxarifado')?.includes('Compras'), false);
  // Nos Pedidos, só quem edita vê a aba do Compras.
  assert.match(readFileSync('src/features/compras/pedidos/PedidosCompraPage.tsx', 'utf8'), /const veCompras = editaArea\(authorizationProfile, 'compras'\)/);
  // Quem edita (e o adm2) abre direto na aba de todos os pedidos.
  assert.match(readFileSync('src/features/compras/pedidos/PedidosCompraPage.tsx', 'utf8'), /useState<Aba>\(\(\) => \(veCompras \? 'compras' : 'meus'\)\)/);
  assert.equal(rotaAnterior('/compras/pedidos'), '/');
});
