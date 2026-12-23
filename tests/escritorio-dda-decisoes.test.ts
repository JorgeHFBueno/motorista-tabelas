import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aceitaRegra, camposDaDecisao, camposDoBoleto, contarDecisoes, decisaoDoDocumento, filtrarPorDecisao, formDaDecisao, formDaRegra, pendenciaDo, regraDoDocumento, regraVazia,
  type Decisoes,
} from '../src/features/escritorio/ddaDecisoes';
import type { LinhaDda, SituacaoBoleto } from '../src/features/escritorio/ddaDominio';

// Escritório › DDA, decisões (2026-12-23; The Manuscript, escritorio-dda.md). Dados sintéticos.
const l = (id: string, situacao: SituacaoBoleto | null, documento = '12345678000199'): LinhaDda => ({
  id, empresa: 'Empresa A', fornecedor: { nome: 'Fornecedor A', documento }, sacador: null, valor: 100, vencimento: '2026-12-28', numero: 'NF 1',
  ...(situacao ? { erp: { situacao, titulo: null } } : {}),
});
const ana = { uid: 'u1', nome: 'Ana' };
const decisoes = (): Decisoes => ({
  porBoleto: new Map([
    ['b1', decisaoDoDocumento({ decisao: 'lancar', responsavel: ana, observacao: 'nota 1', atualizadoPor: ana })],
    ['b2', decisaoDoDocumento({ decisao: '', responsavel: ana, observacao: '', atualizadoPor: ana })],
    ['b4', decisaoDoDocumento({ decisao: 'fornecedor', responsavel: null, observacao: '', atualizadoPor: ana })],
  ]),
  regras: new Map([['99888777000166', regraDoDocumento('99888777000166', { nome: 'Oferta', indevida: true, observacao: 'não contratado' })]]),
});

test('dda decisions: the boleto decision wins; without it, the supplier rule says "indevida"', () => {
  const d = decisoes();
  assert.deepEqual([pendenciaDo(l('b1', 'sem_titulo'), d).decisao, pendenciaDo(l('b1', 'sem_titulo'), d).porRegra], ['lancar', false]);
  const regra = pendenciaDo(l('b3', 'sem_titulo', '99888777000166'), d);
  assert.deepEqual([regra.decisao, regra.porRegra, regra.regra?.observacao], ['indevida', true, 'não contratado']);
  assert.equal(pendenciaDo(l('b4', 'sem_titulo', '99888777000166'), d).decisao, 'fornecedor');
  assert.equal(pendenciaDo(l('b9', 'sem_titulo'), d).decisao, '');
});

test('dda decisions: counts skip what is right in the ERP or not checked; filters by none, mine and kind', () => {
  const d = decisoes();
  const xs = [l('b1', 'sem_titulo'), l('b2', 'valor_diferente'), l('b3', 'sem_titulo', '99888777000166'), l('b4', 'sem_titulo'), l('b5', 'certo'), l('b6', null)];
  assert.deepEqual(contarDecisoes(xs, d, 'u1'), { todas: 4, sem: 1, minhas: 2, lancar: 1, aguardar_carga: 0, fornecedor: 1, indevida: 1 });
  assert.deepEqual(filtrarPorDecisao(xs.slice(0, 4), d, 'minhas', 'u1').map((x) => x.id), ['b1', 'b2']);
  assert.deepEqual(filtrarPorDecisao(xs.slice(0, 4), d, 'sem', 'u1').map((x) => x.id), ['b2']);
});

test('dda decisions: forms and fields; unknown decision reads as none; an individual gets no rule', () => {
  const p = pendenciaDo(l('b1', 'sem_titulo'), decisoes());
  assert.deepEqual(formDaDecisao(p), { decisao: 'lancar', responsavel: ana, observacao: 'nota 1' });
  assert.deepEqual(formDaRegra(p), { indevida: false, observacao: '' });
  assert.equal(camposDaDecisao({ decisao: '', responsavel: null, observacao: ` ${'x'.repeat(600)}` }).observacao.length, 500);
  assert.deepEqual(Object.keys(camposDoBoleto(l('b1', null))), ['boleto', 'empresa', 'fornecedor', 'documento', 'valor', 'vencimento', 'numero']);
  assert.equal(decisaoDoDocumento({ decisao: 'pagar', responsavel: 'x' }).decisao, '');
  assert.equal(regraVazia({ indevida: false, observacao: '  ' }), true);
  assert.deepEqual([aceitaRegra(l('b1', null)), aceitaRegra(l('b1', null, 'CPF oculto'))], [true, false]);
});
