import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { menuPrincipal } from '../src/components/menuPrincipal';
import { mesclarOrdem, moverNaOrdem } from '../src/components/ordemMenu';

const source = (path: string) => readFileSync(path, 'utf8');

test('ordem padrão das áreas (2026-11-30): Friday | ERP, Comercial | Portal, Engenharia | Gerencial, Logística | Mecânica, DEV', () => {
  // Motorista (só no celular) e The Manuscript (fora da Home) vêm antes e não entram nas colunas da Home. Gestão e
  // Almoxarifado entraram depois de Comercial (2026-12-02/03); o Escritório, depois do Almoxarifado (2026-12-14).
  assert.deepEqual(menuPrincipal.map((i) => i.label), ['Motorista', 'The Manuscript', 'Friday', 'ERP', 'Comercial', 'Gestão', 'Almoxarifado', 'Compras', 'Escritório', 'Portal do cliente', 'Engenharia', 'Gerencial', 'Logística', 'Mecânica', 'DEV']);
  assert.deepEqual(menuPrincipal.filter((i) => i.foraDaHome).map((i) => i.label), ['The Manuscript']);
});

test('The Manuscript: botão no cabeçalho para quem vê a área; fora dos cards da Home; continua no menu lateral', () => {
  const header = source('src/components/Header.tsx');
  assert.match(header, /veArea\(authorizationProfile, 'manuscript'\) && \(\s*<Tooltip title="The Manuscript">\s*<IconButton aria-label="The Manuscript" component=\{Link\} to="\/the-manuscript\/mapa"/);
  assert.match(source('src/pages/HomeDashboard.tsx'), /filtrarMenuPrincipal\(profile\)\.filter\(\(item\) => !item\.foraDaHome\)/);
  assert.doesNotMatch(source('src/components/MenuLateral.tsx'), /foraDaHome/);
});

test('arrastar uma área para o lugar de outra move só ela; as do meio andam uma casa', () => {
  const ordem = ['A', 'B', 'C', 'D'];
  assert.deepEqual(moverNaOrdem(ordem, 'A', 'C'), ['B', 'C', 'A', 'D']);
  assert.deepEqual(moverNaOrdem(ordem, 'D', 'B'), ['A', 'D', 'B', 'C']);
  assert.equal(moverNaOrdem(ordem, 'A', 'A'), ordem);
  assert.equal(moverNaOrdem(ordem, 'X', 'A'), ordem);
});

test('a ordem salva no navegador ignora nomes desconhecidos e repetidos; área nova entra na posição padrão', () => {
  const padrao = ['A', 'B', 'C', 'D'];
  assert.deepEqual(mesclarOrdem(padrao, null), padrao);
  assert.deepEqual(mesclarOrdem(padrao, 'lixo'), padrao);
  assert.deepEqual(mesclarOrdem(padrao, ['D', 'C', 'B', 'A']), ['D', 'C', 'B', 'A']);
  assert.deepEqual(mesclarOrdem(padrao, ['D', 'Velha', 'D', 3, 'A', 'B']), ['D', 'A', 'C', 'B']);
});

test('Cadastros virou Gerencial (2026-12-11) e ganhou Automações; a ordem salva com o nome antigo continua valendo', () => {
  assert.deepEqual(mesclarOrdem(['A', 'Gerencial', 'B'], ['B', 'Cadastros', 'A']), ['B', 'Gerencial', 'A']);
  const gerencial = menuPrincipal.find((i) => i.label === 'Gerencial')!;
  assert.deepEqual(gerencial.children?.map((c) => c.label), ['Usuários', 'APIs', 'Uso do sistema', 'Automações']);
  assert.deepEqual(gerencial.children?.find((c) => c.label === 'Automações')?.acesso, ['automacoes']);
});

test('Home e menu lateral usam a mesma ordem e o mesmo arrastar', () => {
  for (const arquivo of ['src/pages/HomeDashboard.tsx', 'src/components/MenuLateral.tsx']) {
    const codigo = source(arquivo);
    assert.match(codigo, /useOrdemMenu\(\)/, arquivo);
    assert.match(codigo, /ordenar\(filtrarMenuPrincipal\(profile\)/, arquivo);
    assert.match(codigo, /draggable/, arquivo);
    assert.match(codigo, /onDrop=/, arquivo);
  }
  assert.match(source('src/components/ordemMenu.ts'), /localStorage\.setItem\(CHAVE/);
});

test('Restaurar ordem padrão: aparece na Home e no menu lateral só com a ordem mudada e apaga a ordem salva', () => {
  for (const arquivo of ['src/pages/HomeDashboard.tsx', 'src/components/MenuLateral.tsx']) {
    assert.match(source(arquivo), /\{personalizada (?:&& !busca\.trim\(\) )?&& \([\s\S]*?onClick=\{restaurar\}[\s\S]*?Restaurar ordem padrão/, arquivo);
  }
  const ordem = source('src/components/ordemMenu.ts');
  assert.match(ordem, /localStorage\.removeItem\(CHAVE\)/);
  assert.match(ordem, /setOrdem\(PADRAO\)/);
});

test('menu lateral: barra de rolagem fina e translúcida, no tema azul-marinho', () => {
  assert.match(source('src/components/MenuLateral.tsx'), /scrollbarWidth: 'thin', scrollbarColor: 'rgb\(255 255 255 \/ 0\.25\) transparent'/);
});

test('menu do ERP: a mesma barra de rolagem fina e translúcida', () => {
  assert.match(source('src/features/erp/erpMenu.css'), /\.erp-menu-arvore \{ scrollbar-width: thin; scrollbar-color: rgb\(255 255 255 \/ 0\.25\) transparent; \}/);
});

test('busca de páginas (2026-12-17): título ou descrição, sem acento, todas as palavras; título primeiro; só o que a pessoa abre', async () => {
  const { buscarPaginas, filtrarMenuPrincipal } = await import('../src/components/menuPrincipal');
  const adm2 = filtrarMenuPrincipal({ ativo: true, adm2: true, areas: {} } as never, false);
  const rotas = (termo: string) => buscarPaginas(adm2, termo).map((p) => p.to);
  assert.deepEqual(rotas(''), []);
  assert.deepEqual(rotas('   '), []);
  // Pelo título, com o nome do grupo e sem acento.
  assert.ok(rotas('cotacoes').includes('/compras/cotacoes'));
  assert.deepEqual(rotas('compras pedidos'), ['/compras/pedidos']);
  // Pela descrição: "diesel" só está na descrição das Bombas.
  assert.deepEqual(rotas('DIESEL'), ['/logistica/combustivel/bombas']);
  // Página única (sem grupo) também entra, pela descrição própria.
  assert.ok(rotas('quadros internos').includes('/friday'));
  // Quem acerta no título vem antes de quem acerta só na descrição.
  const cronograma = rotas('cronograma');
  assert.ok(cronograma.indexOf('/engenharia/cronograma') < cronograma.indexOf('/mecanica/viagens'));
  assert.deepEqual(rotas('xyzw'), []);
  // Só acha o que a pessoa pode abrir: com Compras "ver", o Painel não aparece.
  const soVer = filtrarMenuPrincipal({ ativo: true, adm2: false, areas: { compras: 'ver' } } as never, false);
  assert.deepEqual(buscarPaginas(soVer, 'compras').map((p) => p.to), ['/compras/pedidos']);
});

test('busca de páginas no cabeçalho da Home e no menu lateral', () => {
  const home = source('src/pages/HomeDashboard.tsx');
  assert.match(home, /buscarPaginas\(ordenar\(filtrarMenuPrincipal\(profile\)\), busca\)/);
  // Na Home, o campo fica à esquerda do cabeçalho (2026-12-17) e o texto vai no endereço (?busca=).
  assert.match(home, /useSearchParams\(\)\[0\]\.get\('busca'\)/);
  assert.match(source('src/components/BuscaPaginasCabecalho.tsx'), /'aria-label': 'Buscar página'/);
  const header = source('src/components/Header.tsx');
  assert.match(header, /\{naHome && \(\s*<Box sx=\{\{ flex: 1, minWidth: 0, display: 'flex' \}\}>\s*<BuscaPaginasCabecalho \/>/);
  assert.match(header, /naHome \? \{ flex: 'none', textAlign: 'center'/);
  const menu = source('src/components/MenuLateral.tsx');
  assert.match(menu, /buscarPaginas\(actions, busca\)/);
  assert.match(menu, /'aria-label': 'Buscar página'/);
});
