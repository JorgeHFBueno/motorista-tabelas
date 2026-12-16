import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEM_FILTROS, agrupar, camposDoForm, diasDoMes, doDiaFiltrado, esteEOsSeguintes, filtrar, formVazio, lancamentoDoDocumento, lancamentoParaForm, noPeriodo,
  ordenar, pertoDeVencer, porDia, prazo, situacao, somarMeses, titulo, validarLancamento, valorDoCampo, vencimentosDaSerie, type Lancamento,
} from '../src/features/escritorio/controleDominio';

// Escritório › Controle (2026-12-14; The Manuscript, escritorio-controle.md).
const hoje = '2026-12-14';
const l = (id: string, extra: Partial<Lancamento> = {}): Lancamento => ({
  id, tipo: 'aluguel', obraId: 'o1', obraNome: 'SINIMBU', mestreId: 'dine', mestreNome: 'DINE', descricao: '', valor: 1000,
  vencimento: '2026-12-10', pagoEm: '', pagoNo: '', serieId: '', serieOrdem: 0, criadoPor: null, atualizadoPor: null, ...extra,
});

test('controle: nothing is required — an empty form is valid', () => {
  assert.equal(validarLancamento(formVazio()), '');
  assert.deepEqual(camposDoForm(formVazio()), {
    tipo: '', obraId: '', obraNome: '', mestreId: '', mestreNome: '', descricao: '', valor: null, vencimento: '', pagoEm: '', pagoNo: '',
  });
});

test('controle: the value is typed in pt-BR; garbage is refused', () => {
  assert.equal(valorDoCampo('1.500,00'), 1500);
  assert.equal(valorDoCampo('89,9'), 89.9);
  assert.equal(valorDoCampo(''), null);
  assert.ok(Number.isNaN(valorDoCampo('abc')));
  assert.match(validarLancamento({ ...formVazio(), valor: 'abc' }), /Valor inválido/);
});

test('controle: repeating needs the first due date and 0..60 times', () => {
  assert.match(validarLancamento({ ...formVazio(), vezes: 3 }), /vencimento do primeiro/);
  assert.equal(validarLancamento({ ...formVazio('2026-12-10'), vezes: 3 }), '');
  assert.match(validarLancamento({ ...formVazio('2026-12-10'), vezes: 61 }), /0 a 60/);
});

test('controle: monthly series keeps the day, falling to the last day of short months', () => {
  assert.deepEqual(vencimentosDaSerie('2026-01-31', 'mes', 3), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(vencimentosDaSerie('2026-11-10', 'mes', 2), ['2026-11-10', '2026-12-10', '2027-01-10']);
  assert.equal(somarMeses('2028-01-31', 1), '2028-02-29');
});

test('controle: weekly series adds 7 days; 0 times = a single record', () => {
  assert.deepEqual(vencimentosDaSerie('2026-12-28', 'semana', 2), ['2026-12-28', '2027-01-04', '2027-01-11']);
  assert.deepEqual(vencimentosDaSerie('2026-12-28', 'mes', 0), ['2026-12-28']);
  assert.deepEqual(vencimentosDaSerie('', 'mes', 0), ['']);
});

test('controle: "this and the following" takes the same series from its position on', () => {
  const s = [0, 1, 2, 3].map((i) => l(`s${i}`, { serieId: 's0', serieOrdem: i }));
  const lista = [...s, l('solto')];
  assert.deepEqual(esteEOsSeguintes(lista, s[2]).map((x) => x.id), ['s2', 's3']);
  assert.deepEqual(esteEOsSeguintes(lista, lista[4]).map((x) => x.id), ['solto']);
});

test('controle: reading a document tolerates missing and wrong fields', () => {
  const x = lancamentoDoDocumento('a', { tipo: 'piscina', valor: '10', vencimento: '10/12/2026', serieOrdem: -1 });
  assert.equal(x.tipo, '');
  assert.equal(x.valor, null);
  assert.equal(x.vencimento, '');
  assert.equal(x.serieOrdem, 0);
  assert.equal(lancamentoParaForm(l('b', { valor: 1500.5 })).valor, '1.500,50');
});

test('controle: situation is paid, overdue or to pay', () => {
  assert.equal(situacao(l('a', { pagoEm: '2026-12-01' }), hoje), 'pago');
  assert.equal(situacao(l('a', { vencimento: '2026-12-13' }), hoje), 'vencido');
  assert.equal(situacao(l('a', { vencimento: '2026-12-14' }), hoje), 'aPagar');
  assert.equal(situacao(l('a', { vencimento: '' }), hoje), 'aPagar');
});

test('controle: calendar month has 42 days from Monday; records go to their due day, sorted', () => {
  const dias = diasDoMes('2026-12');
  assert.equal(dias.length, 42);
  assert.equal(dias[0], '2026-11-30');
  assert.equal(dias[1], '2026-12-01');
  const mapa = porDia([l('b', { tipo: 'luz' }), l('a'), l('sem', { vencimento: '' })]);
  assert.deepEqual(mapa.get('2026-12-10')?.map((x) => x.id), ['a', 'b']);
  assert.equal([...mapa.keys()].length, 1);
  assert.deepEqual(ordenar([l('x', { vencimento: '' }), l('y')]).map((x) => x.id), ['y', 'x']);
});

test('controle: period by due date; without a date only in "tudo"', () => {
  const sem = l('a', { vencimento: '' });
  assert.equal(noPeriodo(l('b'), { tipo: 'mes', mes: '2026-12' }), true);
  assert.equal(noPeriodo(l('b'), { tipo: 'mes', mes: '2026-11' }), false);
  assert.equal(noPeriodo(l('b'), { tipo: 'ano', ano: '2026' }), true);
  assert.equal(noPeriodo(sem, { tipo: 'ano', ano: '2026' }), false);
  assert.equal(noPeriodo(sem, { tipo: 'tudo' }), true);
});

test('controle: groups by obra, mestre and type, with paid, to pay and overdue', () => {
  const lista = [
    l('a', { valor: 1000, pagoEm: '2026-12-09' }),
    l('b', { tipo: 'luz', valor: 200, vencimento: '2026-12-01' }),
    l('c', { obraId: '', obraNome: '', mestreId: 'jefe', mestreNome: 'JEFE', tipo: 'alimentacao', valor: 300, vencimento: '2026-12-20' }),
  ];
  const obras = agrupar(lista, 'obra', hoje);
  assert.deepEqual(obras.map((g) => g.rotulo), ['SINIMBU', 'Sem obra']);
  assert.deepEqual({ total: obras[0].total, pago: obras[0].pago, aPagar: obras[0].aPagar, vencido: obras[0].vencido }, { total: 1200, pago: 1000, aPagar: 200, vencido: 200 });
  assert.deepEqual(obras[0].porTipo, { aluguel: 1000, luz: 200 });
  assert.deepEqual(agrupar(lista, 'mestre', hoje).map((g) => [g.rotulo, g.total]), [['DINE', 1200], ['JEFE', 300]]);
  assert.deepEqual(agrupar(lista, 'tipo', hoje).map((g) => g.chave), ['aluguel', 'alimentacao', 'luz']);
});

test('controle: near due = overdue and open ones within N days', () => {
  const lista = [l('venc', { vencimento: '2026-12-01' }), l('hoje', { vencimento: hoje }), l('7d', { vencimento: '2026-12-21' }),
    l('8d', { vencimento: '2026-12-22' }), l('pago', { vencimento: '2026-12-15', pagoEm: '2026-12-10' }), l('sem', { vencimento: '' })];
  const r = pertoDeVencer(lista, hoje, 7);
  assert.deepEqual(r.vencidos.map((x) => x.id), ['venc']);
  assert.deepEqual(r.proximos.map((x) => x.id), ['hoje', '7d']);
  assert.equal(prazo('2026-12-14', hoje), 'vence hoje');
  assert.equal(prazo('2026-12-17', hoje), 'vence em 3 dias');
  assert.equal(prazo('2026-12-01', hoje), 'venceu há 13 dias');
});

test('controle: filters by type, obra, mestre ("" = without), situation and accent-free search', () => {
  const lista = [l('a', { descricao: 'Água da casa', tipo: 'agua' }), l('b', { obraId: '', obraNome: '' }), l('c', { pagoEm: '2026-12-10' })];
  assert.deepEqual(filtrar(lista, { ...SEM_FILTROS, busca: 'agua' }, hoje).map((x) => x.id), ['a']);
  assert.deepEqual(filtrar(lista, { ...SEM_FILTROS, obraId: '' }, hoje).map((x) => x.id), ['b']);
  assert.deepEqual(filtrar(lista, { ...SEM_FILTROS, situacao: 'pago' }, hoje).map((x) => x.id), ['c']);
  assert.deepEqual(filtrar(lista, { ...SEM_FILTROS, tipo: 'agua' }, hoje).map((x) => x.id), ['a']);
});

test('controle: the pill shows the description, or the type and the obra', () => {
  assert.equal(titulo(l('a')), 'Aluguel · SINIMBU');
  assert.equal(titulo(l('a', { descricao: 'Casa da Rua X' })), 'Casa da Rua X');
  assert.equal(titulo(l('a', { tipo: '', obraNome: '' })), 'Sem tipo');
  assert.equal(titulo(l('a', { tipo: 'luz', obraNome: 'SIN — SINIMBU 50M' })), 'Luz · SIN');
});

test('controle: paid in the caixa or the banco; unpaid never keeps it; old documents have none', () => {
  assert.equal(camposDoForm({ ...formVazio(), pagoEm: '2026-12-16', pagoNo: 'caixa' }).pagoNo, 'caixa');
  assert.equal(camposDoForm({ ...formVazio(), pagoEm: '', pagoNo: 'banco' }).pagoNo, '');
  assert.equal(lancamentoDoDocumento('a', { pagoEm: '2026-12-16', pagoNo: 'banco' }).pagoNo, 'banco');
  assert.equal(lancamentoDoDocumento('a', { pagoEm: '2026-12-16', pagoNo: 'pix' }).pagoNo, '');
  assert.equal(lancamentoDoDocumento('a', { pagoEm: '', pagoNo: 'caixa' }).pagoNo, '');
  assert.equal(lancamentoDoDocumento('a', { pagoEm: '2026-12-16' }).pagoNo, '');
  assert.equal(lancamentoParaForm(l('b', { pagoEm: '2026-12-16', pagoNo: 'caixa' })).pagoNo, 'caixa');
});

test('controle: the day sums everything, or only what was paid in the caixa / the banco', () => {
  const dia = [
    l('a', { valor: 100, pagoEm: '2026-12-10', pagoNo: 'caixa' }),
    l('b', { valor: 250.5, pagoEm: '2026-12-10', pagoNo: 'banco' }),
    l('c', { valor: 40, pagoEm: '2026-12-10', pagoNo: 'caixa' }),
    l('d', { valor: 999 }),
    l('e', { valor: null, pagoEm: '2026-12-10', pagoNo: 'caixa' }),
  ];
  assert.deepEqual(doDiaFiltrado(dia, 'todos').total, 1389.5);
  assert.equal(doDiaFiltrado(dia, 'todos').itens.length, 5);
  assert.deepEqual(doDiaFiltrado(dia, 'caixa'), { itens: [dia[0], dia[2], dia[4]], total: 140 });
  assert.deepEqual(doDiaFiltrado(dia, 'banco'), { itens: [dia[1]], total: 250.5 });
  assert.deepEqual(doDiaFiltrado([], 'caixa'), { itens: [], total: 0 });
});
