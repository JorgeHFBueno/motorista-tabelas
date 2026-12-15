import assert from 'node:assert/strict';
import test from 'node:test';
import { authorizationProfileFromData } from '../src/services/authorizationProfileCore';
import { areasDoFuncionario, areasValidas } from '../src/services/areasWeb';
import { editaArea, temAlgumaCredencial, temCredencial, veArea } from '../src/services/credenciais';

// Áreas da WEB (decisão de 2026-11-16; The Manuscript, funcionarios.md).
const perfil = (data: Record<string, unknown>) => authorizationProfileFromData('uid', { nome: 'Pessoa', ativo: true, ...data });

test('areas: a document with the map uses only it; ver lets in, editar also edits', () => {
  const p = perfil({ perfis: { engenharia: true }, areas: { logistica: 'ver', mecanica: 'editar' } });
  assert.equal(veArea(p, 'logistica'), true);
  assert.equal(editaArea(p, 'logistica'), false);
  assert.equal(veArea(p, 'mecanica'), true);
  assert.equal(editaArea(p, 'mecanica'), true);
  assert.equal(veArea(p, 'engenharia'), false, 'with the map, the old engenharia credential no longer counts');
});

test('areas: without the map there is no WEB area, old credentials included (cleanup of 2026-11-16)', () => {
  assert.deepEqual(perfil({ perfis: { mecanico: true, escritorio: true, engenharia: true, autor: true, logistica: true } }).areas, {});
});

test('areas: adm2 sees and edits every area; an inactive person none', () => {
  const adm2 = perfil({ perfis: { adm2: true }, areas: {} });
  assert.equal(editaArea(adm2, 'cadastros'), true);
  assert.equal(veArea(adm2, 'manuscript'), true);
  assert.equal(temCredencial(adm2, 'retr0'), false, 'DEV stays retr0 only');
  const inativo = authorizationProfileFromData('uid', { ativo: false, areas: { logistica: 'editar' } });
  assert.equal(veArea(inativo, 'logistica'), false);
});

test('areas: invalid keys and levels are dropped; Friday has one level', () => {
  assert.deepEqual(areasValidas({ logistica: 'ver', friday: 'ver', x: 'editar', mecanica: 'admin' }), { logistica: 'ver', friday: 'editar' });
  assert.deepEqual(areasDoFuncionario({ areas: null }), {});
});

test('areas: a person with only WEB areas (no app credential) enters the WEB', () => {
  assert.equal(temAlgumaCredencial(perfil({ perfis: {}, areas: { portal: 'ver' } })), true);
  assert.equal(temAlgumaCredencial(perfil({ perfis: {}, areas: {} })), false);
});

test('areas: Tools (Ferramentas ao lado do sino) has one level; adm2 always has it (2026-11-19)', () => {
  assert.deepEqual(areasValidas({ tools: 'ver' }), { tools: 'editar' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { tools: 'editar' } }), 'tools'), true);
  assert.equal(veArea(perfil({ perfis: {}, areas: { friday: 'editar' } }), 'tools'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'tools'), true);
});

test('areas: Comercial has ver and editar; adm2 always has it (2026-11-23)', () => {
  assert.deepEqual(areasValidas({ comercial: 'ver' }), { comercial: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { comercial: 'ver' } }), 'comercial'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { comercial: 'ver' } }), 'comercial'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'comercial'), true);
});

test('areas: ERP (/erp) has ver and editar; adm2 always has it (2026-11-24)', () => {
  assert.deepEqual(areasValidas({ erp: 'ver' }), { erp: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { erp: 'ver' } }), 'erp'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { erp: 'ver' } }), 'erp'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { comercial: 'editar' } }), 'erp'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'erp'), true);
});

test('areas: Gestão (/gestao/projetos) has ver and editar; adm2 always has it (2026-12-02)', () => {
  assert.deepEqual(areasValidas({ gestao: 'ver' }), { gestao: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { gestao: 'ver' } }), 'gestao'), true);
  assert.equal(veArea(perfil({ perfis: {}, areas: { erp: 'editar' } }), 'gestao'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'gestao'), true);
});

test('areas: Almoxarifado (/almoxarifado/manutencoes) has ver and editar; adm2 always has it (2026-12-02)', () => {
  assert.deepEqual(areasValidas({ almoxarifado: 'ver' }), { almoxarifado: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { almoxarifado: 'ver' } }), 'almoxarifado'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { almoxarifado: 'ver' } }), 'almoxarifado'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { mecanica: 'editar' } }), 'almoxarifado'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'almoxarifado'), true);
});

test('areas: Escritório (/escritorio/controle) has ver and editar; adm2 always has it (2026-12-14)', () => {
  assert.deepEqual(areasValidas({ escritorio: 'ver' }), { escritorio: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { escritorio: 'ver' } }), 'escritorio'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { escritorio: 'ver' } }), 'escritorio'), false);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { escritorio: 'editar' } }), 'escritorio'), true);
  assert.equal(veArea(perfil({ perfis: { escritorio: true }, areas: {} }), 'escritorio'), false, 'the old escritorio credential does not open the area');
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'escritorio'), true);
});

test('areas: Faturamento (/gestao/faturamento) has ver and editar, apart from Gestão; adm2 always has it (2026-12-03)', () => {
  assert.deepEqual(areasValidas({ faturamento: 'ver' }), { faturamento: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { faturamento: 'ver' } }), 'faturamento'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { faturamento: 'ver' } }), 'faturamento'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { gestao: 'editar' } }), 'faturamento'), false, 'a área gestao não abre o faturamento');
  assert.equal(editaArea(perfil({ perfis: { adm2: true }, areas: {} }), 'faturamento'), true);
});

test('areas: Compras (/almoxarifado/compras since 2026-12-15) has ver and editar, apart from Almoxarifado, Gestão and Faturamento; adm2 always has it (2026-12-03)', () => {
  assert.equal(veArea(perfil({ perfis: {}, areas: { almoxarifado: 'editar' } }), 'compras'), false);
  assert.deepEqual(areasValidas({ compras: 'ver' }), { compras: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { compras: 'ver' } }), 'compras'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { compras: 'ver' } }), 'compras'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { faturamento: 'editar', gestao: 'editar' } }), 'compras'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'compras'), true);
});

test('areas: Resultado por obra (/gestao/resultado-obras) has ver and editar, apart from the other Gestão areas; adm2 always has it (2026-12-03)', () => {
  assert.deepEqual(areasValidas({ resultado: 'ver' }), { resultado: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { resultado: 'ver' } }), 'resultado'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { resultado: 'ver' } }), 'resultado'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { faturamento: 'editar', compras: 'editar', gestao: 'editar' } }), 'resultado'), false);
  assert.equal(editaArea(perfil({ perfis: { adm2: true }, areas: {} }), 'resultado'), true);
});

test('areas: Dashboard financeiro (/gestao/dashboard-financeiro) has ver and editar, apart from the other Gestão areas; adm2 always has it (2026-12-03)', () => {
  assert.deepEqual(areasValidas({ dashboard: 'ver' }), { dashboard: 'ver' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { dashboard: 'ver' } }), 'dashboard'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { dashboard: 'ver' } }), 'dashboard'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { resultado: 'editar', faturamento: 'editar' } }), 'dashboard'), false);
  assert.equal(editaArea(perfil({ perfis: { adm2: true }, areas: {} }), 'dashboard'), true);
});

test('areas: Central dos robôs (/automacoes) has ver and editar; adm2 always has it (2026-12-11)', () => {
  assert.deepEqual(areasValidas({ automacoes: 'editar' }), { automacoes: 'editar' });
  assert.equal(veArea(perfil({ perfis: {}, areas: { automacoes: 'ver' } }), 'automacoes'), true);
  assert.equal(editaArea(perfil({ perfis: {}, areas: { automacoes: 'ver' } }), 'automacoes'), false);
  assert.equal(veArea(perfil({ perfis: {}, areas: { logistica: 'editar' } }), 'automacoes'), false);
  assert.equal(veArea(perfil({ perfis: { adm2: true }, areas: {} }), 'automacoes'), true);
});
