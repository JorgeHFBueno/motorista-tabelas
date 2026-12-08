import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contasBancariasDoElevor, familiaCobranca } from '../tools/erp-elevor/limpezaContasBancarias';
import {
  conferirContaReal, empresasDasContas, filtrarContasReal, itemDaConta, opcoesComAtual, opcoesContas, opcoesPlanoContas, ROTULOS_CONTA as R,
  SALDO_NO_CADASTRO, valoresConta,
} from '../src/features/erp/financeiro/contasBancariasReal';

// Bancos/Caixa com dados reais (2026-12-08; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md): a limpeza de 360-bancos e as
// regras puras das telas /erp/contas-bancarias.

/** Uma linha de 360-bancos com os padrões do Elevor (campos genéricos de cobrança, layouts 240, as famílias por banco vazias). */
const linha = (extra: Record<string, unknown>) => ({
  TipoBanco: 'B', CodEmpresas: '0', NumeroBanco: null, Agencia: '', Conta: '', DigitoConta: '', CodPlanoContas: null, EmiteBoleto: false,
  IntegrarPDV: false, TipoComunicacao: '1', CobrancaUsaCamposGenericos: true, EmissorBoletos: '0', EmissaoProtesto: false, TaxaBanco: '0',
  ExtensaoArquivo: null, TipoDadosConciliacaoBancaria: null, CodClientesAvalista: '0', SicrediLayout: '240', SicrediVersaoAPI: '2', Saldo: '0',
  CobrancaLayout: '240', CobrancaMulta: '0', ...extra,
});

test('limpeza Bancos/Caixa: account fields, empresas from the link table, the generic cobrança family, sorted by code', () => {
  const itens = contasBancariasDoElevor([
    linha({
      Cod: '3', Descricao: ' BANRISUL  LEDUR ', CodEmpresas: '2', NumeroBanco: '41', Agencia: '0492', Conta: '123456789', DigitoConta: '6', CodPlanoContas: '252',
      EmiteBoleto: true, CobrancaVersaoLayout: '040', CobrancaVersaoLayoutLote: '020', CobrancaSequenciaArquivo: '1', CaixaCodigoJurosMora: '3',
      SicrediCodigoCedente: '999', BanrisulVersaoLayoutLote: '020', DataLimiteLancamentosInicio: '2026-01-01T00:00:00.000',
    }),
    linha({ Cod: '1', Descricao: 'CAIXA', TipoBanco: 'C', CodPlanoContas: '5', IntegrarPDV: true, EmissorBoletos: '2' }),
  ], [{ Cod: '1', CodBancos: '3', CodEmpresas: '2' }, { Cod: '2', CodBancos: '3', CodEmpresas: '1' }, { Cod: '3', CodBancos: '3', CodEmpresas: '2' }]);
  assert.deepEqual(itens.map((i) => i.codigo), ['1', '3']);
  const [caixa, banrisul] = itens;
  assert.equal(caixa.tipo, 'C');
  assert.equal(caixa.integrarPdv, '1');
  assert.equal(caixa.emissorBoleto, '2');
  assert.equal(caixa.empresa, '');
  assert.equal(caixa.empresas, '');
  assert.equal(caixa.ativo, '1');
  assert.equal(caixa.dadosConciliacao, '0');
  assert.equal(caixa.extensaoArquivo, '0');
  assert.equal(caixa.multa, '');
  assert.equal(caixa.taxaBoleto, '');
  assert.equal(caixa.codigoJurosMora, '');
  assert.deepEqual(
    { ...banrisul },
    {
      ...banrisul, descricao: 'BANRISUL LEDUR', empresa: '2', empresas: '1/2', banco: '41', agencia: '0492', conta: '123456789', contaDigito: '6',
      planoContas: '252', emiteBoleto: '1', versaoLayout: '040', versaoLayoutLote: '020', sequenciaArquivo: '1', codigoCedente: '', lancamentosDe: '2026-01-01',
    },
  );
  // Todo valor é texto; nada do saldo nem das famílias não escolhidas.
  for (const i of itens) for (const v of Object.values(i)) assert.equal(typeof v, 'string');
  assert.ok(!('saldo' in banrisul));
});

test('limpeza Bancos/Caixa: without the generic flag, the Sicredi family is used', () => {
  const [sicredi] = contasBancariasDoElevor([linha({
    Cod: '5', Descricao: 'SICREDI', NumeroBanco: '748', CobrancaUsaCamposGenericos: false, TipoComunicacao: '2', EmissaoProtesto: true,
    SicrediAceite: 'N', SicrediCodigoCedente: '12345', SicrediPosto: '31', SicrediCodigoJurosMora: '2', SicrediValorJurosMoraDia: 0.03, SicrediMulta: '2',
    SicrediCodigoProtesto: '6', SicrediNumeroDiasProtesto: '5', CobrancaCodigoCedente: 'ERRADO', Aceite: 'N', SequenciaNossoNumero: '260',
  })], []);
  assert.deepEqual(
    { ...sicredi },
    {
      ...sicredi, comunicacao: '2', emissaoProtesto: '1', aceite: 'N', codigoCedente: '12345', posto: '31', codigoJurosMora: '2', jurosMoraDia: '0.03',
      multa: '2', codigoProtesto: '6', diasProtesto: '5', nossoNumero: '260', versaoLayout: '', carteira: '', convenio: '',
    },
  );
  assert.equal(familiaCobranca({ Cod: '1', CobrancaUsaCamposGenericos: true, NumeroBanco: '748' }), 'Cobranca');
  assert.throws(() => familiaCobranca({ Cod: '9', CobrancaUsaCamposGenericos: false, NumeroBanco: '41' }), /sem família para o banco 41/);
});

test('limpeza Bancos/Caixa: the credential columns are never read nor copied', () => {
  const credenciais = [
    'UsuarioExicon', 'SenhaExicon', 'IntermediadorPagamentoToken', 'IntermediadorPagamentoSenha', 'IntermediadorPagamentoTokenAPI', 'TokenBasic',
    'ChaveTransacao', 'AtualizacaoChaveTransacao', 'ChavePIX', 'ClientIDPIX', 'ClientSecretPIX', 'TokenAPIPIX', 'LoginAPI', 'SenhaAPI',
    'DeveloperApplicationKey', 'DeveloperApplicationKeyPix', 'Jti', 'IntermediadorPagamentoClientID', 'IntermediadorPagamentoClientSecret',
    'IntermediadorPagamentoChavePix', 'IntermediadorPagamentoCertificadoDigitalBytes', 'IntermediadorPagamentoSenhaCertificadoDigital',
    'IntermediadorPagamentoUsuario',
  ];
  // Valores falsos (marcadores), nunca os reais.
  const lidas: string[] = [];
  const bruta = linha({ Cod: '6', Descricao: 'SICREDI API', NumeroBanco: '748', CobrancaUsaCamposGenericos: false, ...Object.fromEntries(credenciais.map((c) => [c, `cifra:v1:FALSO-${c}`])) });
  const espiada = new Proxy(bruta, { get: (alvo, campo) => { if (typeof campo === 'string') lidas.push(campo); return Reflect.get(alvo, campo); } });
  const saida = JSON.stringify(contasBancariasDoElevor([espiada], []));
  assert.ok(!saida.includes('cifra:v1:'));
  assert.ok(!saida.includes('FALSO'));
  assert.deepEqual(lidas.filter((c) => credenciais.includes(c)), []);
  assert.equal(new Set(Object.keys(JSON.parse(saida)[0])).has('chaveTransacao'), false);
});

test('limpeza Bancos/Caixa: stops on unknown codes, links to missing accounts and repeated names', () => {
  assert.throws(() => contasBancariasDoElevor([linha({ Cod: '1', Descricao: 'X', TipoBanco: 'Z' })], []), /TipoBanco Z/);
  assert.throws(() => contasBancariasDoElevor([linha({ Cod: '1', Descricao: 'X', TipoComunicacao: '3' })], []), /TipoComunicacao 3/);
  assert.throws(() => contasBancariasDoElevor([linha({ Cod: '1', Descricao: 'X', EmissorBoletos: '7' })], []), /EmissorBoletos 7/);
  assert.throws(() => contasBancariasDoElevor([linha({ Cod: '1', Descricao: 'X' })], [{ CodBancos: '9', CodEmpresas: '1' }]), /CodBancos 9 não existe/);
  assert.throws(() => contasBancariasDoElevor([linha({ Cod: '1', Descricao: 'X', CodBancosLiquidacaoRetornos: '4' })], []), /liquidação 4/);
  assert.throws(() => contasBancariasDoElevor([linha({ Cod: '1', Descricao: 'Caixa - 1' }), linha({ Cod: '2', Descricao: 'CAIXA 1' })], []), /descrição repetida/);
});

const ITENS = contasBancariasDoElevor([
  linha({ Cod: '1', Descricao: 'CAIXA', TipoBanco: 'C', CodPlanoContas: '5' }),
  linha({ Cod: '2', Descricao: 'CHEQUES', TipoBanco: 'H' }),
  linha({ Cod: '3', Descricao: 'BANRISUL LEDUR', CodEmpresas: '2', NumeroBanco: '41', Agencia: '0492', Conta: '123456789', DigitoConta: '6', CodPlanoContas: '252' }),
  linha({ Cod: '4', Descricao: 'BANRISUL APLICAÇÃO', TipoBanco: 'A', CodEmpresas: '1', NumeroBanco: '41', Conta: '555' }),
  linha({
    Cod: '5', Descricao: 'SICREDI', NumeroBanco: '748', CobrancaUsaCamposGenericos: false, TipoComunicacao: '2', SicrediAceite: 'N', SicrediPosto: '31',
    SicrediValorJurosMoraDia: 0.03, SicrediMulta: '2', CodPlanoContas: '371',
  }),
  linha({ Cod: '6', Descricao: 'ARQUIVO', TipoBanco: 'O' }),
], [{ CodBancos: '5', CodEmpresas: '3' }, { CodBancos: '5', CodEmpresas: '1' }]);

test('Bancos/Caixa screen: filter by text or account, empresa (default or linked) and type group', () => {
  const f = (texto: string, empresa = '', tipo = '') => filtrarContasReal(ITENS, { texto, empresa, tipo }).map((c) => c.codigo);
  assert.deepEqual(f(''), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(f('banrisul'), ['3', '4']);
  assert.deepEqual(f('aplicacao'), ['4']);
  assert.deepEqual(f('12345'), ['3']);
  assert.deepEqual(f('', '1'), ['4', '5']);
  assert.deepEqual(f('', '3'), ['5']);
  assert.deepEqual(f('', '', 'Banco'), ['3', '4', '5']);
  assert.deepEqual(f('', '', 'Outros'), ['2', '6']);
  assert.deepEqual(f('', '', 'Caixa'), ['1']);
  assert.deepEqual(empresasDasContas(ITENS), ['1', '2', '3']);
});

test('Bancos/Caixa screen: form round trip keeps every field, Saldo is only text', () => {
  const plano = [
    { codigo: '5', conta: '1.1.1.01.01', descricao: 'CAIXA', analitica: '1' }, { codigo: '252', conta: '1.1.1.02.01', descricao: 'BANCOS', analitica: '1' },
    { codigo: '1', conta: '1', descricao: 'ATIVO', analitica: '' },
  ];
  const opcoes = { plano: opcoesPlanoContas(plano), contas: opcoesContas(ITENS, '3') };
  assert.deepEqual(opcoes.plano, ['5 - 1.1.1.01.01 CAIXA', '252 - 1.1.1.02.01 BANCOS']);
  assert.ok(!opcoes.contas.includes('3 - BANRISUL LEDUR'));
  for (const item of ITENS) {
    const valores = valoresConta(item, opcoes);
    assert.equal(valores[R.saldo], SALDO_NO_CADASTRO);
    assert.deepEqual(itemDaConta(valores), item, item.codigo);
    assert.equal(conferirContaReal(itemDaConta(valores)), '', item.codigo);
  }
  const sicredi = valoresConta(ITENS[4], opcoes);
  assert.equal(sicredi[R.jurosMoraDia], '0,03');
  assert.equal(sicredi[R.comunicacao], 'API');
  assert.equal(sicredi[R.planoContas], '371');
  assert.equal(valoresConta(ITENS[0], opcoes)[R.tipo], 'Caixa');
  assert.deepEqual(opcoesComAtual(opcoes.plano, '371'), ['371', ...opcoes.plano]);
  assert.deepEqual(opcoesComAtual(opcoes.plano, '5 - 1.1.1.01.01 CAIXA'), opcoes.plano);
});

test('Bancos/Caixa screen: new account defaults and the Gravar checks', () => {
  const nova = itemDaConta({ ...valoresConta(null, { plano: [], contas: [] }), [R.descricao]: 'NOVA CONTA' });
  assert.equal(nova.codigo, '');
  assert.equal(nova.tipo, 'B');
  assert.equal(nova.comunicacao, '1');
  assert.equal(nova.dadosConciliacao, '0');
  assert.equal(nova.ativo, '1');
  assert.equal(nova.versaoLayout, '040');
  assert.equal(conferirContaReal(nova), '');
  const com = (extra: Record<string, string>) => conferirContaReal({ ...nova, ...extra });
  assert.match(com({ descricao: '' }), /Descrição/);
  assert.match(com({ descricao: 'X'.repeat(61) }), /até 60/);
  assert.match(com({ tipo: '' }), /Tipo/);
  assert.match(com({ agencia: '0492-5' }), /Agência/);
  assert.match(com({ contaDigito: '12' }), /Dígito da conta/);
  assert.match(com({ multa: '120' }), /Multa/);
  assert.match(com({ aceite: 'X' }), /Aceite/);
  assert.match(com({ cnpjCedente: '123' }), /CNPJ/);
  assert.match(com({ lancamentosDe: '2026-02-01', lancamentosAte: '2026-01-01' }), /início vem antes/);
  assert.match(com({ empresa: '2', empresas: '1/3' }), /Empresa Padrão/);
  assert.equal(com({ empresa: '1', empresas: '1/3', jurosMoraDia: '0.03', contaDigito: 'X', lancamentosDe: '2026-01-01', lancamentosAte: '2026-01-31' }), '');
  assert.equal(itemDaConta({ ...valoresConta(null, { plano: [], contas: [] }), [R.empresas]: '3, 1 ;2', [R.cnpjCedente]: '12.345.678/0001-90' }).empresas, '3/1/2');
});
