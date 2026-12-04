import assert from 'node:assert/strict';
import test from 'node:test';
import {
  camposDoForm, documentoDoFirestore, documentoParaForm, formVazio, moedaBr, ordenarDocumentos, situacaoDocumento, tituloDocumento,
  validarDocumento, valorParaCentavos, type DocumentoVeiculo,
} from '../src/features/veiculos-documentos/documentosDominio';

// Documentos do veículo (2026-12-04; The Manuscript, veiculos-documentos.md).
const agora = new Date(2026, 11, 4, 10, 0);
const hoje = '2026-12-04';
const doc = (id: string, extra: Partial<DocumentoVeiculo>): DocumentoVeiculo => ({
  id, veiculoId: 'v-1', tipo: 'tacografo', vencimento: '', dataAConfirmar: false, ano: null, valorCentavos: null, dataPagamento: '',
  esfera: null, implemento: '', aguardandoAprovacao: false, observacao: '', criadoPor: null, atualizadoPor: null, ...extra,
});

test('veiculos-documentos: a new tacógrafo starts with "A confirmar data"; a new IPVA with the current year', () => {
  assert.equal(formVazio('tacografo', agora).dataAConfirmar, true);
  assert.equal(formVazio('ipva', agora).dataAConfirmar, false);
  assert.equal(formVazio('ipva', agora).ano, '2026');
  assert.equal(formVazio('aet', agora).ano, '');
});

test('veiculos-documentos: money is read in the Brazilian way and stored in centavos', () => {
  assert.equal(valorParaCentavos(''), null);
  assert.equal(valorParaCentavos('1.234,56'), 123456);
  assert.equal(valorParaCentavos('R$ 1.234,5'), 123450);
  assert.equal(valorParaCentavos('1234.56'), 123456);
  assert.equal(valorParaCentavos('1.234'), 123400);
  assert.equal(valorParaCentavos('980'), 98000);
  assert.ok(Number.isNaN(valorParaCentavos('abc')));
  assert.ok(Number.isNaN(valorParaCentavos('1,234,5')));
  assert.equal(moedaBr(123456).replace(/\s/g, ' '), 'R$ 1.234,56');
});

test('veiculos-documentos: validation per type', () => {
  assert.equal(validarDocumento({ ...formVazio('tacografo'), vencimento: '' }), 'Informe a data de vencimento do tacógrafo.');
  assert.equal(validarDocumento({ ...formVazio('tacografo'), vencimento: '2027-01-14' }), null);
  assert.equal(validarDocumento({ ...formVazio('ipva', agora), ano: '' }), 'Informe o ano do IPVA (ex.: 2026).');
  assert.equal(validarDocumento({ ...formVazio('ipva', agora), valor: 'x' }), 'Valor inválido. Use, por exemplo, 1.234,56.');
  assert.equal(validarDocumento(formVazio('ipva', agora)), null);
  assert.equal(validarDocumento(formVazio('aet')), 'Escolha se a AET é federal ou estadual.');
  assert.equal(validarDocumento({ ...formVazio('aet'), esfera: 'federal' }), 'Informe o vencimento da AET ou marque "Aguardando aprovação".');
  assert.equal(validarDocumento({ ...formVazio('aet'), esfera: 'estadual', aguardandoAprovacao: true }), null);
});

test('veiculos-documentos: only the fields of the type are written; the others are empty', () => {
  const ipva = camposDoForm({ ...formVazio('ipva', agora), valor: '2.500,00', dataPagamento: '2026-02-10', esfera: 'federal', implemento: 'x', aguardandoAprovacao: true });
  assert.deepEqual(ipva, {
    tipo: 'ipva', vencimento: '', dataAConfirmar: false, ano: 2026, valorCentavos: 250000, dataPagamento: '2026-02-10',
    esfera: null, implemento: '', aguardandoAprovacao: false, observacao: '',
  });
  const aet = camposDoForm({ ...formVazio('aet'), ano: '2026', valor: '10', dataPagamento: '2026-01-01', esfera: 'federal', implemento: '  Prancha   IVF8072 ', vencimento: '2026-03-13' });
  assert.equal(aet.ano, null);
  assert.equal(aet.valorCentavos, null);
  assert.equal(aet.dataPagamento, '');
  assert.equal(aet.implemento, 'Prancha IVF8072');
  assert.equal(aet.esfera, 'federal');
});

test('veiculos-documentos: a stored document goes back to the same form', () => {
  const lido = documentoDoFirestore('d-1', { veiculoId: 'v-1', tipo: 'ipva', vencimento: '', dataAConfirmar: false, ano: 2026, valorCentavos: 98050, dataPagamento: '' });
  assert.ok(lido);
  assert.equal(documentoParaForm(lido).valor, '980,50');
  assert.equal(documentoDoFirestore('d-2', { tipo: 'seguro' }), null);
});

test('veiculos-documentos: situation today', () => {
  assert.equal(situacaoDocumento(doc('a', { vencimento: '2026-12-03' }), hoje).chave, 'vencido');
  assert.equal(situacaoDocumento(doc('a', { vencimento: hoje }), hoje).rotulo, 'Vence hoje');
  assert.equal(situacaoDocumento(doc('a', { vencimento: '2026-12-05' }), hoje).rotulo, 'Vence em 1 dia');
  assert.equal(situacaoDocumento(doc('a', { vencimento: '2027-01-03' }), hoje).rotulo, 'Vence em 30 dias');
  assert.equal(situacaoDocumento(doc('a', { vencimento: '2027-01-04' }), hoje).chave, 'em-dia');
  assert.equal(situacaoDocumento(doc('a', {}), hoje).chave, 'sem-data');
  assert.equal(situacaoDocumento(doc('a', { tipo: 'ipva', vencimento: '2026-01-01', dataPagamento: '2026-01-02' }), hoje).chave, 'pago');
  assert.equal(situacaoDocumento(doc('a', { tipo: 'aet', vencimento: '2025-01-01', aguardandoAprovacao: true }), hoje).chave, 'aguardando');
});

test('veiculos-documentos: titles and order (type, then newest first)', () => {
  assert.equal(tituloDocumento({ tipo: 'ipva', ano: 2026, esfera: null, implemento: '' }), 'IPVA 2026');
  assert.equal(tituloDocumento({ tipo: 'aet', ano: null, esfera: 'estadual', implemento: 'Carreta Ext IRI2453' }), 'AET Estadual · Carreta Ext IRI2453');
  const ordem = ordenarDocumentos([
    doc('t-velho', { vencimento: '2024-10-06' }),
    doc('aet', { tipo: 'aet', vencimento: '2026-03-13' }),
    doc('ipva-25', { tipo: 'ipva', ano: 2025 }),
    doc('t-novo', { vencimento: '2027-01-14' }),
    doc('ipva-26', { tipo: 'ipva', ano: 2026 }),
  ]).map((d) => d.id);
  assert.deepEqual(ordem, ['ipva-26', 'ipva-25', 't-novo', 't-velho', 'aet']);
});
