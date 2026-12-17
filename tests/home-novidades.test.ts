import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { lerCommit, lerCommits, novidadesPara, resumir } from '../src/features/home/novidadesCore';
import { prazosProximos } from '../src/features/home/prazosCore';

const source = (path: string) => readFileSync(path, 'utf8');

test('novidade: só a primeira frase do commit, com maiúscula, cortada no " — " ou no "; "', () => {
  assert.equal(resumir('Exclusão de Baixas em demonstração — a FN_LancamentosBaixas do Elevor'), 'Exclusão de Baixas em demonstração');
  assert.equal(resumir('botão "Restaurar ordem padrão" na Home; apaga a ordem salva'), 'Botão "Restaurar ordem padrão" na Home');
  assert.equal(resumir('texto da barra menor (14 px; 13 no celular)'), 'Texto da barra menor');
  const longa = resumir('palavra '.repeat(60));
  assert.ok(longa.length <= 180 && longa.endsWith('…'));
});

test('novidade: escopo vira etiqueta e área; geral aparece para todos; técnico, docs e merge ficam de fora', () => {
  assert.deepEqual(lerCommit('2026-11-30\tfeat(erp): Recibos em demonstração — detalhe'), { data: '2026-11-30', tipo: 'novo', areas: ['erp'], etiqueta: 'ERP', texto: 'Recibos em demonstração' });
  assert.deepEqual(lerCommit('2026-11-30\tfix(menu): botão some'), { data: '2026-11-30', tipo: 'correcao', areas: [], etiqueta: 'Geral', texto: 'Botão some' });
  assert.equal(lerCommit('2026-11-30\tperf(cadastros): lista mais rápida')?.tipo, 'melhoria');
  assert.deepEqual(lerCommit('2026-11-30\tfeat(obras,logistica): PDF do lote')?.areas, ['engenharia', 'logistica']);
  for (const linha of ['2026-11-30\tfeat(testes): x', '2026-11-30\tfeat(rules): x', '2026-11-30\tdocs(web): x', '2026-11-30\tMerge pull request #15', '2026-11-30\tfeat(novo-escopo): x', '2026-11-30\tfeat(erp,dev): x']) {
    assert.equal(lerCommit(linha), null, linha);
  }
  assert.equal(lerCommits('2026-11-30\tfeat(erp): a\r\n2026-11-29\tchore: b\n2026-11-28\tfeat(friday): c').length, 2);
});

test('novidade: nada ligado ao Retr0 (DEV, corvo, mascote) vai para a lista, nem com escopo geral (2026-12-11)', () => {
  for (const linha of [
    '2026-11-30\tfeat(dev): favicon da aba em /dev',
    '2026-11-25\tfeat(corvo): placa com o corvo confuso',
    '2026-12-10\tfeat(ferramentas): ferramenta Corvo — o corvo 3D, para quem usa o corvo nos avisos (Retr0)',
    '2026-11-25\tfeat(pwa): aviso de atualização com o corvo — teclando',
    '2026-12-09\tfeat(avisos): desenhos de obra no lugar do corvo — ponte e galpão',
    '2026-11-25\tfeat(avisos): right-click menu and reactions; /dev invite and "JOGUE" between Retr0',
    '2026-12-11\tfeat(menu): visual Retro só para quem tem a credencial',
  ]) assert.equal(lerCommit(linha), null, linha);
  // palavras parecidas não contam
  assert.equal(lerCommit('2026-12-11\tfeat(cadastros): ajuste retroativo de devoluções em /devolucoes')?.texto, 'Ajuste retroativo de devoluções em /devolucoes');
});

test('novidades da pessoa: as gerais e as das áreas que ela vê, até 10', () => {
  const lista = lerCommits(['2026-11-30\tfeat(erp): a', '2026-11-30\tfeat(web): b', '2026-11-30\tfeat(friday): c', '2026-11-30\tfeat(cronograma): d'].join('\n'));
  assert.deepEqual(novidadesPara(lista, (a) => a === 'friday').map((n) => n.texto), ['B', 'C']);
  assert.deepEqual(novidadesPara(lista, (a) => a === 'logistica').map((n) => n.texto), ['B', 'D']);
  assert.deepEqual(novidadesPara(lista, () => true, 2).map((n) => n.texto), ['A', 'B']);
});

test('prazos do Friday: não concluídos, atrasados ou até 7 dias, do mais antigo ao mais novo', () => {
  const item = (id: number, data: string | null, extra = {}) => ({ id, quadro_id: 3, quadro_nome: 'Obras', nome: `Item ${id}`, data, ...extra });
  const lista = prazosProximos([
    item(1, '2026-12-08'), item(2, '2026-11-28'), item(3, '2026-11-30'), item(4, '2026-12-07'),
    item(5, null), item(6, '2026-11-20', { concluido: true }), item(7, '2026-11-29', { abrir_item_id: 70 }),
  ], '2026-11-30');
  assert.deepEqual(lista.map((p) => p.nome), ['Item 2', 'Item 7', 'Item 3', 'Item 4']);
  assert.deepEqual([lista[0].atrasado, lista[0].diasAtraso, lista[2].hoje], [true, 2, true]);
  assert.equal(lista[1].rota, '/friday/quadros/3?item=70');
});

test('Home: painel acima das áreas (no celular, embaixo); novidades do build pelo git log; deploy com os últimos 300 commits', () => {
  assert.match(source('src/pages/HomeDashboard.tsx'), /order: \{ xs: 1, sm: 0 \}[^\n]*\}>\s*<PainelInicio \/>[\s\S]*display: 'grid'/);
  const painel = source('src/features/home/PainelInicio.tsx');
  assert.match(painel, /import novidades from 'virtual:novidades'/);
  assert.match(painel, /observarAvisos\(uid, setLista\)/);
  assert.match(painel, /\{friday && <Prazos uid=\{uid\} \/>\}/);
  assert.match(painel, /import\('\.\.\/friday-gestao-interna\/api'\)/);
  assert.match(painel, /VALIDADE_PRAZOS = 15 \* 60 \* 1000/);
  // > recolhido, ^ aberto; a escolha fica no navegador e, recolhido, nada é montado (nem lido).
  assert.match(painel, /\{aberto \? <KeyboardArrowUpRoundedIcon[^}]*\/> : <ChevronRightRoundedIcon/);
  assert.match(painel, /<Collapse in=\{aberto\} timeout="auto" unmountOnExit>/);
  // Barra no estilo dos cards das áreas, na largura toda; aberto, o conteúdo fica dentro do mesmo quadro.
  assert.match(painel, /<Card elevation=\{1\}>\s*<CardActionArea onClick=\{alternar\}[^>]*borderTop: `3px solid \$\{COR\.destaque\}`/);
  assert.match(painel, /<\/Collapse>\s*(<TutorialLancamento[\s\S]*?\/>\s*)?<\/Card>/);
  assert.match(painel, /localStorage\.setItem\(CHAVE_ABERTO, a \? '0' : '1'\)/);
  // Sem escolha salva: recolhido no celular (abaixo de 600 px), aberto no computador.
  assert.match(painel, /matchMedia\('\(max-width: 599\.95px\)'\)/);
  assert.match(painel, /salvo === '1' \? true : salvo === '0' \? false : !celular\(\)/);
  assert.match(source('vite.config.ts'), /execFileSync\('git', \['log', '-300', '--no-merges', '--pretty=%cs%x09%s'\]/);
  for (const f of ['firebase-hosting-merge.yml', 'firebase-hosting-pull-request.yml']) {
    assert.match(source(`.github/workflows/${f}`), /actions\/checkout@v4\n[^\n]*\n\s+with:\n\s+fetch-depth: 300/, f);
  }
});

test('lançamentos (2026-12-08): por área, destaque só do não visto até 30 dias, e o commit sai da lista automática', async () => {
  const { LANCAMENTOS, lancamentosPara, lancamentoEmDestaque, semCommitsDeLancamentos } = await import('../src/features/home/lancamentos');
  const l = (id: string, data: string, areas: string[] = [], commit?: string) => ({ id, data, titulo: id, resumo: '', areas, commit, passos: [{ titulo: 'a', texto: 'b' }] }) as never;
  const lista = [l('novo', '2026-12-08', ['erp']), l('geral', '2026-12-01', [], 'Marcação')];
  assert.deepEqual(lancamentosPara(lista, () => false).map((x: { id: string }) => x.id), ['geral']);
  assert.deepEqual(lancamentosPara(lista, (a) => a === 'erp').map((x: { id: string }) => x.id), ['novo', 'geral']);
  // soQuemEdita (2026-12-17): quem só vê a área não recebe; quem edita, sim. O WhatsApp das Cotações é só de quem edita Compras.
  const soEdita = [{ ...lista[0], id: 'edita', soQuemEdita: true as const }];
  assert.deepEqual(lancamentosPara(soEdita, (a) => a === 'erp', () => false), []);
  assert.deepEqual(lancamentosPara(soEdita, (a) => a === 'erp', (a) => a === 'erp').map((x: { id: string }) => x.id), ['edita']);
  const verCompras = lancamentosPara(LANCAMENTOS, (a) => a === 'compras', () => false).map((x: { id: string }) => x.id);
  assert.ok(!verCompras.includes('cotacoes-whatsapp'));
  assert.ok(lancamentosPara(LANCAMENTOS, (a) => a === 'compras', (a) => a === 'compras').some((x: { id: string }) => x.id === 'cotacoes-whatsapp'));
  const hoje = new Date('2026-12-10T12:00:00');
  assert.equal(lancamentoEmDestaque(lista, [], hoje)?.id, 'novo');
  assert.equal(lancamentoEmDestaque(lista, ['novo'], hoje)?.id, 'geral');
  assert.equal(lancamentoEmDestaque(lista, ['novo', 'geral'], hoje), null);
  assert.equal(lancamentoEmDestaque(lista, [], new Date('2027-02-01T12:00:00')), null);
  const itens = [{ texto: 'Marcação por página (piloto)' }, { texto: 'Outra coisa' }];
  assert.deepEqual(semCommitsDeLancamentos(itens, lista).map((n) => n.texto), ['Outra coisa']);
  // Todo lançamento tem id único, data, resumo e de 2 a 4 passos.
  assert.equal(new Set(LANCAMENTOS.map((x) => x.id)).size, LANCAMENTOS.length);
  for (const x of LANCAMENTOS) {
    assert.match(x.data, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(x.resumo && x.passos.length >= 2 && x.passos.length <= 4, x.id);
  }
});

test('lançamentos na tela: fixos no topo das Novidades com "Novo recurso" e "Como usar"; destaque no topo da Home', () => {
  const painel = source('src/features/home/PainelInicio.tsx');
  assert.match(painel, /label="Novo recurso"/);
  assert.match(painel, /onClick=\{\(\) => onComoUsar\(l\)\}[^>]*>Como usar</);
  assert.match(painel, /semCommitsDeLancamentos\(novidadesPara\(/);
  assert.match(source('src/pages/HomeDashboard.tsx'), /<DestaqueLancamento \/>\s*\{\/\* Para você/);
  const destaque = source('src/features/home/DestaqueLancamento.tsx');
  assert.match(destaque, /Novo recurso: \{destaque\.titulo\}/);
  assert.match(destaque, /aria-label="Dispensar"/);
});
