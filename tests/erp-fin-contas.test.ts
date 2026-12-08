import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  conferirPaisDoElevor, contaAcima as contaAcimaNoMapa, historicosDoElevor, MASCARA_CONTA, planoContasDoElevor,
} from '../tools/erp-elevor/limpezaFinanceiroContas';
import {
  conferirContaNoPlano, contaAcima, contaDaFicha, filtrarContas, grauDaConta, MARCAS_CONTA, opcoesDestino, valoresDaConta,
} from '../src/features/erp/financeiro/planoContasReal';
import { conferirHistoricoReal, filtrarHistoricosReais } from '../src/features/erp/financeiro/historicosReal';

// Linha do Elevor como vem da 360 (números como texto, marcas booleanas ou nulas).
const linha = (Cod: string, Conta: string, Descricao: string, extra: Record<string, unknown> = {}) => ({
  Cod, ContaNumero: Cod, Conta, Descricao, NomeGrupoDespesa: Descricao.slice(0, 40), GrauConta: String(Conta.split('.').length), CodContaPai: null,
  TipoAnalize: Conta.split('.').length === 5 ? '1' : '0', TipoConta: '04', PlanoConta: '0', TipoDespesa: '0', subgrupo: 'N', Destino: null, CodPlanos: '1',
  BloquearLancamentosFinanceiro: false, BloquearLancamentosManuaisContabilidade: null, NaoListarRelatorioFluxoCaixa: null,
  NaoListarRelatorioAnaliseDespesasReceitas: false, NaoListarPainelFinanceiro: false, NaoConsiderarPainelOrcamento: null, NaoListarLivroFiscalCaixa: false,
  NaoListarECD: false, IncluirEFD: false, PlanoContasReferencial: '', AgrupamentoFinanceiro: '', ContaIntegracao: null, ...extra,
});
const PLANO = [
  linha('1', '1', 'ATIVO', { TipoConta: '01', CodContaPai: '0', TipoDespesa: '2' }),
  linha('2', '1.1', 'ATIVO CIRCULANTE', { TipoConta: '01', CodContaPai: '1' }),
  linha('3', '1.1.1', 'DISPONIVEL', { TipoConta: '01', CodContaPai: '2' }),
  linha('4', '1.1.1.01', 'CAIXA GERAL', { TipoConta: '01', CodContaPai: '3' }),
  linha('5', '1.1.1.01.01', 'CAIXA', { TipoConta: '01', CodContaPai: '4', subgrupo: 'B', BloquearLancamentosFinanceiro: true }),
  linha('20', '1.1.1.09', 'ESTOQUES', { TipoConta: '0', CodContaPai: '3' }),
  linha('87', '3', 'CONTAS DE RESULTADO', { PlanoConta: '1', CodContaPai: '0' }),
  linha('247', '2.4.1.02.02', 'APURACAO DO RESULTADO', { CodContaPai: '87' }),
  linha('24', '2', 'PASSIVO', { TipoConta: '02', PlanoConta: '1', CodContaPai: '0' }),
  linha('269', '3.1.1.01.01', 'VENDA  DE MERCADORIAS\t', { Destino: '247', NaoConsiderarPainelOrcamento: true, NaoListarECD: true }),
  linha('359', '6', 'INATIVAS'),
  linha('290', '6.1.1.01.01', 'VENDA ENTRE EMPRESAS - Inativada', { CodContaPai: '11' }),
];

test('plano de contas: converts the Elevor rows into text items, sorted by code, with the dropped columns out', () => {
  const itens = planoContasDoElevor(PLANO);
  assert.deepEqual(itens.map((i) => i.codigo), ['1', '2', '3', '4', '5', '20', '24', '87', '247', '269', '290', '359']);
  const caixa = itens.find((i) => i.codigo === '5')!;
  assert.deepEqual(caixa, {
    codigo: '5', conta: '1.1.1.01.01', descricao: 'CAIXA', analitica: '1', tipoConta: '01', natureza: 'D', tipoDespesa: '0', especifico: 'B', destino: '',
    bloquearFinanceiro: '1', bloquearContabilidade: '', foraFluxoCaixa: '', foraAnaliseDespesas: '', foraPainelFinanceiro: '', foraOrcamento: '',
    foraLivroCaixa: '', foraECD: '',
  });
  const venda = itens.find((i) => i.codigo === '269')!;
  assert.equal(venda.descricao, 'VENDA DE MERCADORIAS');
  assert.equal(venda.destino, '247');
  assert.equal(venda.foraOrcamento, '1');
  assert.equal(venda.foraECD, '1');
  // TipoConta 0 (não informado) fica vazio; PlanoConta 1 é Credora; a descrição fica como veio (só os espaços).
  assert.equal(itens.find((i) => i.codigo === '20')!.tipoConta, '');
  assert.equal(itens.find((i) => i.codigo === '87')!.natureza, 'C');
  assert.equal(itens.find((i) => i.codigo === '290')!.descricao, 'VENDA ENTRE EMPRESAS - Inativada');
  assert.ok(itens.every((i) => Object.values(i).every((v) => typeof v === 'string')));
  assert.ok(itens.every((i) => !('pai' in i) && !('grau' in i)));
});

test('plano de contas: refuses broken rows', () => {
  assert.throws(() => planoContasDoElevor([...PLANO, linha('', '1.2', 'X')]), /sem Cod/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('5', '1.2', 'X')]), /Cod repetido/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('900', '1.1', 'X')]), /classificação repetida/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('900', '1.1.1.1', 'X')]), /máscara/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('900', '4.1', 'X')]), /sem conta acima/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('900', '1.1.1.01.02', 'X', { Destino: '999' })]), /destino 999/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('900', '1.2', '  ')]), /sem descrição/);
  assert.throws(() => planoContasDoElevor([...PLANO, linha('900', '1.2', 'X', { subgrupo: 'Z' })]), /subgrupo/);
  // Conta abaixo de uma analítica.
  assert.throws(() => planoContasDoElevor(PLANO.map((l) => (l.Cod === '4' ? { ...l, TipoAnalize: '1' } : l))), /abaixo da conta analítica 1\.1\.1\.01/);
});

test('plano de contas: the tree comes from the classification; CodContaPai is only reported', () => {
  assert.ok(MASCARA_CONTA.test('1.1.3.02.01') && MASCARA_CONTA.test('3') && !MASCARA_CONTA.test('1.1.3.2') && !MASCARA_CONTA.test('1.1.1.01.001'));
  const porConta = new Map(planoContasDoElevor(PLANO).map((i) => [i.conta, i]));
  assert.equal(contaAcimaNoMapa('6.1.1.01.01', porConta)?.codigo, '359');
  assert.equal(contaAcimaNoMapa('1.1.1.01.01', porConta)?.codigo, '4');
  assert.equal(contaAcimaNoMapa('1', porConta), undefined);
  assert.equal(contaAcima('6.1.1.01.01', [...porConta.values()] as unknown as Array<Record<string, string>>)?.codigo, '359');
  const r = conferirPaisDoElevor(PLANO);
  assert.equal(r.confere, 5);
  assert.equal(r.raiz, 4);
  assert.equal(r.vazio, 1);
  assert.deepEqual(r.inexistente, ['6.1.1.01.01 → 11']);
  assert.deepEqual(r.diferente, ['2.4.1.02.02 → 3 (esperada 2)']);
  assert.deepEqual(r.lacunas.sort(), ['2.4.1.02.02', '3.1.1.01.01', '6.1.1.01.01']);
});

test('plano de contas (ficha): values, item from the form and the same check as the Function', () => {
  const contas = planoContasDoElevor(PLANO) as unknown as Array<Record<string, string>>;
  const venda = contas.find((c) => c.codigo === '269')!;
  const v = valoresDaConta(venda, contas);
  assert.equal(v.Graus, '5');
  assert.equal(v['Conta Acima'], '3 CONTAS DE RESULTADO');
  assert.equal(v['Destino (Resultado)'], '247 - 2.4.1.02.02 APURACAO DO RESULTADO');
  assert.equal(v['Tipo Conta'], '04 - Conta de Resultado');
  assert.equal(v['Plano Conta'], 'Devedora');
  assert.equal(v.Análise, 'Analítica');
  assert.equal(v.Específico, 'N/D');
  assert.equal(v['Não Considerar no Painel Orçamento'], 'Sim');
  assert.deepEqual(contaDaFicha(v), venda);
  assert.equal(valoresDaConta(venda, contas, true).Código, '');
  assert.equal(valoresDaConta(null, contas)['Plano Conta'], 'Devedora');
  assert.equal(MARCAS_CONTA.length, 8);
  assert.deepEqual(opcoesDestino(contas).slice(0, 2), ['5 - 1.1.1.01.01 CAIXA', '247 - 2.4.1.02.02 APURACAO DO RESULTADO']);
  assert.equal(grauDaConta(''), 0);

  const nova = { ...venda, codigo: '', conta: '1.1.1.01.02', descricao: 'BANCO' };
  assert.equal(conferirContaNoPlano(nova, contas), '');
  assert.match(conferirContaNoPlano({ ...nova, conta: '1.1.1.01.01' }, contas), /já existe \(5 - CAIXA\)/);
  assert.match(conferirContaNoPlano({ ...nova, conta: '1.1.1.1' }, contas), /máscara/);
  assert.match(conferirContaNoPlano({ ...nova, conta: '4.1' }, contas), /Não existe a conta 4/);
  assert.match(conferirContaNoPlano({ ...nova, descricao: '' }, contas), /Descrição/);
  assert.match(conferirContaNoPlano({ ...nova, tipoDespesa: '' }, contas), /Tipo Despesa/);
  assert.match(conferirContaNoPlano({ ...nova, destino: '999' }, contas), /destino 999/);
  // A analítica não pode ter contas abaixo; a conta com contas abaixo não vira analítica nem muda de classificação.
  const comCaixaAnalitica = contas.filter((c) => c.codigo !== '5').map((c) => (c.codigo === '4' ? { ...c, analitica: '1' } : c));
  assert.match(conferirContaNoPlano(nova, comCaixaAnalitica), /1\.1\.1\.01 é analítica: não pode ter contas abaixo/);
  const caixaGeral = contas.find((c) => c.codigo === '4')!;
  assert.match(conferirContaNoPlano({ ...caixaGeral, analitica: '1' }, contas), /fica sintética/);
  assert.match(conferirContaNoPlano({ ...caixaGeral, conta: '1.1.1.02' }, contas), /a classificação não muda/);
  assert.equal(conferirContaNoPlano({ ...caixaGeral, descricao: 'CAIXA GERAL E FUNDO FIXO' }, contas), '');
  // Editar a própria conta não conta como repetida.
  assert.equal(conferirContaNoPlano(venda, contas), '');
});

test('plano de contas (consulta): search by classification or description, ordered by classification', () => {
  const contas = planoContasDoElevor(PLANO) as unknown as Array<Record<string, string>>;
  assert.deepEqual(filtrarContas(contas, '').slice(0, 3).map((c) => c.conta), ['1', '1.1', '1.1.1']);
  assert.deepEqual(filtrarContas(contas, 'caixa').map((c) => c.codigo), ['4', '5']);
  assert.deepEqual(filtrarContas(contas, '6.1').map((c) => c.codigo), ['290']);
  assert.deepEqual(filtrarContas(contas, 'apuração').map((c) => c.codigo), ['247']);
});

test('históricos: code, uppercase description without extra spaces, all active; refuses broken rows', () => {
  const linhas = [
    { Cod: '10', Descricao: 'VALOR COMPRA A VISTA NF', CodEmpresas: null, CodPlanos: null },
    { Cod: '2', Descricao: 'pgto  ref. ', CodEmpresas: null, CodPlanos: null },
  ];
  assert.deepEqual(historicosDoElevor(linhas), [
    { codigo: '2', descricao: 'PGTO REF.', ativo: '1' }, { codigo: '10', descricao: 'VALOR COMPRA A VISTA NF', ativo: '1' },
  ]);
  assert.throws(() => historicosDoElevor([...linhas, { Cod: null, Descricao: 'X' }]), /sem Cod/);
  assert.throws(() => historicosDoElevor([...linhas, { Cod: '2', Descricao: 'X' }]), /repetido/);
  assert.throws(() => historicosDoElevor([...linhas, { Cod: '3', Descricao: ' ' }]), /sem descrição/);
});

test('históricos (consulta e ficha): exact code, description by part, ordered by code; description required', () => {
  const itens = [{ codigo: '10', descricao: 'VALOR COMPRA A VISTA NF', ativo: '1' }, { codigo: '2', descricao: 'PAGO CONFORME DARF', ativo: '1' },
    { codigo: '1', descricao: 'VLR REF.', ativo: '' }];
  assert.deepEqual(filtrarHistoricosReais(itens, '', '').map((h) => h.codigo), ['1', '2', '10']);
  assert.deepEqual(filtrarHistoricosReais(itens, '010', '').map((h) => h.codigo), ['10']);
  assert.deepEqual(filtrarHistoricosReais(itens, '', 'darf').map((h) => h.codigo), ['2']);
  assert.deepEqual(filtrarHistoricosReais(itens, 'x', 'ref').map((h) => h.codigo), ['1']);
  assert.equal(conferirHistoricoReal('  '), 'Informe a Descrição.');
  assert.equal(conferirHistoricoReal('A'.repeat(201)), 'A Descrição tem até 200 letras.');
  assert.equal(conferirHistoricoReal('PAGO CONFORME GUIA'), '');
});
