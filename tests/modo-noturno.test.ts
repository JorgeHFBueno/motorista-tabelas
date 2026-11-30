import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { claroEscuro, fundoSuave, TEXTO_MARINHO } from '../src/theme/cores';

const source = (path: string) => readFileSync(path, 'utf8');

test('tema com os dois esquemas no atributo data-tema; a escolha fica em ledur:tema, claro por padrão', () => {
  const tema = source('src/theme/ledurTheme.ts');
  assert.match(tema, /cssVariables: \{ colorSchemeSelector: `\[\$\{ATRIBUTO_TEMA\}="%s"\]` \}/);
  assert.match(tema, /colorSchemes: \{\s*light: \{[\s\S]*dark: \{/);
  assert.match(tema, /export const CHAVE_TEMA = 'ledur:tema'/);
  assert.match(source('src/main.tsx'), /<ThemeProvider theme=\{ledurTheme\} defaultMode="light" modeStorageKey=\{CHAVE_TEMA\}>/);
  // Antes do React: sem piscar em branco, e o Bootstrap (ERP) junto.
  const html = source('index.html');
  assert.match(html, /localStorage\.getItem\('ledur:tema'\) === 'dark'/);
  assert.match(html, /setAttribute\('data-tema', modo\)[\s\S]*setAttribute\('data-bs-theme', modo\)/);
});

test('variáveis --ledur-* têm a versão escura e o color-scheme que o light-dark() usa', () => {
  const css = source('src/index.css');
  assert.match(css, /\[data-tema="dark"\] \{[^}]*--ledur-background: #0f151b;[^}]*color-scheme: dark;/);
  assert.match(css, /:root \{\s*--ledur-cabecalho: #12293b;\s*color-scheme: light;/);
});

test('chave "Modo noturno" no menu do usuário; cabeçalho e menu lateral no azul-marinho nos dois modos', () => {
  const header = source('src/components/Header.tsx');
  assert.match(header, /<MenuItem onClick=\{alternarModoNoturno\} role="menuitemcheckbox" aria-checked=\{noturno\}>[\s\S]*Modo noturno[\s\S]*<Switch[^>]*checked=\{noturno\}/);
  assert.match(header, /bgcolor: 'var\(--ledur-cabecalho\)'/);
  assert.match(source('src/components/MenuLateral.tsx'), /bgcolor: 'var\(--ledur-cabecalho\)'/);
  assert.match(source('src/theme/useModoNoturno.ts'), /setMode\(noturno \? 'light' : 'dark'\)/);
});

test('cores que mudam com o modo: a clara de sempre e a escura', () => {
  assert.equal(claroEscuro('#fff', '#000'), 'light-dark(#fff, #000)');
  assert.equal(TEXTO_MARINHO, 'light-dark(#12293B, #E6ECF1)');
  assert.equal(fundoSuave('#EAF4FF', '#1F4E8C'), 'light-dark(#EAF4FF, color-mix(in srgb, #1F4E8C 18%, #161e26))');
});

test('Friday: só o status vazio (sem texto, cinza padrão) escurece no modo noturno', async () => {
  const { corDoStatus } = await import('../src/features/friday-gestao-interna/util');
  assert.equal(corDoStatus(undefined), 'light-dark(#c4c4c4, #3a4654)');
  assert.equal(corDoStatus({ texto: '', cor: '#C4C4C4' }), 'light-dark(#c4c4c4, #3a4654)');
  // Rótulo com texto mantém a cor escolhida, mesmo que seja o cinza.
  assert.equal(corDoStatus({ texto: 'Parado', cor: '#c4c4c4' }), '#c4c4c4');
  assert.equal(corDoStatus({ texto: '', cor: '#00a36c' }), '#00a36c');
  assert.match(source('src/features/friday-gestao-interna/quadro/Celula.tsx'), /className="cel cel-status" style=\{\{ background: corDoStatus\(r\)/);
  assert.match(source('src/features/friday-gestao-interna/quadro/Tabela.tsx'), /style=\{\{ background: corDoStatus\(r\), flexGrow/);
});
