import assert from 'node:assert/strict';
import test from 'node:test';
import { DdaInvalido } from '../lib/escritorioDominio.js';
import {
  LancamentoRecusado, VALIDADE_MS, boletoParaAvulso, conferirAntesDeAprovar, conferirLancador, montarLancamento, montarNota, notaLivre, parcelasLivres, passoDoRobo, podeAprovar, podeCancelar, podePedir, resolverIncerto, tiposDoRobo,
} from '../lib/escritorioLancamentoDominio.js';

// Escritório › DDA › Lançar no ERP (2026-12-23). Dados sintéticos.
const ID = '0123456789abcdef';
const OUTRO = 'fedcba9876543210';
const boleto = (extra = {}) => ({ id: ID, fornecedor: { nome: 'Fornecedor A', documento: '12345678000199' }, sacador: null, valor: 100.5, vencimento: '2026-12-28', numero: '77', ...extra });
const retrato = (b = {}) => ({ empresas: [{ nome: 'Empresa A', dia: '2026-12-23', boletos: [boleto(b)] }] });
const conferencia = (situacao = 'sem_titulo', dia = '2026-12-23') => ({ empresas: [{ nome: 'Empresa A', dia, boletos: [{ id: ID, situacao, titulo: null }] }] });
const item = (extra = {}) => ({ id: ID, caminho: 'titulo', nota: null, emissao: '2026-12-01', fornecedor: { codigo: '10', nome: 'FORNECEDOR A LTDA' }, modelo: { titulo: '9', conta: '3.2.1.02.01', historico: 'FRETE' }, ...extra });
const lancador = (b = {}, extra = {}) => ({
  versao: 1, geradoEm: '2026-12-23T12:00:00-03:00', planos: [{ conta: '3.2.1.02.01', nome: 'FRETES' }],
  centros: [{ codigo: '5', nome: 'FÁBRICA', subcentros: [] }, { codigo: '4', nome: 'OBRAS', subcentros: [{ codigo: '207', nome: 'OBRA X' }] }], boletos: [item(b)], ...extra,
});
const dados = (extra = {}) => ({ semNota: true, numero: '77', sequencia: 1, tipoDocumento: 'DEP', emissao: '2026-12-01', plano: '3.2.1.02.01', centro: '5', subcentro: null, historico: 'FRETE  NF 1', ...extra });
const montar = (d = dados(), f = {}) => montarLancamento(ID, d, { retrato: retrato(), conferencia: conferencia(), lancador: lancador(), ...f });
const recusado = (motivo) => (e) => e instanceof LancamentoRecusado && motivo.test(e.message);

test('lançador do robô: aceito com contagens; fora do contrato, recusado com o motivo', () => {
  assert.deepEqual(conferirLancador(lancador()), { versao: 1, geradoEm: '2026-12-23T12:00:00-03:00', planos: 1, centros: 2, boletos: 1 });
  assert.doesNotThrow(() => conferirLancador(lancador({ caminho: 'nota_existe', nota: { numero: '55', onde: 'fiscal' }, fornecedor: null, modelo: null, emissao: null })));
  const ruins = [[null, /objeto/], [lancador({}, { versao: 2 }), /versao/], [lancador({}, { geradoEm: '2026-12-23' }), /geradoEm/], [lancador({}, { planos: [] }), /planos/],
    [lancador({}, { planos: [{ conta: 'x', nome: 'y' }] }), /planos/], [lancador({}, { centros: [{ codigo: '5', nome: 'F' }] }), /centros/], [lancador({ id: 'x' }), /id/],
    [lancador({ caminho: 'talvez' }), /caminho/], [lancador({ caminho: 'nota_existe' }), /nota/], [lancador({ nota: { numero: '1', onde: 'erp' } }), /nota/], [lancador({ fornecedor: null }), /fornecedor/],
    [lancador({ emissao: '01/12/2026' }), /emissao/], [lancador({ modelo: { titulo: 'x' } }), /modelo/], [lancador({ modelo: { titulo: '9', conta: null, historico: '1'.repeat(44) } }), /código de barras/],
    [lancador({}, { boletos: [item(), item()] }), /repetir/]];
  for (const [r, m] of ruins) assert.throws(() => conferirLancador(r), (e) => e instanceof DdaInvalido && m.test(e.message), String(m));
});

test('pedido: empresa, fornecedor, valor e vencimento saem do DDA e do ERP, nunca do que a tela mandou', () => {
  const l = montar({ ...dados(), valor: 1, vencimento: '2030-01-01', fornecedor: { codigo: '999' }, empresa: 'Outra' });
  assert.deepEqual([l.empresa, l.fornecedor.codigo, l.valor, l.vencimento, l.dados.historico, l.dados.plano.nome, l.dados.subcentro], ['Empresa A', '10', 100.5, '2026-12-28', 'FRETE NF 1', 'FRETES', null]);
  assert.equal(montar(dados({ centro: '4', subcentro: '207' })).dados.subcentro.nome, 'OBRA X');
});

test('pedido recusado: boleto fora do DDA, já com título, com nota, sem cadastro, sem valor ou com dado inválido', () => {
  const casos = [
    [dados(), { retrato: { empresas: [] } }, /não está mais no DDA/], [dados(), { conferencia: null }, /ainda não foi feita/], [dados(), { conferencia: conferencia('sem_titulo', '2026-12-22') }, /ainda não foi feita/],
    [dados(), { conferencia: conferencia('certo') }, /achou um título/], [dados(), { lancador: null }, /não preparou/], [dados(), { lancador: lancador({ id: OUTRO }) }, /não preparou/],
    [dados(), { lancador: lancador({ caminho: 'nota_existe', nota: { numero: '55', onde: 'fiscal' } }) }, /nota 55.*duplicaria/], [dados(), { lancador: lancador({ caminho: 'sem_cadastro', fornecedor: null }) }, /cadastro/],
    [dados(), { retrato: retrato({ valor: 0 }) }, /valor/], [null, {}, /dados/], [dados({ semNota: false }), {}, /nota fiscal/], [dados({ numero: '' }), {}, /número/], [dados({ numero: '-x' }), {}, /número/], [dados({ numero: '1; rm' }), {}, /número/],
    [dados({ sequencia: 0 }), {}, /parcela/], [dados({ tipoDocumento: 'X' }), {}, /tipo/], [dados({ emissao: '2026-12-29' }), {}, /emissão/], [dados({ plano: '1.1' }), {}, /plano/], [dados({ centro: '9' }), {}, /centro/],
    [dados({ centro: '4' }), {}, /obra/], [dados({ historico: ' a ' }), {}, /histórico/],
  ];
  for (const [d, f, m] of casos) assert.throws(() => montar(d, f), recusado(m), String(m));
  assert.throws(() => montarLancamento('x', dados(), {}), recusado(/inválido/));
});

test('pedir de novo só quando o ERP não pode ter recebido nada', () => {
  for (const s of [undefined, 'pedido', 'simulado', 'erro', 'cancelado']) assert.doesNotThrow(() => podePedir(s));
  for (const s of ['simulando', 'aprovado', 'gravando', 'gravado', 'incerto']) assert.throws(() => podePedir(s), LancamentoRecusado, s);
});

test('aprovar: só a versão simulada, recente, e com a gravação liberada no robô', () => {
  const l = { status: 'simulado', versao: 3 };
  assert.doesNotThrow(() => podeAprovar(l, 3, 1000, 2000, { grava: true }));
  assert.throws(() => podeAprovar({ ...l, status: 'pedido' }, 3, 1000, 2000, { grava: true }), recusado(/simulado/));
  assert.throws(() => podeAprovar(undefined, 3, 1000, 2000, { grava: true }), recusado(/simulado/));
  assert.throws(() => podeAprovar(l, 2, 1000, 2000, { grava: true }), recusado(/mudou/));
  assert.throws(() => podeAprovar(l, 3, 0, VALIDADE_MS + 1, { grava: true }), recusado(/mais de um dia/));
  assert.throws(() => podeAprovar(l, 3, null, 1, { grava: true }), recusado(/mais de um dia/));
  for (const r of [undefined, { grava: false }]) assert.throws(() => podeAprovar(l, 3, 1000, 2000, r), recusado(/só simulando/));
});

test('aprovar: só o tipo que o robô grava; robô sem os tipos vale só para o título', () => {
  for (const [q, tipos] of [['1', ['titulo']], ['titulo', ['titulo']], ['nota,titulo', ['titulo', 'nota']], ['0', []], ['', []], [undefined, []], ['true', []], ['x,nota', ['nota']], [['titulo'], []]]) assert.deepEqual(tiposDoRobo(q), tipos, String(q));
  const l = (tipo) => ({ status: 'simulado', versao: 3, tipo });
  const aprovar = (tipo, robo) => podeAprovar(l(tipo), 3, 1000, 2000, robo);
  for (const robo of [{ grava: true }, { grava: true, tipos: ['titulo'] }]) {
    assert.doesNotThrow(() => aprovar('titulo', robo));
    assert.throws(() => aprovar('nota', robo), recusado(/entrada de nota.*não foi liberada/));
  }
  assert.doesNotThrow(() => aprovar('nota', { grava: true, tipos: ['titulo', 'nota'] }));
  assert.throws(() => aprovar('titulo', { grava: true, tipos: ['nota'] }), recusado(/título avulso/));
  assert.throws(() => aprovar('nota', { grava: false, tipos: [] }), recusado(/só simulando/));
});

test('lançador: a nota de serviço vem só no título avulso, com o número, e não impede o pedido', () => {
  const com = lancador({ notaServico: { numero: '31' } });
  for (const r of [com, lancador({ notaServico: null })]) assert.doesNotThrow(() => conferirLancador(r));
  for (const r of [lancador({ notaServico: {} }), lancador({ notaServico: '31' }), lancador({ caminho: 'nota', notaServico: { numero: '31' } })]) assert.throws(() => conferirLancador(r), (e) => e instanceof DdaInvalido && /notaServico/.test(e.message));
  assert.equal(montar(dados(), { lancador: com }).tipo, 'titulo');
  assert.throws(() => montar(dados({ semNota: false }), { lancador: com }), recusado(/NF-e/));
});

test('aprovar confere de novo o boleto: título ou nota que apareceu depois da simulação é recusado', () => {
  const fontes = (f = {}) => ({ retrato: retrato(), conferencia: conferencia(), lancador: lancador(), ...f });
  assert.equal(boletoParaAvulso(ID, fontes()).boleto.id, ID);
  assert.throws(() => boletoParaAvulso(ID, fontes({ conferencia: conferencia('certo') })), recusado(/achou um título/));
  assert.throws(() => boletoParaAvulso(ID, fontes({ lancador: lancador({ caminho: 'nota_existe', nota: { numero: '55', onde: 'fiscal' } }) })), recusado(/nota 55.*duplicaria/));
  assert.throws(() => boletoParaAvulso(ID, fontes({ lancador: null })), recusado(/não preparou/));
});

test('cancelar e resolver o incerto', () => {
  for (const s of ['pedido', 'simulado', 'erro', 'aprovado']) assert.doesNotThrow(() => podeCancelar(s));
  for (const s of [undefined, 'simulando', 'gravando', 'gravado', 'incerto', 'cancelado']) assert.throws(() => podeCancelar(s), LancamentoRecusado, String(s));
  assert.deepEqual(resolverIncerto('incerto', '123'), { status: 'gravado', titulo: '123' });
  assert.deepEqual(resolverIncerto('incerto', null), { status: 'cancelado', titulo: null });
  assert.throws(() => resolverIncerto('incerto', 'abc'), recusado(/código/));
  assert.throws(() => resolverIncerto('simulado', '1'), recusado(/incerto/));
});

test('passos do robô: na ordem, na versão que ele leu, e a gravação só com aprovação recente', () => {
  const p = (status, corpo, aprovado = null, agora = 1000) => passoDoRobo({ status, versao: 2 }, { versao: 2, ...corpo }, aprovado, agora);
  assert.deepEqual(p('pedido', { status: 'simulando' }), { status: 'simulando' });
  assert.deepEqual(p('simulando', { status: 'simulado', simulacao: { lido: { valor: '100,50' }, avisos: [] } }).simulacao.lido, { valor: '100,50' });
  assert.deepEqual(p('simulando', { status: 'erro', mensagem: 'x\ny' }), { status: 'erro', mensagem: 'x y' });
  assert.deepEqual(p('simulando', { status: 'pedido' }), { status: 'pedido' });
  assert.deepEqual(p('aprovado', { status: 'gravando' }, 500), { status: 'gravando' });
  assert.deepEqual(p('gravando', { status: 'gravado', titulo: '18015' }), { status: 'gravado', titulo: '18015' });
  assert.equal(p('gravando', { status: 'incerto', mensagem: 'tela caiu' }).status, 'incerto');
  assert.throws(() => p('aprovado', { status: 'gravando' }, 0, VALIDADE_MS + 1), recusado(/mais de um dia/));
  assert.throws(() => passoDoRobo({ status: 'pedido', versao: 3 }, { status: 'simulando', versao: 2 }, null, 1), recusado(/versão/));
  for (const [de, para] of [['pedido', 'gravando'], ['simulado', 'gravando'], ['simulado', 'gravado'], ['gravando', 'gravando'], ['gravando', 'pedido'], ['incerto', 'gravando'], ['gravado', 'erro'], ['cancelado', 'simulando']]) {
    assert.throws(() => p(de, { status: para, mensagem: 'm', titulo: '1' }, 500), recusado(/não passa/), `${de} -> ${para}`);
  }
  for (const [de, c, m] of [['simulando', { status: 'simulado' }, /simulacao/], ['simulando', { status: 'simulado', simulacao: { lido: { a: 1 }, avisos: [] } }, /simulacao/], ['gravando', { status: 'gravado', titulo: '' }, /titulo/],
    ['gravando', { status: 'erro' }, /mensagem/], ['pedido', { status: 'x' }, /status/], ['pedido', { status: 'simulando', valor: 1 }, /valor/]]) assert.throws(() => p(de, c), (e) => e instanceof DdaInvalido && m.test(e.message), String(m));
});

// ---- entrada da nota (tipo "nota")
const NOTA = 'aaaaaaaaaaaaaaaa';
const entradaDe = (extra = {}) => ({
  id: NOTA, numero: '55', emissao: '2026-12-10', valor: 201, natureza: '2', impedimento: '',
  itens: [{ descricao: 'AREIA', quantidade: 2, unidade: 'TN', valor: 201, produto: '43' }], parcelas: [{ vencimento: '2026-12-28', valor: 100.5 }, { vencimento: '2027-01-28', valor: 100.5 }], ...extra,
});
const comNota = (e = {}, b = {}) => lancador({ caminho: 'nota_existe', nota: { numero: '55', onde: 'fiscal' }, modelo: null, entrada: entradaDe(e), ...b }, { naturezas: [{ codigo: '2', nome: '02.COMPRA' }] });
const dadosNota = (extra = {}) => ({ nota: NOTA, natureza: '2', centro: '5', subcentro: null, dataEntrada: '2026-12-20', cargaChegou: true, ...extra });
const fontesNota = (f = {}) => ({ retrato: retrato(), conferencia: conferencia(), lancador: comNota(), ...f });
const nota = (d = dadosNota(), f = {}) => montarNota(ID, d, fontesNota(f), '2026-12-23');

test('lançador com nota: sem impedimento tem de vir completa; com impedimento, basta o motivo', () => {
  assert.equal(conferirLancador(comNota()).boletos, 1);
  assert.doesNotThrow(() => conferirLancador(comNota({ impedimento: 'é nota de serviço', emissao: null, valor: null, itens: [], parcelas: [], natureza: null }, { fornecedor: null })));
  const ruins = [[comNota({ id: 'x' }), /entrada/], [comNota({ impedimento: null }), /entrada/], [comNota({ valor: null }), /sem impedimento/], [comNota({ parcelas: [{ vencimento: '2026-12-28', valor: 100.5 }] }), /não somam/],
    [comNota({ itens: [{ descricao: 'AREIA', quantidade: 2, unidade: 'TN', valor: 201, produto: null }] }), /produto/], [comNota({ itens: [] }), /produto/], [comNota({}, { fornecedor: null }), /fornecedor/], [comNota({ natureza: 'x' }), /natureza/],
    [comNota({}, { nota: { numero: '55', onde: 'erp' } }), /já está no ERP/], [comNota({}, { caminho: 'nota', nota: null }), /nota_existe/], [{ ...comNota(), naturezas: [{ codigo: 'x' }] }, /naturezas/]];
  for (const [r, m] of ruins) assert.throws(() => conferirLancador(r), (e) => e instanceof DdaInvalido && m.test(e.message), String(m));
});

test('pedido de nota: a nota e as parcelas saem do robô; a pessoa escolhe natureza, centro e o dia da chegada', () => {
  const l = nota({ ...dadosNota({ centro: '4', subcentro: '207' }), parcelas: [], valor: 1 });
  assert.deepEqual([l.tipo, l.valor, l.dados.nota, l.dados.parcelas.length, l.dados.natureza.nome, l.dados.subcentro.nome], ['nota', 100.5, { id: NOTA, numero: '55', emissao: '2026-12-10', valor: 201 }, 2, '02.COMPRA', 'OBRA X']);
  const casos = [[dadosNota({ cargaChegou: false }), {}, /chegou/], [dadosNota({ nota: 'bbbbbbbbbbbbbbbb' }), {}, /mudou/], [dadosNota({ dataEntrada: '2026-12-24' }), {}, /data de entrada/], [dadosNota({ dataEntrada: '2026-12-09' }), {}, /data de entrada/],
    [dadosNota({ natureza: '99' }), {}, /natureza/], [dadosNota({ centro: '4' }), {}, /obra/], [null, {}, /dados/], [dadosNota(), { lancador: comNota({ impedimento: 'pode já estar no ERP' }) }, /nota 55: pode já estar/],
    [dadosNota(), { lancador: lancador() }, /pronta/], [dadosNota(), { conferencia: conferencia('certo') }, /achou um título/], [dadosNota(), { lancador: null }, /não preparou/]];
  for (const [d, f, m] of casos) assert.throws(() => nota(d, f), recusado(m), String(m));
});

test('aprovar a nota: só se ela e as parcelas ainda são as que foram simuladas', () => {
  const l = nota();
  assert.doesNotThrow(() => conferirAntesDeAprovar(l, ID, fontesNota()));
  assert.throws(() => conferirAntesDeAprovar(l, ID, fontesNota({ lancador: comNota({ impedimento: 'já está no ERP' }) })), recusado(/já está no ERP/));
  assert.throws(() => conferirAntesDeAprovar(l, ID, fontesNota({ lancador: comNota({ parcelas: [{ vencimento: '2026-12-29', valor: 100.5 }, { vencimento: '2027-01-28', valor: 100.5 }] }) })), recusado(/mudaram/));
  assert.throws(() => conferirAntesDeAprovar(montar(), ID, fontesNota()), recusado(/duplicaria/));       // o avulso simulado antes de a nota aparecer
});

test('a nota entra uma vez só, mesmo com vários boletos', () => {
  for (const status of ['cancelado', 'erro']) assert.doesNotThrow(() => notaLivre([{ status, vencimento: '2027-01-28' }]));
  for (const status of ['pedido', 'simulado', 'aprovado', 'gravando', 'gravado', 'incerto']) assert.throws(() => notaLivre([{ status: 'erro' }, { status, vencimento: '2027-01-28' }]), recusado(/28\/01\/2027/), status);
});

test('a parcela que já entrou como avulso não entra de novo pela nota', () => {
  const comOutro = (situacao, extra = {}) => ({
    retrato: { empresas: [{ nome: 'Empresa A', dia: '2026-12-23', boletos: [boleto(), boleto({ id: OUTRO, vencimento: '2027-01-28', ...extra })] }] },
    conferencia: { empresas: [{ nome: 'Empresa A', dia: '2026-12-23', boletos: [{ id: ID, situacao: 'sem_titulo' }, { id: OUTRO, situacao }] }] },
  });
  assert.doesNotThrow(() => nota(dadosNota(), comOutro('sem_titulo')));
  assert.throws(() => nota(dadosNota(), comOutro('certo')), recusado(/28\/01\/2027.*avulso/));
  assert.throws(() => conferirAntesDeAprovar(nota(), ID, fontesNota(comOutro('certo'))), recusado(/avulso/));
  for (const outra of [{ valor: 99 }, { vencimento: '2027-02-28' }, { fornecedor: { nome: 'B', documento: '99999999000199' } }]) assert.doesNotThrow(() => nota(dadosNota(), comOutro('certo', outra)));
  const { parcelas } = nota().dados;
  const avulso = (status, extra = {}) => [{ tipo: 'titulo', status, vencimento: '2027-01-28', valor: 100.5, ...extra }];
  for (const status of ['pedido', 'simulado', 'aprovado', 'gravando', 'gravado', 'incerto']) assert.throws(() => parcelasLivres(parcelas, avulso(status)), recusado(/avulso/), status);
  for (const livre of [avulso('cancelado'), avulso('erro'), avulso('gravado', { valor: 99 }), avulso('gravado', { tipo: 'nota' })]) assert.doesNotThrow(() => parcelasLivres(parcelas, livre));
});

test('nota gravada com os títulos diferentes: fica gravada, com o aviso', () => {
  assert.deepEqual(passoDoRobo({ status: 'gravando', versao: 1 }, { status: 'gravado', versao: 1, titulo: '20924', mensagem: 'confira os títulos' }, 1, 1), { status: 'gravado', titulo: '20924', mensagem: 'confira os títulos' });
});
