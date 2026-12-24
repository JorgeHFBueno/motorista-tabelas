import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { acessoDaTela } from '../src/features/erp/acessoErp';
import { filtrarAuditoria, mudancasDoRegistro, type RegistroHistorico } from '../src/features/erp/configuracoes/auditoriaRegras';
import { authorizationProfileFromData } from '../src/services/authorizationProfileCore';
import { comArea, MODULOS_ERP } from '../src/services/areasWeb';

// Acesso por módulo do ERP (2026-12-23; The Manuscript, funcionarios.md e 24_ERP_IMPLANTACAO.md).
const com = (areas: Record<string, string>, perfis: Record<string, boolean> = {}) =>
  authorizationProfileFromData('uid', { nome: 'Pessoa', ativo: true, perfis, areas: { erp: 'ver', ...areas } });
const abre = (areas: Record<string, string>, para: string) => acessoDaTela(com(areas), para).abre;

test('the erp area alone opens only the screens without data', () => {
  assert.equal(abre({}, '/erp'), true);
  assert.equal(abre({}, '/erp/relatorios'), true);
  for (const t of ['/erp/pessoas', '/erp/titulos', '/erp/pedidos/1201', '/erp/estoques', '/erp/producoes', '/erp/contabilidade', '/erp/cad/marcas', '/erp/conf/auditoria']) {
    assert.equal(abre({ erp: 'editar' }, t), false, t);
  }
});

test('each module opens its screens; ver does not write nor enter the launch screens', () => {
  assert.deepEqual(acessoDaTela(com({ 'erp-financeiro': 'ver' }), '/erp/titulos'), { abre: true, grava: false });
  assert.deepEqual(acessoDaTela(com({ 'erp-financeiro': 'editar' }), '/erp/titulos/novo'), { abre: true, grava: true });
  for (const t of ['/erp/titulos/novo', '/erp/baixa?titulos=1', '/erp/exclusao-baixas']) assert.equal(abre({ 'erp-financeiro': 'ver' }, t), false, t);
  for (const t of ['/erp/notas/emissao?copiar=3', '/erp/notas/entrada', '/erp/pedidos/novo', '/erp/expedicoes/nova']) {
    assert.equal(abre({ 'erp-comercial': 'ver' }, t), false, t);
    assert.equal(abre({ 'erp-comercial': 'editar' }, t), true, t);
  }
  assert.equal(abre({ 'erp-estoques': 'editar' }, '/erp/estoques/acerto'), true);
  assert.equal(abre({ 'erp-contabil': 'ver' }, '/erp/contabilidade/relatorios/razao'), true);
});

test('a module only consults what it needs from the others', () => {
  assert.deepEqual(acessoDaTela(com({ 'erp-comercial': 'editar' }), '/erp/pessoas/7'), { abre: true, grava: false });
  assert.equal(abre({ 'erp-comercial': 'editar' }, '/erp/titulos'), false, 'Comercial does not see títulos');
  assert.equal(abre({ 'erp-producao': 'editar' }, '/erp/pedidos/1201'), true);
  assert.equal(abre({ 'erp-producao': 'editar' }, '/erp/pessoas'), false, 'Produção does not see CPF and address');
  assert.equal(abre({ 'erp-estoques': 'ver' }, '/erp/notas/4525'), true);
  assert.equal(acessoDaTela(com({ 'erp-estoques': 'editar' }), '/erp/notas/4525').grava, false);
  assert.equal(acessoDaTela(com({ 'erp-financeiro': 'editar' }), '/erp/contas-bancarias/5').grava, true);
  assert.equal(abre({ 'erp-cadastros': 'editar' }, '/erp/cad/projecoes'), false);
});

test('Auditoria is adm2 only, and adm2 opens and writes everything', () => {
  assert.equal(abre(Object.fromEntries(MODULOS_ERP.map((m) => [m, 'editar'])), '/erp/conf/auditoria'), false);
  assert.equal(abre(Object.fromEntries(MODULOS_ERP.map((m) => [m, 'editar'])), '/erp/notas/recebidas'), false);
  for (const t of ['/erp/conf/auditoria', '/erp/baixa', '/erp/titulos', '/erp/cad/marcas/novo']) assert.deepEqual(acessoDaTela(com({}, { adm2: true }), t), { abre: true, grava: true });
});

test('the ERP menu only shows Usuários to whoever sees Cadastros', () => {
  assert.equal(abre({ 'erp-comercial': 'editar' }, '/cadastros/editar/usuarios'), false);
  assert.equal(abre({ cadastros: 'ver' }, '/cadastros/editar/usuarios'), true);
  assert.equal(abre({}, '/perfil'), true);
});

test('every /erp route has a rule, except the ones without data', () => {
  const semRegra = [...readFileSync('src/App.tsx', 'utf8').matchAll(/path="(erp[^"]*)"/g)].map((m) => `/${m[1].replace(/:\w+/g, 'x')}`)
    .filter((r) => acessoDaTela(com({}), r).abre);
  assert.deepEqual(semRegra.sort(), ['/erp', '/erp/painel', '/erp/painel-base', '/erp/relatorios']);
});

test('the credentials screen: a module brings the entry, and taking the entry out takes the modules', () => {
  assert.deepEqual(comArea({}, 'erp-comercial', 'editar'), { 'erp-comercial': 'editar', erp: 'ver' });
  assert.deepEqual(comArea({ erp: 'editar' }, 'erp-comercial', 'ver'), { erp: 'editar', 'erp-comercial': 'ver' });
  assert.deepEqual(comArea({ erp: 'ver', 'erp-comercial': 'ver', compras: 'ver' }, 'erp', null), { compras: 'ver' });
  assert.deepEqual(comArea({ erp: 'ver', 'erp-comercial': 'ver' }, 'erp-comercial', null), { erp: 'ver' });
});

test('Auditoria: changes in one shape, encrypted data never shown, filters by person, action, object and text', () => {
  const r = (id: string, x: Partial<RegistroHistorico>): RegistroHistorico => ({ id, quando: '', uid: 'a', colecao: 'erp-pedidos', codigo: '1201', acao: 'alteracao', ...x });
  const lista = [
    r('1', { mudancas: { status: { antes: '1', depois: '2' } } }),
    r('2', { uid: 'b', colecao: 'erp-pessoas', codigo: '7', mudancas: { rg: { alterado: true, informado: true } } }),
    r('3', { acao: 'exclusao', mudancas: {}, antes: { cliente: '55', obs: '' }, motivo: 'duplicado' }),
  ];
  assert.deepEqual(mudancasDoRegistro(lista[0]), [{ campo: 'status', antes: '1', depois: '2' }]);
  assert.deepEqual(mudancasDoRegistro(lista[1]), [{ campo: 'rg', texto: 'alterado (cifrado)' }]);
  assert.deepEqual(mudancasDoRegistro(lista[2]), [{ campo: 'motivo', texto: 'duplicado' }, { campo: 'cliente', antes: '55' }]);
  assert.deepEqual(mudancasDoRegistro(r('4', { acao: 'visualizacao', campo: 'rg' })), [{ campo: 'rg', texto: 'aberto (o valor não fica registrado)' }]);
  const f = { usuario: '', de: '', ate: '', acao: '', texto: '', objeto: '' };
  const ids = (x: object) => filtrarAuditoria(lista, { ...f, ...x }).map((l) => l.id).join();
  assert.equal(ids({}), '1,2,3');
  assert.equal(ids({ usuario: 'b' }), '2');
  assert.equal(ids({ acao: 'exclusao' }), '3');
  assert.equal(ids({ objeto: 'erp-pedidos', texto: 'duplicado' }), '3');
  assert.equal(ids({ texto: '1201' }), '1,3');
});
