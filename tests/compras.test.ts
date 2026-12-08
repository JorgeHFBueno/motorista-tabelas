import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analisePrecos, documentoTexto, filtroInicial, fornecedoresDaSelecao, linhas, mensalPorEmpresa, precoBase, produtosDaSelecao, rankingMaterial,
  reaisCurto, resumoGasto, retratoValido, rotuloMes, seriePrecos, temFiltro, temFiltroPreco, descPadrao, desempenho, principalFornecedor, type Retrato,
} from '../src/features/compras/comprasCore';

// Gestão › Compras (2026-12-03; The Manuscript, 21_COMPRAS.md): as contas da tela, as mesmas da aba Compras do /MKI. Dados sintéticos.

const d: Retrato = {
  versao: 2, geradoEm: '2026-04-02', dadosAte: '2026-04-01',
  meses: [202601, 202602, 202603, 202604], mesesPreco: [202512, 202601, 202602, 202603, 202604], mesParcial: 202604, ultimoMesFechado: 202603,
  empresas: ['Márcia', 'Ledur', 'Artebase'], tiposGasto: ['Material', 'Máquinas e veículos'], regimes: ['Normal', 'Simples', 'MEI', 'CPF'],
  categorias: ['Aço', 'Cimento', 'Peças'],
  fornecedores: [
    { nome: 'Aços Sintéticos', documento: '12345678000199', uf: 'RS', regime: 0, fonteRegime: 'CRT' },
    { nome: 'Cimentos Sintéticos', documento: '98765432000110', uf: 'SC', regime: 1, fonteRegime: 'Simples' },
    { nome: 'Pessoa física', documento: 'CPF oculto', uf: 'RS', regime: 3, fonteRegime: '' },
  ],
  produtos: [{ nome: 'Vergalhão', unidade: 'KG', categoria: 0 }, { nome: 'Cimento', unidade: 'SC', categoria: 1 }, { nome: 'Pneu', unidade: 'UN', categoria: 2 }],
  itens: [
    [202601, 0, 0, 0, 0, 0, 1000, 200, 2],
    [202602, 1, 0, 0, 0, 0, 600, 100, 1],
    [202602, 1, 1, 1, 0, 1, 300, 10, 1],
    [202603, 2, 1, 1, 0, 1, 400, 10, 1],
    [202603, 0, 2, 2, 1, 2, 500, 1, 1],
    [202604, 0, 0, 0, 0, 0, 100, 10, 1],
  ],
  precos: [
    [0, 0, 0, 202512, 100, 400], [0, 0, 0, 202601, 200, 1000], [0, 1, 0, 202602, 100, 600], [0, 0, 0, 202603, 100, 700],
    [1, 1, 1, 202602, 10, 300], [1, 2, 1, 202603, 10, 400],
  ],
  notas: ['Valores sintéticos.'],
};

test('retrato: a tela só desenha o formato 2 com as listas', () => {
  assert.equal(retratoValido(d), true);
  assert.equal(retratoValido({ ...d, versao: 1 }), false);
  assert.equal(retratoValido({ ...d, meses: [] }), false);
  assert.equal(retratoValido(null), false);
});

test('filtros: período, empresa, tipo, categoria e fornecedor valem juntos; "pular" ignora um deles', () => {
  const f = filtroInicial(d);
  assert.equal(linhas(d, f).length, 6);
  assert.equal(temFiltro(d, f), false);
  const so = { ...f, empresa: 1 };
  assert.equal(linhas(d, so).length, 2);
  assert.equal(linhas(d, so, ['empresa']).length, 6);
  assert.equal(linhas(d, { ...f, de: 202602, ate: 202602 }).length, 2);
  assert.equal(linhas(d, { ...f, tipo: 1 }).length, 1);
  assert.equal(temFiltro(d, so), true);
});

test('gasto: total, média dos meses fechados (sem o parcial), maior mês e fornecedores', () => {
  const r = resumoGasto(d, filtroInicial(d));
  assert.equal(r.gasto, 2900);
  assert.equal(r.mesesFechados, 3);
  assert.equal(r.mediaFechados, 2800 / 3);
  assert.equal(r.maiorMes, 202601);
  assert.equal(r.fornecedores, 3);
  const mensal = mensalPorEmpresa(d, { ...filtroInicial(d), de: 202602, ate: 202602 });
  assert.equal(mensal.length, 4, 'o gráfico mostra todos os meses');
  assert.deepEqual(mensal[1].porEmpresa, [0, 900, 0]);
});

test('material: ranking das categorias só do tipo Material, com o acumulado', () => {
  const m = rankingMaterial(d, filtroInicial(d));
  assert.equal(m.gasto, 2400, 'Peças (máquinas e veículos) fica fora');
  assert.deepEqual(m.topo, [0, 1700]);
  assert.deepEqual(m.linhas.map((l) => [l.chave, l.posicao]), [[0, 1], [1, 2]]);
  assert.equal(m.linhas[1].acumulado, 1);
  assert.equal(m.demais, null);
});

test('produtos: preço médio, principal fornecedor e busca sem acento', () => {
  const p = produtosDaSelecao(d, filtroInicial(d), '');
  assert.equal(p.lista[0].chave, 0);
  assert.equal(p.lista[0].precoMedio, 1700 / 310);
  assert.equal(p.lista[0].fornecedor, 0);
  assert.deepEqual(produtosDaSelecao(d, filtroInicial(d), 'VERGALHAO').lista.map((x) => x.chave), [0]);
});

test('preços: base dos 3 meses anteriores, primeira compra do ano e mesmo mês do ano anterior', () => {
  const serie = seriePrecos(d, filtroInicial(d)).get(0)!;
  assert.equal(precoBase(d, '3m', serie, 202603), (400 + 1000 + 600) / (100 + 200 + 100));
  assert.equal(precoBase(d, 'ini', serie, 202603), 5, 'jan do ano analisado, não dez do anterior');
  assert.equal(precoBase(d, '12m', serie, 202603), null);
  const a = analisePrecos(d, filtroInicial(d), '');
  assert.equal(a.comparados, 2);
  assert.equal(a.subiram, 2);
  assert.equal(a.visiveis[0].chave, 0, 'o aumento que mais pesou primeiro');
  assert.equal(Math.round(a.visiveis[0].efeito), 200);
  assert.equal(a.selecionado, 0);
  assert.equal(analisePrecos(d, { ...filtroInicial(d), empresa: 2 }, '').comparados, 0, 'segue a empresa');
});

test('preços: ordem da tabela (crescente/decrescente), limites de variação e gasto; o ranking segue pelo efeito', () => {
  const f = filtroInicial(d);
  const ordem = (x: Partial<typeof f>) => analisePrecos(d, { ...f, ...x }, '').visiveis.map((v) => v.chave);
  // Vergalhão: 5 → 7 (+40%, +R$ 2/un., efeito 200, gasto 700); Cimento: 30 → 40 (+33%, +R$ 10/un., efeito 100, gasto 400).
  assert.deepEqual(ordem({}), [0, 1], 'padrão: maior efeito primeiro');
  assert.equal(temFiltroPreco(f), false);
  assert.deepEqual(ordem({ precoDesc: false }), [1, 0]);
  assert.deepEqual(ordem({ precoOrdem: 'variacao' }), [0, 1]);
  assert.deepEqual(ordem({ precoOrdem: 'variacao', precoDesc: false }), [1, 0]);
  assert.deepEqual(ordem({ precoOrdem: 'diferenca' }), [1, 0]);
  assert.deepEqual(ordem({ precoOrdem: 'agora' }), [1, 0]);
  assert.deepEqual(ordem({ precoOrdem: 'nome', precoDesc: false }), [1, 0], 'Cimento antes de Vergalhão');
  assert.deepEqual(ordem({ precoVarMin: 0.35 }), [0]);
  assert.deepEqual(ordem({ precoVarMax: 0.35 }), [1]);
  assert.deepEqual(ordem({ precoVarMin: 0.5 }), []);
  assert.deepEqual(ordem({ precoGastoMin: 500 }), [0]);
  const porNome = analisePrecos(d, { ...f, precoOrdem: 'nome', precoDesc: false }, '');
  assert.deepEqual(porNome.ranking.map((v) => v.chave), [0, 1], 'as barras continuam pelo efeito');
  assert.equal(porNome.selecionado, 0, 'o histórico abre no que mais pesou');
  assert.equal(porNome.visiveis[1].diferenca, 2);
  assert.equal(temFiltroPreco({ ...f, precoGastoMin: 500 }), true);
});

test('preços: queda conta como negativa na ordem e nos limites; Quedas começa pela maior queda', () => {
  // Pneu cai de 600 para 500 (-16,7%, -R$ 100/un., efeito -100) ao lado dos dois aumentos.
  const comQueda: Retrato = { ...d, precos: [...d.precos, [2, 0, 2, 202602, 1, 600], [2, 0, 2, 202603, 1, 500]] };
  const f = { ...filtroInicial(comQueda), precoDirecao: 'all' as const };
  const ordem = (x: Partial<typeof f>) => analisePrecos(comQueda, { ...f, ...x }, '').visiveis.map((v) => v.chave);
  assert.deepEqual(ordem({}), [0, 1, 2], 'Todos, decrescente: maiores aumentos primeiro, a queda no fim');
  assert.deepEqual(ordem({ precoDesc: false }), [2, 1, 0]);
  assert.deepEqual(ordem({ precoOrdem: 'variacao' }), [0, 1, 2]);
  assert.deepEqual(ordem({ precoOrdem: 'diferenca', precoDesc: false }), [2, 0, 1]);
  assert.deepEqual(ordem({ precoVarMax: -0.1 }), [2], 'máx. -10%: só quedas de 10% ou mais');
  assert.deepEqual(ordem({ precoVarMin: 0 }), [0, 1]);
  assert.deepEqual(ordem({ precoVarMin: -0.2, precoVarMax: 0.35 }), [1, 2]);
  assert.equal(descPadrao('efeito', 'dn'), false);
  assert.equal(descPadrao('gasto', 'dn'), true);
  assert.equal(descPadrao('nome', 'up'), false);
  const quedas = { ...f, precoDirecao: 'dn' as const, precoDesc: descPadrao('efeito', 'dn') };
  assert.deepEqual(analisePrecos(comQueda, quedas, '').visiveis.map((v) => v.chave), [2]);
  assert.equal(temFiltroPreco(quedas), false, 'o sentido padrão de Quedas não é filtro');
});

test('fornecedores: gasto por regime, filtro de regime, busca por nome ou CNPJ e ordem', () => {
  const f = filtroInicial(d);
  const r = fornecedoresDaSelecao(d, f, '');
  assert.deepEqual(r.porRegime.map((x) => x.valor), [1700, 700, 0, 500]);
  assert.deepEqual(r.lista.map((x) => x.chave), [0, 1, 2]);
  assert.deepEqual(fornecedoresDaSelecao(d, { ...f, regime: 1 }, '').lista.map((x) => x.chave), [1]);
  assert.deepEqual(fornecedoresDaSelecao(d, f, '98.765').lista.map((x) => x.chave), [1]);
  assert.deepEqual(fornecedoresDaSelecao(d, f, 'acos').lista.map((x) => x.chave), [0]);
  assert.deepEqual(fornecedoresDaSelecao(d, { ...f, ordem: 'nome', ordemDesc: false }, '').lista.map((x) => x.chave), [0, 1, 2]);
  assert.deepEqual(r.lista[0].empresas, [0, 1]);
});

test('formatação: mês, CNPJ, CPF oculto e valores curtos', () => {
  assert.equal(rotuloMes(202603), 'mar/2026');
  assert.equal(documentoTexto('12345678000199'), '12.345.678/0001-99');
  assert.equal(documentoTexto('CPF oculto'), 'CPF oculto');
  assert.equal(reaisCurto(2_500_000), 'R$ 2,50 mi');
  assert.equal(reaisCurto(12_300), 'R$ 12 mil');
});

test('desempenho: acima do menor preço de 6 meses, altas e quedas mês a mês, seguindo os filtros', () => {
  const f = filtroInicial(d);
  const serie = seriePrecos(d, f).get(0)!;
  assert.equal(precoBase(d, '6min', serie, 202603), 4);
  assert.equal(precoBase(d, '6min', serie, 202512), null);
  const r = desempenho(d, f);
  assert.deepEqual(r.porMes.map((m) => m.mes), [202601, 202602, 202603, 202604]);
  assert.equal(r.comparavel, 2700);
  assert.equal(r.acima, 800);
  assert.ok(Math.abs(r.altas - (200 + 400 / 3 + 200 + 100)) < 1e-9);
  assert.equal(r.quedas, 0);
  assert.deepEqual(r.produtos, [[0, 700], [1, 100]]);
  assert.deepEqual(r.categorias, [[0, 700], [1, 100]]);
  assert.equal(desempenho(d, { ...f, de: 202603, ate: 202603 }).acima, 400);
  assert.equal(desempenho(d, { ...f, categoria: 1 }).acima, 100);
});

test('desempenho: preço 3 vezes longe do menor fica fora (costuma ser erro de unidade)', () => {
  const x: Retrato = { ...d, precos: [...d.precos, [2, 0, 2, 202601, 1, 100], [2, 0, 2, 202602, 1, 400]] };
  const r = desempenho(x, filtroInicial(x));
  assert.equal(r.acima, 800);
  assert.equal(r.comparavel, 2700);
});

test('principal fornecedor: maiores categorias de material, sem o filtro de fornecedor', () => {
  const f = filtroInicial(d);
  assert.deepEqual(principalFornecedor(d, f), [
    { categoria: 0, valor: 1700, fornecedor: 0, participacao: 1, fornecedores: 1 },
    { categoria: 1, valor: 700, fornecedor: 1, participacao: 1, fornecedores: 1 },
  ]);
  assert.deepEqual(principalFornecedor(d, { ...f, fornecedor: 1 }), principalFornecedor(d, f));
  const y: Retrato = { ...d, itens: [...d.itens, [202602, 1, 0, 1, 0, 0, 300, 50, 1]] };
  assert.equal(principalFornecedor(y, f)[0].participacao, 1700 / 2000);
  assert.equal(principalFornecedor(y, f)[0].fornecedores, 2);
});
