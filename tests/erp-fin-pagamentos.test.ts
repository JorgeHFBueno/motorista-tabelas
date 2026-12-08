import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bandeirasCartaoDoElevor, condicoesDoElevor, FORMAS_ELEVOR as FORMAS_LIMPEZA, meiosPagamentoDoElevor, textoDasTaxas,
  vencimentosDaCondicao as vencimentosLimpeza,
} from '../tools/erp-elevor/limpezaFinanceiroPagamentos';
import {
  conferirBandeiraReal, conferirCondicaoReal, conferirMeioReal, empresasDasCondicoes, filtrarBandeirasReal, filtrarCondicoesReal, filtrarMeiosReal,
  FORMAS_ELEVOR, FILTRO_CONDICOES_REAL, itemDaBandeira, itemDaCondicao, itemDoMeio, lerTaxasCredito, normalizarEmpresas, valoresBandeira,
  valoresCondicao, valoresMeio, vencimentosDaCondicao,
} from '../src/features/erp/financeiro/pagamentosReal';

const condicao = (extra: Record<string, unknown>) => ({
  Desconto: '0', Acrescimo: '0', Carencia: '0', TaxaJuros: null, JurosFator: '0', CodCondicoesFinanciamento: '0', Ativo: true, Geral: '1', ...extra,
});

test('limpeza Condições: interval as it came, empresas from the link table (empty = Geral), sorted by code', () => {
  const itens = condicoesDoElevor([
    condicao({ Cod: '12', Descricao: '7x', Parcelas: '7', IntervaloDias: '7/15/21/30/45/60/70', Geral: null }),
    condicao({ Cod: '5', Descricao: ' 02  Parcelas ', Parcelas: '2', IntervaloDias: '30', Ativo: false }),
  ], [{ Cod: '1', CodEmpresas: '3', CodCondicoes: '12' }, { Cod: '2', CodEmpresas: '1', CodCondicoes: '12' }]);
  assert.deepEqual(itens, [
    { codigo: '5', descricao: '02 Parcelas', parcelas: '2', intervalo: '30', empresas: '', ativo: '' },
    { codigo: '12', descricao: '7x', parcelas: '7', intervalo: '7/15/21/30/45/60/70', empresas: '1/3', ativo: '1' },
  ]);
  assert.throws(() => condicoesDoElevor([condicao({ Cod: '1', Descricao: 'X', Parcelas: '2', IntervaloDias: '30/20' })], []), /parcelas e intervalo/);
  assert.throws(() => condicoesDoElevor([condicao({ Cod: '1', Descricao: 'X', Parcelas: '1', IntervaloDias: '30', Carencia: '5' })], []), /Carencia/);
  assert.throws(() => condicoesDoElevor([condicao({ Cod: '1', Descricao: 'X', Parcelas: '1', IntervaloDias: '30', Geral: null })], []), /sem empresa/);
  assert.throws(() => condicoesDoElevor([condicao({ Cod: '1', Descricao: 'X', Parcelas: '1', IntervaloDias: '30' })], [{ CodEmpresas: '1', CodCondicoes: '1' }]), /geral com empresa/);
  assert.throws(() => condicoesDoElevor([condicao({ Cod: '1', Descricao: 'X', Parcelas: '1', IntervaloDias: '30' })], [{ CodEmpresas: '1', CodCondicoes: '9' }]), /não existe/);
  assert.throws(() => condicoesDoElevor([
    condicao({ Cod: '1', Descricao: 'Boleto 7', Parcelas: '1', IntervaloDias: '7' }), condicao({ Cod: '2', Descricao: 'BOLETO-7', Parcelas: '1', IntervaloDias: '7' }),
  ], []), /descrição repetida/);
});

test('Condições: due days from the interval, the same in the cleaning and on the screen', () => {
  for (const v of [vencimentosDaCondicao, vencimentosLimpeza]) {
    assert.deepEqual(v('3', '30'), [30, 60, 90]);
    assert.deepEqual(v('1', '0'), [0]);
    assert.deepEqual(v('3', '7/15/21'), [7, 15, 21]);
    assert.equal(v('2', '7/15/21'), null);
    assert.equal(v('2', '30/30'), null);
    assert.equal(v('0', '30'), null);
    assert.equal(v('1', '30 dias'), null);
  }
});

test('Condições screen: filter by empresa (Geral counts for all), text and situation; form round trip and checks', () => {
  const itens = [
    { codigo: '12', descricao: '7x', parcelas: '7', intervalo: '7/15/21/30/45/60/70', empresas: '3', ativo: '1' },
    { codigo: '4', descricao: '01 Parcela', parcelas: '1', intervalo: '30', empresas: '', ativo: '1' },
    { codigo: '13', descricao: 'Boleto 7 Dias', parcelas: '1', intervalo: '7', empresas: '1', ativo: '' },
  ];
  assert.deepEqual(filtrarCondicoesReal(itens, FILTRO_CONDICOES_REAL).map((c) => c.codigo), ['4', '12']);
  assert.deepEqual(filtrarCondicoesReal(itens, { empresa: '3', texto: '', situacao: '' }).map((c) => c.codigo), ['4', '12']);
  assert.deepEqual(filtrarCondicoesReal(itens, { empresa: '', texto: 'boleto', situacao: 'nao' }).map((c) => c.codigo), ['13']);
  assert.deepEqual(empresasDasCondicoes(itens), ['1', '3']);
  const v = valoresCondicao(itens[0]);
  assert.equal(v['Vencimentos (dias)'], '7/15/21/30/45/60/70');
  assert.equal(v.Ativo, 'Sim');
  assert.deepEqual(itemDaCondicao(v), itens[0]);
  assert.deepEqual(itemDaCondicao({ ...valoresCondicao(null), Descrição: ' 30/60 ', Parcelas: '2', Empresas: '1, 3' }),
    { codigo: '', descricao: '30/60', parcelas: '2', intervalo: '30', empresas: '1/3', ativo: '1' });
  assert.equal(conferirCondicaoReal(itens[0]), '');
  assert.match(conferirCondicaoReal({ ...itens[0], descricao: '' }), /Descrição/);
  assert.match(conferirCondicaoReal({ ...itens[0], parcelas: '361' }), /1 a 360/);
  assert.match(conferirCondicaoReal({ ...itens[0], parcelas: '6' }), /um dia por parcela/);
  assert.match(conferirCondicaoReal({ ...itens[0], intervalo: '30 dias' }), /Intervalo/);
  assert.match(conferirCondicaoReal({ ...itens[0], empresas: '1-3' }), /Empresas/);
  assert.equal(normalizarEmpresas(' 1 ; 3/ '), '1/3');
});

test('limpeza Meios de Pagamento: the forma code from the link table (fixed de-para), one per meio', () => {
  assert.deepEqual(FORMAS_LIMPEZA, FORMAS_ELEVOR);
  const meios = [{ Cod: '6', Descricao: 'Cartão de Crédito', Abreviatura: 'crd', Ativo: true }, { Cod: '1', Descricao: 'Boleto', Abreviatura: 'BOL', Ativo: true }];
  assert.deepEqual(meiosPagamentoDoElevor(meios, [{ CodMeiosPagamentos: '1', CodFormasPagamentos: '4' }, { CodMeiosPagamentos: '6', CodFormasPagamentos: 3, CodUsuarios: null }]), [
    { codigo: '1', descricao: 'Boleto', abreviatura: 'BOL', forma: '4', ativo: '1' },
    { codigo: '6', descricao: 'Cartão de Crédito', abreviatura: 'CRD', forma: '3', ativo: '1' },
  ]);
  assert.throws(() => meiosPagamentoDoElevor(meios, [{ CodMeiosPagamentos: '1', CodFormasPagamentos: '4' }]), /6 com 0 formas/);
  assert.throws(() => meiosPagamentoDoElevor(meios.slice(1), [{ CodMeiosPagamentos: '1', CodFormasPagamentos: '4' }, { CodMeiosPagamentos: '1', CodFormasPagamentos: '1' }]), /2 formas/);
  assert.throws(() => meiosPagamentoDoElevor(meios.slice(1), [{ CodMeiosPagamentos: '1', CodFormasPagamentos: '9' }]), /sem de-para/);
});

test('Meios screen: search in description or abbreviation, by description; form round trip and checks', () => {
  const itens = [{ codigo: '4', descricao: 'Carteira', abreviatura: 'CRT', forma: '1', ativo: '1' }, { codigo: '5', descricao: 'Débito em conta', abreviatura: 'DEB', forma: '5', ativo: '1' }];
  assert.deepEqual(filtrarMeiosReal(itens, 'debito').map((m) => m.codigo), ['5']);
  assert.deepEqual(filtrarMeiosReal(itens, 'crt').map((m) => m.codigo), ['4']);
  assert.deepEqual(filtrarMeiosReal(itens, '').map((m) => m.codigo), ['4', '5']);
  const v = valoresMeio(itens[1]);
  assert.equal(v['Forma de Pagamento'], '5 - A Prazo');
  assert.deepEqual(itemDoMeio(v), itens[1]);
  assert.equal(valoresMeio(null)['Forma de Pagamento'], '4 - Boleto');
  assert.equal(conferirMeioReal(itens[0]), '');
  assert.match(conferirMeioReal({ ...itens[0], abreviatura: 'ABCDEFG' }), /6 letras/);
  assert.match(conferirMeioReal({ ...itens[0], forma: '' }), /Forma/);
});

const vero = {
  cod: '1', Descricao: 'VERO', Ativo: '1', TipoPOS: '0', MetodoLimitacaoCasasDecimaisTaxa: '1', IdentificacaoTef: '', NaoConsiderarDiasUteisGerarParcelas: false,
  NaoConsiderarCalculoPrazoMedioCredito: false, CodPlanoContasTaxas: '272', UtilizaTEF: false, UtilizaPOS: false, TipoIntegrador: '0', GerarFinanceiroAdministradora: false,
  DiasRecebimentoDebito: '1', CodBancosVinculado: '4', CodPlanoContas: '0', FormaPIX: false, TipoTransacaoPermitida: '1', TipoContasReceber: '1', DiasRecebimentoCredito: '30',
  CodClientes: null, ObrigarIDTransacaoCartao: true,
};

test('limpeza Bandeiras: choices as Elevor codes, debit rate and the credit rate per installment as text', () => {
  const itens = bandeirasCartaoDoElevor(
    [vero, { ...vero, cod: '2', Descricao: 'PIX Banrisul', FormaPIX: true, TipoTransacaoPermitida: '2', TipoContasReceber: '2', DiasRecebimentoCredito: null, DiasRecebimentoDebito: '0', CodPlanoContasTaxas: null, MetodoLimitacaoCasasDecimaisTaxa: '0', NaoConsiderarDiasUteisGerarParcelas: null, ObrigarIDTransacaoCartao: false }],
    [{ Cod: '7', CodEmpresas: '1', CodBandeirasCartao: '1' }],
    [
      { CodBandeirasCartao: '1', PercentualTaxaAdministradora: '2', CodEmpresas: '1', Parcela: '5', DiasRecebimentoCreditoFaixaParcela: null },
      { CodBandeirasCartao: '1', PercentualTaxaAdministradora: 1.49, CodEmpresas: '1', Parcela: '1', DiasRecebimentoCreditoFaixaParcela: '30' },
      { CodBandeirasCartao: '1', PercentualTaxaAdministradora: 1.8, CodEmpresas: '1', Parcela: '2', DiasRecebimentoCreditoFaixaParcela: null },
    ],
    [{ CodEmpresas: '1', PercentualTaxaAdministradora: 0.99, CodBandeirasCartao: '1' }],
  );
  assert.deepEqual(itens, [
    {
      codigo: '1', descricao: 'VERO', situacao: '1', empresas: '1', administradora: '', gerarFinanceiroAdministradora: '', obrigarIdTransacao: '1', formaPix: '',
      contasReceber: '1', transacao: '1', naoConsiderarDiasUteis: '', banco: '4', planoContasTaxas: '272', diasDebito: '1', taxaDebito: '0.99', diasCredito: '30',
      naoConsiderarPrazoMedio: '', casasTaxa: '1', taxasCredito: '1:1.49:30;2:1.8;5:2',
    },
    {
      codigo: '2', descricao: 'PIX Banrisul', situacao: '1', empresas: '', administradora: '', gerarFinanceiroAdministradora: '', obrigarIdTransacao: '', formaPix: '1',
      contasReceber: '2', transacao: '2', naoConsiderarDiasUteis: '', banco: '4', planoContasTaxas: '', diasDebito: '0', taxaDebito: '', diasCredito: '',
      naoConsiderarPrazoMedio: '', casasTaxa: '0', taxasCredito: '',
    },
  ]);
  assert.throws(() => bandeirasCartaoDoElevor([{ ...vero, Ativo: '0' }], [], [], []), /situacao 0, sem de-para/);
  assert.throws(() => bandeirasCartaoDoElevor([{ ...vero, TipoIntegrador: '1' }], [], [], []), /integrador/);
  assert.throws(() => bandeirasCartaoDoElevor([vero], [], [], [{ CodBandeirasCartao: '1', CodEmpresas: '1', PercentualTaxaAdministradora: 1 }, { CodBandeirasCartao: '1', CodEmpresas: '2', PercentualTaxaAdministradora: 1 }]), /mais de uma empresa/);
  assert.throws(() => bandeirasCartaoDoElevor([vero], [], [{ CodBandeirasCartao: '1', CodEmpresas: '1', Parcela: '1', PercentualTaxaAdministradora: 1 }, { CodBandeirasCartao: '1', CodEmpresas: '1', Parcela: '1', PercentualTaxaAdministradora: 2 }], []), /repetida/);
  assert.throws(() => bandeirasCartaoDoElevor([vero], [], [{ CodBandeirasCartao: '1', CodEmpresas: '1', Parcela: '1', PercentualTaxaAdministradora: 120 }], []), /taxa 120/);
  assert.equal(textoDasTaxas([{ parcela: '2', taxa: '1.8', dias: '' }, { parcela: '1', taxa: '1.49', dias: '30' }]), '1:1.49:30;2:1.8');
});

test('Bandeiras screen: filter by name and situation; decimal comma on screen, dot in the item; checks', () => {
  const item = {
    codigo: '1', descricao: 'VERO', situacao: '1', empresas: '1', administradora: '', gerarFinanceiroAdministradora: '', obrigarIdTransacao: '1', formaPix: '',
    contasReceber: '1', transacao: '1', naoConsiderarDiasUteis: '', banco: '4', planoContasTaxas: '272', diasDebito: '1', taxaDebito: '0.99', diasCredito: '30',
    naoConsiderarPrazoMedio: '', casasTaxa: '1', taxasCredito: '1:1.49:30;2:1.8;5:2',
  };
  const pix = { ...item, codigo: '2', descricao: 'PIX Banrisul', situacao: '2' };
  assert.deepEqual(filtrarBandeirasReal([item, pix], '', '1').map((b) => b.codigo), ['1']);
  assert.deepEqual(filtrarBandeirasReal([item, pix], 'banri', '').map((b) => b.codigo), ['2']);
  assert.deepEqual(filtrarBandeirasReal([pix, item], '', '').map((b) => b.codigo), ['2', '1']);
  const v = valoresBandeira(item);
  assert.equal(v['% Taxa Adm.'], '0,99');
  assert.equal(v['% Taxa Adm. por Parcela'], '1:1,49:30;2:1,8;5:2');
  assert.equal(v['Tipo de Transação Permitida'], 'Todos');
  assert.equal(v['Obrigar ID de Transação do Cartão'], 'Sim');
  assert.deepEqual(itemDaBandeira(v), item);
  const novo = itemDaBandeira({ ...valoresBandeira(null), 'Nome do Cartão': 'ELO' });
  assert.deepEqual([novo.situacao, novo.contasReceber, novo.transacao, novo.casasTaxa, novo.codigo], ['1', '1', '1', '1', '']);
  assert.equal(conferirBandeiraReal(item), '');
  assert.equal(conferirBandeiraReal(novo), '');
  assert.match(conferirBandeiraReal({ ...item, descricao: '' }), /Nome do Cartão/);
  assert.match(conferirBandeiraReal({ ...item, diasCredito: '400' }), /0 a 365/);
  assert.match(conferirBandeiraReal({ ...item, taxaDebito: '101' }), /0 a 100/);
  assert.match(conferirBandeiraReal({ ...item, banco: 'X' }), /Banco Vinculado/);
  assert.match(conferirBandeiraReal({ ...item, taxasCredito: '2:1.8;1:1.49' }), /ordem de parcela/);
  assert.deepEqual(lerTaxasCredito('1:1.49:30;2:1.8'), [{ parcela: 1, taxa: 1.49, dias: 30 }, { parcela: 2, taxa: 1.8, dias: null }]);
  assert.equal(lerTaxasCredito('1-1.49'), null);
  assert.deepEqual(lerTaxasCredito(''), []);
});
