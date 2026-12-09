import assert from 'node:assert/strict';
import test from 'node:test';
import {
  atualizacaoParada, deveAtualizarHorimetro, documentoUso, idUso, lerHorimetro, lerInicioUso, maquinaDeUso, novoUso, quemEnvia,
  tempoDeUso, usosAbertos, validarHorimetroFinal, validarHorimetroInicio, type UsoLocal,
} from '../src/features/uso-maquina/domain/uso';
import { EnviadorUsos, aguardandoEnvio } from '../src/features/uso-maquina/domain/enviador';
import { normalizarAtividade, rotuloTipoAtividade, textoHorimetroUso } from '../src/services/atividade-normalizer';
import type { ItemFrotaV2, ObraV2 } from '../src/utils/cadastrosV2';

const maquina = (extra: Partial<ItemFrotaV2> = {}): ItemFrotaV2 => ({
  id: 'vm1', categoria: 'EXTRA', identificador: 'CARREGADEIRA', nome: 'Carregadeira Case', ativo: true, situacao: null,
  quilometragemInicial: null, dataQuilometragemInicial: null, origemQuilometragemInicial: null, quilometragemUltima: 8700,
  dataUltimaAtualizacao: null, raw: {}, ...extra,
} as ItemFrotaV2);
const obra: ObraV2 = { id: 'ob1', codObra: 101, siglaObra: 'OBV', nomeObra: 'Obra V2', local: 'Ledur', status: 'ANDAMENTO', lotes: [] };
const ana = { uid: 'u-ana', nome: 'Ana' };
const beto = { uid: 'u-beto', nome: 'Beto' };
const inicio = new Date(2026, 11, 9, 8, 0, 0);
const uso = (extra: Partial<UsoLocal> = {}): UsoLocal => ({
  ...novoUso({ maquina: maquina(), horimetro: 8710, obra, motivo: ' Montagem ', operador: ana, agora: inicio }), ...extra,
});

test('uso: id como o da Saída, máquina EXTRA ativa, motivo sem espaços', () => {
  assert.equal(idUso('CARREGADEIRA', inicio), 'uso_maquina - 2026-12-09 08-00-00 - CARREGADEIRA');
  assert.equal(maquinaDeUso(maquina()), true);
  assert.equal(maquinaDeUso(maquina({ categoria: 'PLACA' })), false);
  assert.equal(maquinaDeUso(maquina({ ativo: false })), false);
  const u = uso();
  assert.equal(u.inicio.motivo, 'Montagem');
  assert.equal(u.inicioEnviado, false);
  assert.equal(quemEnvia(u), 'u-ana');
  assert.equal(quemEnvia({ ...u, parada: { horimetro: 8720, por: beto, paradoEm: inicio } }), 'u-beto');
});

test('documento: horímetro em `horimetro` (nunca `km`), aberto em uso; parado offline vai fechado', () => {
  const d = documentoUso(uso(), (x) => x.toISOString(), 'servidor');
  assert.equal(d.tipo, 'uso_maquina');
  assert.equal(d.horimetro, 8710);
  assert.equal('km' in d, false);
  assert.equal(d.emUso, true);
  assert.equal(d.parada, null);
  assert.equal(d.local, 'Ledur');
  assert.deepEqual(d.item_frota_snapshot, { categoria: 'EXTRA', identificador: 'CARREGADEIRA', nome: 'Carregadeira Case' });
  const fechado = documentoUso(uso({ parada: { horimetro: 8712, por: ana, paradoEm: new Date(2026, 11, 9, 10, 30) } }), (x) => x.getHours(), 'srv');
  assert.equal(fechado.emUso, false);
  assert.deepEqual(fechado.parada, { data: 10, horimetro: 8712, por: ana, registradoEm: 'srv' });
  assert.deepEqual(atualizacaoParada({ horimetro: 8712, por: beto, paradoEm: inicio }, () => 'd', 'srv'), { emUso: false, parada: { data: 'd', horimetro: 8712, por: beto, registradoEm: 'srv' } });
});

test('horímetro: inteiro, início não menor que o do cadastro, final não menor que o do início', () => {
  assert.equal(lerHorimetro('8710'), 8710);
  assert.equal(lerHorimetro('8710,5'), null);
  assert.equal(validarHorimetroInicio('', 8700), 'Informe o horímetro.');
  assert.equal(validarHorimetroInicio('8699', 8700), 'O horímetro deve ser maior ou igual ao último registrado.');
  assert.equal(validarHorimetroInicio('8700', 8700), null);
  assert.equal(validarHorimetroInicio('5', null), null);
  assert.equal(validarHorimetroFinal('8709', 8710), 'O horímetro final não pode ser menor que o do início (8.710).');
  assert.equal(validarHorimetroFinal('8710', 8710), null);
  assert.equal(deveAtualizarHorimetro(8720, 8710), false);
  assert.equal(deveAtualizarHorimetro(null, 8710), true);
});

test('tempo de uso pelo relógio', () => {
  const t = (min: number) => new Date(inicio.getTime() + min * 60_000);
  assert.equal(tempoDeUso(inicio, t(0.5)), 'menos de 1 min');
  assert.equal(tempoDeUso(inicio, t(45)), '45 min');
  assert.equal(tempoDeUso(inicio, t(120)), '2 h');
  assert.equal(tempoDeUso(inicio, t(155)), '2 h 35 min');
});

test('usos abertos: os do servidor e os deste aparelho; parado aqui sai da lista', () => {
  const a = uso();
  const doServidor = lerInicioUso('uso_maquina - outro', {
    tipo: 'uso_maquina', horimetro: 300, data: { toDate: () => new Date(2026, 11, 9, 7) }, item_frota_id: 'vm2',
    item_frota_snapshot: { categoria: 'EXTRA', identificador: 'GERADOR', nome: 'Gerador' }, motorista: beto, criadoPor: beto, id_obra: 'ob1',
    id_obra_snap: { codObra: 101, siglaObra: 'OBV', nomeObra: 'Obra V2', local: 'Ledur' }, motivo: 'Energia', emUso: true,
  })!;
  assert.equal(doServidor.itemFrotaSnapshot.identificador, 'GERADOR');
  assert.equal(lerInicioUso('x', { tipo: 'saida', km: 1 }), null);
  const lista = usosAbertos([doServidor], [a]);
  assert.deepEqual(lista.map((u) => [u.inicio.itemFrotaSnapshot.identificador, u.aguardandoEnvio]), [['CARREGADEIRA', true], ['GERADOR', false]]);
  assert.equal(usosAbertos([], [{ ...a, inicioEnviado: true }])[0].aguardandoEnvio, false);
  const paradoAqui: UsoLocal = { inicio: doServidor, parada: { horimetro: 301, por: ana, paradoEm: inicio }, inicioEnviado: true, tentativas: 0, proximaTentativa: null, ultimoErro: null };
  assert.deepEqual(usosAbertos([doServidor], [a, paradoAqui]).map((u) => u.inicio.id), [a.inicio.id]);
});

function montarFila(opcoes: { falharInicio?: boolean; uid?: string } = {}) {
  const guardados = new Map<string, UsoLocal>();
  const inicios: UsoLocal[] = [];
  const paradas: UsoLocal[] = [];
  const e = new EnviadorUsos({
    armazenamento: {
      listar: async () => [...guardados.values()],
      salvar: async (u) => { guardados.set(u.inicio.id, structuredClone(u)); },
      remover: async (id) => { guardados.delete(id); },
    },
    destino: {
      gravarInicio: async (u) => { if (opcoes.falharInicio) throw Object.assign(new Error('x'), { code: 'unavailable' }); inicios.push(u); },
      gravarParada: async (u) => { paradas.push(u); },
    },
    uidAtual: () => opcoes.uid ?? 'u-ana',
    relogio: { agendar: () => 0, cancelar: () => undefined },
  });
  return { e, guardados, inicios, paradas };
}

test('fila: começar envia o início e guarda o uso aberto; parar envia a parada e tira do aparelho', async () => {
  const f = montarFila();
  const u = uso();
  await f.e.comecar(u);
  await f.e.enviarPendentes();
  assert.equal(f.inicios.length, 1);
  assert.equal(f.guardados.get(u.inicio.id)?.inicioEnviado, true);
  assert.deepEqual(aguardandoEnvio(f.e.obterEstado().locais), []);
  await f.e.parar({ ...f.guardados.get(u.inicio.id)!, parada: { horimetro: 8715, por: ana, paradoEm: inicio } });
  await f.e.enviarPendentes();
  assert.equal(f.paradas.length, 1);
  assert.equal(f.guardados.size, 0);
});

test('fila: começar e parar sem internet vai num envio só (o documento já fechado)', async () => {
  const sem = montarFila({ falharInicio: true });
  const u = uso();
  await sem.e.comecar(u);
  await sem.e.enviarPendentes();
  const guardado = sem.guardados.get(u.inicio.id)!;
  assert.equal(guardado.tentativas, 1);
  assert.equal(guardado.ultimoErro, 'Sem conexão com o servidor.');

  const com = montarFila();
  await com.e.parar({ ...uso(), parada: { horimetro: 8712, por: ana, paradoEm: inicio } });
  await com.e.enviarPendentes();
  assert.equal(com.inicios.length, 1);
  assert.equal(com.inicios[0].parada?.horimetro, 8712);
  assert.equal(com.paradas.length, 0);
  assert.equal(com.guardados.size, 0);
});

test('fila: parar o uso de outra pessoa é enviado por quem parou; abertos parados em outro lugar somem daqui', async () => {
  const f = montarFila({ uid: 'u-beto' });
  const deAna: UsoLocal = { ...uso(), inicioEnviado: true };
  await f.e.parar({ ...deAna, parada: { horimetro: 8711, por: beto, paradoEm: inicio } });
  await f.e.enviarPendentes();
  assert.equal(f.paradas.length, 1);

  const g = montarFila();
  const aberto: UsoLocal = { ...uso(), inicioEnviado: true };
  g.guardados.set(aberto.inicio.id, aberto);
  await g.e.esquecerParadosEmOutroLugar(new Set(['outro']));
  assert.equal(g.guardados.size, 0);
});

test('leitores: o normalizador reconhece o uso de máquina (não é mais "fora do contrato")', () => {
  const raw = documentoUso(uso({ parada: { horimetro: 8712, por: ana, paradoEm: inicio } }), (x) => x, 'srv') as unknown as Record<string, unknown>;
  const a = normalizarAtividade(raw, 'uso_maquina - x');
  assert.equal(a.foraDoContrato, undefined);
  assert.equal(a.tipo, 'uso_maquina');
  assert.equal(a.km, null);
  assert.equal(rotuloTipoAtividade(a), 'Uso de máquina');
  assert.equal(textoHorimetroUso(a), '8.710 → 8.712 h');
  assert.equal(textoHorimetroUso({ horimetro: 8710, horimetroFinal: null, emUso: true }), '8.710 h · em uso');
  assert.equal(rotuloTipoAtividade(normalizarAtividade({ schemaVersion: 2, tipo: 'outro' }, 'x')), 'Fora do contrato');
});
