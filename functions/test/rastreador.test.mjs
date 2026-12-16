import { test } from 'node:test';
import assert from 'node:assert/strict';

const d = await import('../lib/rastreadorDominio.js');

// Viagens pelo rastreador (Fulltrack). Só dados fictícios; coordenadas reais só da Fábrica (ponto da Fulltrack).
const F = d.FABRICA;
// ~0,009° de latitude ≈ 1 km.
const longe = (km) => ({ lat: F.lat - km * 0.009, lng: F.lng });
const T0 = Date.UTC(2026, 10, 10, 10, 0, 0); // 10/11/2026 07:00 (Brasília)
const min = (m) => T0 + m * 60e3;
const p = (m, pos, km) => ({ t: min(m), lat: pos.lat, lng: pos.lng, km });

test('data da Fulltrack é UTC', () => {
  assert.equal(d.dataFulltrack('22/11/2026 03:19:38'), Date.UTC(2026, 10, 22, 3, 19, 38));
  assert.equal(d.dataFulltrack('2026-11-22'), null);
  assert.equal(d.diaBrasilia(Date.UTC(2026, 10, 22, 2, 0, 0)), '2026-11-21');
});

test('ponto: hodômetro em metros vira km; 0 é sem km; coordenada inválida descarta', () => {
  const base = { ras_eve_data_gps: '10/11/2026 10:00:00', ras_eve_latitude: '-27.9', ras_eve_longitude: '-53.3' };
  assert.equal(d.pontoFulltrack({ ...base, ras_eve_hodometro: '91195489' }).km, 91195.489);
  assert.equal(d.pontoFulltrack({ ...base, ras_eve_hodometro: '0' }).km, null);
  assert.equal(d.pontoFulltrack({ ...base, ras_eve_latitude: '0' }), null);
  assert.equal(d.pontoFulltrack({ ...base, ras_eve_data_gps: '' }), null);
});

test('placa: textos da Fulltrack e Mercosul comparam com o identificador', () => {
  assert.equal(d.chavePlaca('IRO 2B46 - '), d.chavePlaca('IRO-2146'));
  assert.equal(d.chavePlaca('ITU1I21 '), d.chavePlaca('ITU-1I21'));
  assert.equal(d.chavePlaca('ILW-2A23 - MICRO'), 'ILW2023');
  assert.equal(d.chavePlaca('CARREGADEI'), null);
});

test('ligar: prefere o principal que comunicou ao localizador', () => {
  const agora = Date.UTC(2026, 10, 23, 12);
  const ultimos = [
    { ras_vei_id: '1', ras_vei_placa: 'AAA 1B11 - ', ras_vei_veiculo: 'AAA 1B11 - LOCALIZADOR', ras_eve_hodometro: '5000', ras_ras_data_ult_comunicacao: '23/11/2026 11:00:00' },
    { ras_vei_id: '2', ras_vei_placa: 'AAA1B11', ras_vei_veiculo: 'CAMINHAO', ras_eve_hodometro: '9000', ras_ras_data_ult_comunicacao: '23/11/2026 10:00:00' },
    { ras_vei_id: '3', ras_vei_placa: 'BBB2C22', ras_vei_veiculo: 'CARRO', ras_eve_hodometro: '1', ras_ras_data_ult_comunicacao: '01/01/2026 10:00:00' },
  ];
  const l = d.ligarRastreadores(ultimos, [{ id: 'v1', identificador: 'AAA-1B11' }, { id: 'v2', identificador: 'BBB-2C22' }, { id: 'v3', identificador: 'CCC-3D33' }], agora);
  assert.equal(l.get('v1').veiculoId, '2');
  assert.deepEqual(l.get('v1').outros, ['1']);
  assert.equal(l.get('v2').veiculoId, '3');
  assert.equal(l.has('v3'), false);
});

const viagem = [
  p(0, F, 1000), p(5, F, 1000),
  p(10, longe(2), 1002), p(30, longe(20), 1020), p(60, longe(50), 1050),
  p(70, longe(50), 1050), p(100, longe(50), 1050), // parada de 40 min a 50 km
  p(130, longe(20), 1080), p(160, F, 1100),
];

test('viagem: sai do raio, para, volta; saída é o último ponto dentro', () => {
  const r = d.processarPontos(d.estadoInicial(), viagem);
  assert.equal(r.fechadas.length, 1);
  assert.equal(r.aberta, null);
  const v = r.fechadas[0];
  assert.equal(v.saida.t, min(5));
  assert.equal(v.chegada.t, min(160));
  assert.equal(v.paradas.length, 1);
  assert.equal(v.paradas[0].inicio, min(60));
  assert.equal(v.paradas[0].fim, min(100));
  assert.ok(v.maisLongeM > 49000);
});

test('viagem em partes (uma leitura por execução) dá o mesmo resultado', () => {
  const a = d.processarPontos(d.estadoInicial(), viagem.slice(0, 5));
  assert.equal(a.fechadas.length, 0);
  assert.equal(a.aberta.saida.t, min(5));
  const b = d.processarPontos(a.estado, viagem);
  assert.equal(b.fechadas.length, 1);
  assert.equal(b.fechadas[0].saida.t, min(5));
  assert.equal(b.fechadas[0].paradas.length, 1);
});

test('volta no quarteirão (até 3 km) não é viagem', () => {
  const r = d.processarPontos(d.estadoInicial(), [p(0, F, 1), p(10, longe(2), 2), p(20, longe(2.5), 3), p(30, F, 4)]);
  assert.equal(r.fechadas.length, 0);
  assert.equal(r.aberta, null);
});

test('parado muito tempo na Fábrica: saída é o primeiro ponto fora, com o KM do último dentro', () => {
  const r = d.processarPontos(d.estadoInicial(), [p(0, F, 500), p(120, longe(5), 503), p(200, F, 510)]);
  assert.equal(r.fechadas[0].saida.t, min(120));
  assert.equal(r.fechadas[0].saida.km, 500);
});

const PROG = {
  id: 'pr1', item: 'Transporte', inicio: '2026-11-10', fim: '2026-11-11', veiculos: [{ id: 'v1', nome: 'AAA-1B11' }],
  obra: { id: 'ob1', nome: 'OBRA TESTE 1/2026' }, motorista: { id: '777', nome: 'Fulano' }, local: null,
};
const OBRAS = new Map([['ob1', { lotes: { a: { nome: 'LOTE 1 - PONTE', coordenada: { lat: longe(50).lat + 0.003, lng: F.lng } } } }]]);
const FUNC = [{ uid: 'FULANO_U', nome: 'FULANO DA SILVA', fridayItemId: '777' }];

test('programação: veículo e período; motorista pelo item do Friday; obra pelo LOTE a 600 m', () => {
  const v = d.processarPontos(d.estadoInicial(), viagem).fechadas[0];
  const doc = d.documentoViagem({ itemFrotaId: 'v1', veiculo: { identificacao: { categoria: 'PLACA', identificador: 'AAA-1B11', nome: 'CAMINHAO' } }, rastreador: { veiculoId: '2', placa: 'AAA1B11' }, viagem: v, programacoes: [PROG, { ...PROG, id: 'pr2', inicio: '2026-11-12', fim: '2026-11-13' }], obras: OBRAS, funcionarios: FUNC, agora: min(200) });
  assert.equal(doc.situacao, 'concluida');
  assert.equal(doc.kmRodado, 100);
  assert.deepEqual(doc.programacoes.map((x) => x.id), ['pr1']);
  assert.deepEqual(doc.motoristaProgramacao, { uid: 'FULANO_U', nome: 'FULANO DA SILVA' });
  assert.equal(doc.visitaObra.origem, 'lote');
  assert.equal(doc.visitaObra.chegou.getTime(), min(60));
  assert.equal(doc.paradaMaisLonga.minutos, 40);
});

test('programação com Local usa o Local; Fábrica não é obra; dois motoristas ficam para a atribuição', () => {
  const v = d.processarPontos(d.estadoInicial(), viagem).fechadas[0];
  const comLocal = { ...PROG, local: { lat: 10, lng: 10, cidade: 'Longe', uf: 'RS' } };
  const outro = { ...PROG, id: 'pr3', motorista: { id: '888', nome: 'Beltrano' } };
  const doc = d.documentoViagem({ itemFrotaId: 'v1', veiculo: {}, rastreador: { veiculoId: '2', placa: 'X' }, viagem: v, programacoes: [comLocal, outro], obras: OBRAS, funcionarios: FUNC, agora: min(200) });
  assert.equal(doc.motoristaProgramacao, null);
  assert.equal(doc.visitaObra.origem, 'lote'); // pr3 ainda acha pelo LOTE; pr1 (Local longe) não
  assert.deepEqual(d.alvosDaProgramacao({ ...PROG, obra: { id: d.OBRA_FABRICA_ID } }, OBRAS), []);
});

test('id estável da viagem', () => {
  assert.equal(d.idViagem('v1', Date.UTC(2026, 10, 10, 10, 5, 0, 700)), `v1_${Date.UTC(2026, 10, 10, 10, 5, 0) / 1000}`);
});

// ---- Fase A.1: calibração do KM e Saída/Chegada prontas ----
const H = 3600e3;
const viagensKm = [
  { saida: { t: T0, km: 1000 }, chegada: { t: T0 + 5 * H, km: 1100 } },
  { saida: { t: T0 + 24 * H, km: 1100 }, chegada: { t: T0 + 30 * H, km: 1250 } },
];

test('KM do rastreador na hora: perto da saída/volta ou parado na Fábrica; no meio da viagem, não', () => {
  assert.equal(d.kmRastreadorNaHora(T0 - 30 * 60e3, viagensKm), 1000);
  assert.equal(d.kmRastreadorNaHora(T0 + 2.5 * H, viagensKm), null);
  assert.equal(d.kmRastreadorNaHora(T0 + 12 * H, viagensKm), 1100);
  assert.equal(d.kmRastreadorNaHora(T0 + 40 * H, viagensKm), null);
});

test('calibração: o último KM informado mais o que o rastreador andou (decisão de 2026-11-30)', () => {
  const leituras = [
    { id: 'a', fonte: 'combustivel', t: T0 - 10 * 60e3, km: 403000 },
    { id: 'b', fonte: 'atividade', t: T0 + 5 * H + 5 * 60e3, km: 403107 },
    { id: 'e', fonte: 'combustivel', t: T0 + 2.5 * H, km: 403050 },
  ];
  const c = d.calibrar(leituras, viagensKm);
  assert.equal(c.amostras.length, 2);
  assert.equal(c.ajusteKm, 402007);
  assert.deepEqual([c.conferencia.kmPainel, c.conferencia.kmRastreador, c.conferencia.razao], [107, 100, 1.07]);
  // A saída seguinte (hodômetro 1100) = a Chegada do App (403.107) + 0; a volta (1250) = + 150.
  assert.equal(d.kmPainelNaHora(c, T0 + 24 * H, 1100), 403107);
  assert.equal(d.kmPainelNaHora(c, T0 + 30 * H, 1250), 403257);
  // Antes da Chegada do App, a base é o abastecimento anterior; antes de todas, a primeira menos o que andou até ela.
  assert.equal(d.kmPainelNaHora(c, T0, 1000), 403000);
  assert.equal(d.kmPainelNaHora(c, T0 - 48 * H, 900), 402900);
  assert.equal(d.kmPainelNaHora(c, T0, null), null);
  const uma = d.calibrar(leituras.slice(0, 1), viagensKm);
  assert.equal(uma.ajusteKm, 402000);
  assert.equal(uma.conferencia, null);
  const nenhuma = d.calibrar([leituras[2]], viagensKm);
  assert.equal(nenhuma.ajusteKm, null);
  assert.equal(d.kmPainelNaHora(nenhuma, T0, 1000), null);
});

test('calibração: KM do App que não acompanha o rastreador (casa decimal a mais) trava o veículo', () => {
  const decimal = [
    { id: 'a', fonte: 'atividade', t: T0, km: 1252066 },
    { id: 'b', fonte: 'combustivel', t: T0 + 12 * H, km: 1253066 },
  ];
  const c = d.calibrar(decimal, viagensKm);
  assert.equal(c.ajusteKm, null);
  assert.match(c.motivo, /não acompanha/);
  assert.equal(c.conferencia.razao, 10);
  assert.equal(d.kmPainelNaHora(c, T0 + 24 * H, 1100), null);
  // Menos de 20 km de rastreador entre as leituras não confere (o mesmo KM na Saída e na Chegada de uma volta curta).
  const curta = d.calibrar([{ id: 'x', fonte: 'atividade', t: T0, km: 5000 }, { id: 'y', fonte: 'atividade', t: T0 + 12 * H, km: 5000 }],
    [{ saida: { t: T0, km: 1000 }, chegada: { t: T0 + 5 * H, km: 1010 } }, { saida: { t: T0 + 24 * H, km: 1010 }, chegada: null }]);
  assert.equal(curta.conferencia, null);
  assert.equal(curta.ajusteKm, 3990);
});

test('registro do App vale para uma viagem só: a saída mais perto dele', () => {
  const app = { id: 'saida - app', tipo: 'saida', t: T0 + 44 * 60e3, itemFrotaId: 'v1', motorista: null, rastreadorViagemId: null };
  assert.equal(d.registroDoApp([app], 'v1', 'saida', T0)?.id, 'saida - app');
  assert.equal(d.registroDoApp([app], 'v1', 'saida', T0, [T0, T0 + 41 * 60e3]), null);
  assert.equal(d.registroDoApp([app], 'v1', 'saida', T0 + 41 * 60e3, [T0, T0 + 41 * 60e3])?.id, 'saida - app');
});

test('id da atividade do rastreador: hora de Brasília, como o app', () => {
  assert.equal(d.idAtividadeRastreador('saida', 'ICV-8E43', Date.UTC(2026, 9, 20, 11, 0, 5)), 'saida - 2026-10-20 08-00-05 - ICV-8E43');
});

const obrasA1 = new Map([
  [d.OBRA_FABRICA_ID, { codObra: 1, siglaObra: 'FAB', nomeObra: 'FABRICA', local: 'Palmeira das Missões - RS' }],
  ['o1', { codObra: 7, siglaObra: 'X1', nomeObra: 'Obra X', local: 'Ijuí - RS' }],
]);
const prog = { id: 'p1', item: 'Transporte de Material', obra: { id: 'o1', nome: 'X1 - Obra X' }, local: { cidade: 'Cruz Alta', uf: 'RS', lat: 1, lng: 1 } };
const baseRegistros = {
  viagemId: 'v1_1', itemFrotaId: 'v1', veiculoSnapshot: { categoria: 'PLACA', identificador: 'AAA-1B11', nome: 'CAMINHAO' },
  saida: { t: T0, km: 1000 }, chegada: { t: T0 + 5 * H, km: 1100 },
  motorista: { uid: 'u1', nome: 'Fulano' }, programacaoDaVisita: prog, kmPainel: (_t, km) => (km == null ? null : km + 402000), obras: obrasA1, atividades: [], agora: T0 + 6 * H,
};

test('registros: pronta grava Saída e Chegada; a Chegada espera 30 min', () => {
  const r = d.registrosDaViagem(baseRegistros);
  assert.equal(r.saida.estado, 'rastreador');
  assert.equal(r.chegada.estado, 'rastreador');
  assert.equal(r.gravar.length, 2);
  const [saida, chegada] = r.gravar.map((g) => g.campos);
  assert.equal(r.gravar[0].id, 'saida - 2026-11-10 07-00-00 - AAA-1B11');
  assert.deepEqual([saida.km, saida.destino, saida.local, saida.motivo, saida.id_obra, saida.origem, saida.rastreadorViagemId], [403000, 'Cruz Alta - RS', 'Cruz Alta - RS', 'Transporte de Material', 'o1', 'rastreador', 'v1_1']);
  assert.deepEqual(saida.id_obra_snap, { codObra: 7, siglaObra: 'X1', nomeObra: 'Obra X', local: 'Ijuí - RS' });
  assert.deepEqual(saida.criadoPor, { uid: null, nome: 'Rastreador' });
  assert.deepEqual([chegada.km, chegada.destino, chegada.motivo, chegada.id_obra], [403100, 'Palmeira das Missões - RS', 'Volta a Fábrica', d.OBRA_FABRICA_ID]);
  const cedo = d.registrosDaViagem({ ...baseRegistros, agora: T0 + 5 * H + 10 * 60e3 });
  assert.equal(cedo.chegada.estado, 'aguardando');
  assert.equal(cedo.gravar.length, 1);
});

test('registros: sem obra confirmada, motorista ou calibração fica a completar; a Chegada espera a Saída', () => {
  const r = d.registrosDaViagem({ ...baseRegistros, programacaoDaVisita: null, motorista: null, kmPainel: () => null });
  assert.equal(r.saida.estado, 'pendente');
  assert.deepEqual(r.saida.faltam, ['motorista', 'obra', 'destino', 'motivo', 'km']);
  assert.deepEqual(r.chegada.faltam, ['saida', 'motorista', 'km']);
  assert.equal(r.gravar.length, 0);
});

test('registros: o do App a até 60 min vale e empresta o motorista à Chegada; o do rastreador não grava de novo', () => {
  const app = { id: 'saida - app', tipo: 'saida', t: T0 + 20 * 60e3, itemFrotaId: 'v1', motorista: { uid: 'u2', nome: 'Beltrano' }, rastreadorViagemId: null };
  const r = d.registrosDaViagem({ ...baseRegistros, motorista: null, programacaoDaVisita: null, atividades: [app] });
  assert.equal(r.saida.estado, 'app');
  assert.equal(r.saida.atividadeId, 'saida - app');
  assert.equal(r.chegada.estado, 'rastreador');
  assert.deepEqual(r.gravar.map((g) => g.campos.motorista), [{ uid: 'u2', nome: 'Beltrano' }]);
  const longe = d.registrosDaViagem({ ...baseRegistros, atividades: [{ ...app, t: T0 + 2 * H }] });
  assert.equal(longe.saida.estado, 'rastreador');
  const ja = d.registrosDaViagem({ ...baseRegistros, atividades: [{ ...app, id: 'x', rastreadorViagemId: 'v1_1' }, { ...app, id: 'y', tipo: 'chegada', t: T0 + 5 * H, rastreadorViagemId: 'v1_1' }] });
  assert.equal(ja.gravar.length, 0);
  assert.deepEqual([ja.saida.atividadeId, ja.chegada.atividadeId], ['x', 'y']);
});

// ---- Volta de 2026-11-24 (rodadas enxutas) ----
test('bordas: a mesma saída é substituída (viagem aberta que fechou) e as de mais de 16 dias saem', () => {
  const agora = T0 + 20 * 864e5;
  const velha = { saida: { t: T0, km: 1 }, chegada: { t: T0 + 3600e3, km: 2 } };
  const aberta = { saida: { t: agora - 864e5, km: 10 }, chegada: null };
  const fechada = { ...aberta, chegada: { t: agora - 864e5 + 7200e3, km: 50 } };
  assert.deepEqual(d.juntarBordas([velha, aberta], [fechada], agora), [fechada]);
  assert.deepEqual(d.bordaDaViagem({ saida: { t: 1, lat: 0, lng: 0, km: 10.6 }, chegada: null }), { saida: { t: 1, km: 11 }, chegada: null });
});

test('dias: soma e subtrai sem fuso', () => {
  assert.equal(d.somaDias('2026-11-24', -14), '2026-11-10');
  assert.equal(d.somaDias('2026-12-31', 1), '2027-01-01');
});

// ---- Fase B: Completar (2026-11-30) ----
const viagemPendente = {
  item_frota_id: 'v1', item_frota_snapshot: { categoria: 'PLACA', identificador: 'AAA-1B11', nome: 'CAMINHAO' },
  saida: { data: new Date(T0) }, chegada: { data: new Date(T0 + 5 * H) },
  registros: { saida: { estado: 'pendente', faltam: ['obra'] }, chegada: { estado: 'pendente', faltam: ['saida'] } },
};
const entradaOk = { viagemId: 'v1_1', saida: { motoristaUid: 'u1', obraId: 'o1', destino: ' Cruz Alta - RS ', motivo: 'Entrega', km: 403000 }, chegada: { motoristaUid: 'u1', km: 403100 } };
const pessoas = new Map([['u1', 'Fulano']]);
const eu = { uid: 'mec', nome: 'Mecânico' };

test('completar: valida a entrada da tela', () => {
  const e = d.entradaCompletar(entradaOk);
  assert.equal(e.saida.destino, 'Cruz Alta - RS');
  assert.equal(d.entradaCompletar({ ...entradaOk, viagemId: 'a/b' }), 'Viagem inválida.');
  assert.match(d.entradaCompletar({ ...entradaOk, saida: { ...entradaOk.saida, obraId: d.OBRA_FABRICA_ID } }), /obra/);
  assert.match(d.entradaCompletar({ ...entradaOk, saida: { ...entradaOk.saida, motivo: 'ok' } }), /motivo/);
  assert.match(d.entradaCompletar({ ...entradaOk, saida: { ...entradaOk.saida, km: 12.5 } }), /KM da Saída/);
  assert.match(d.entradaCompletar({ ...entradaOk, chegada: { motoristaUid: 'u1', km: 402999 } }), /menor/);
  assert.equal(d.entradaCompletar({ viagemId: 'v1_1' }), 'Nada para completar.');
});

test('completar: grava Saída e Chegada com quem completou e marca os registros', () => {
  const plano = d.planoCompletar({ viagemId: 'v1_1', viagem: viagemPendente, entrada: d.entradaCompletar(entradaOk), pessoas, obras: obrasA1, eu });
  assert.deepEqual(plano.gravar.map((g) => g.id), ['saida - 2026-11-10 07-00-00 - AAA-1B11', 'chegada - 2026-11-10 12-00-00 - AAA-1B11']);
  const [saida, chegada] = plano.gravar.map((g) => g.campos);
  assert.deepEqual([saida.km, saida.local, saida.motivo, saida.id_obra, saida.origem, saida.rastreadorViagemId], [403000, 'Cruz Alta - RS', 'Entrega', 'o1', 'rastreador', 'v1_1']);
  assert.deepEqual(saida.criadoPor, eu);
  assert.deepEqual(saida.motorista, { uid: 'u1', nome: 'Fulano' });
  assert.deepEqual([chegada.km, chegada.local, chegada.motivo, chegada.id_obra], [403100, 'Palmeira das Missões - RS', 'Volta a Fábrica', d.OBRA_FABRICA_ID]);
  assert.equal(plano.registros.saida.estado, 'rastreador');
  assert.deepEqual(plano.registros.chegada.completadoPor, eu);
});

test('completar: as duas pendentes vão juntas; só a Chegada, com a Saída registrada; nada pendente é erro', () => {
  const base = { viagemId: 'v1_1', pessoas, obras: obrasA1, eu };
  assert.match(d.planoCompletar({ ...base, viagem: viagemPendente, entrada: d.entradaCompletar({ ...entradaOk, chegada: null }) }).erro, /juntas/);
  const soChegada = { ...viagemPendente, registros: { saida: { estado: 'app' }, chegada: { estado: 'pendente' } } };
  const ok = d.planoCompletar({ ...base, viagem: soChegada, entrada: d.entradaCompletar({ ...entradaOk, saida: null }) });
  assert.deepEqual(ok.gravar.map((g) => g.campos.tipo), ['chegada']);
  const saidaEsperando = { ...viagemPendente, registros: { saida: { estado: 'aguardando' }, chegada: { estado: 'pendente' } } };
  assert.match(d.planoCompletar({ ...base, viagem: saidaEsperando, entrada: d.entradaCompletar({ ...entradaOk, saida: null }) }).erro, /Saída desta viagem/);
  const feita = { ...viagemPendente, registros: { saida: { estado: 'rastreador' }, chegada: { estado: 'app' } } };
  assert.match(d.planoCompletar({ ...base, viagem: feita, entrada: d.entradaCompletar(entradaOk) }).erro, /nada a completar/);
  assert.match(d.planoCompletar({ ...base, pessoas: new Map(), viagem: viagemPendente, entrada: d.entradaCompletar(entradaOk) }).erro, /Motorista/);
});

test('registros: a completada por uma pessoa conta como gravada, com o motorista dela, e a Chegada não espera mais a Saída', () => {
  const completada = { id: 'saida - x', tipo: 'saida', t: T0, itemFrotaId: 'v1', motorista: { uid: 'u3', nome: 'Ciclano' }, rastreadorViagemId: 'v1_1' };
  const r = d.registrosDaViagem({ ...baseRegistros, motorista: null, programacaoDaVisita: null, atividades: [completada] });
  assert.equal(r.saida.estado, 'rastreador');
  assert.deepEqual(r.saida.motorista, { uid: 'u3', nome: 'Ciclano' });
  assert.equal(r.chegada.estado, 'rastreador');
  assert.deepEqual(r.gravar.map((g) => g.campos.motorista), [{ uid: 'u3', nome: 'Ciclano' }]);
});

// ---- 2026-12-16: a base e a trava não expiram com a janela de 15 dias ----
test('calibração: as leituras guardadas de antes da janela seguem valendo (base e trava)', () => {
  const desde = T0 + 20 * H;
  const guardadas = [
    { id: 'velha1', fonte: 'atividade', t: T0, km: 1252066, kmRastreador: 1000 },
    { id: 'velha2', fonte: 'combustivel', t: T0 + 12 * H, km: 1253066, kmRastreador: 1100 },
  ];
  // Sem leitura nova: a base é a guardada (não some), e a trava armada por elas continua.
  const trava = d.calibrar([], viagensKm, guardadas, desde);
  assert.equal(trava.ajusteKm, null);
  assert.match(trava.motivo, /não acompanha/);
  const base = d.calibrar([], viagensKm, [{ id: 'b', fonte: 'atividade', t: T0, km: 403000, kmRastreador: 1000 }], desde);
  assert.equal(d.kmPainelNaHora(base, T0 + 30 * H, 1250), 403250);
  // Uma leitura nova certa ainda confere com a guardada errada: segue travado; duas novas certas soltam.
  const umaNova = d.calibrar([{ id: 'n1', fonte: 'atividade', t: T0 + 30 * H + 10 * 60e3, km: 125332 }], viagensKm, guardadas, desde);
  assert.equal(umaNova.ajusteKm, null);
  const viagens3 = [...viagensKm, { saida: { t: T0 + 48 * H, km: 1250 }, chegada: { t: T0 + 50 * H, km: 1300 } }];
  const duasNovas = d.calibrar([
    { id: 'n1', fonte: 'atividade', t: T0 + 30 * H + 10 * 60e3, km: 125332 },
    { id: 'n2', fonte: 'atividade', t: T0 + 50 * H + 10 * 60e3, km: 125382 },
  ], viagens3, guardadas, desde);
  assert.equal(duasNovas.ajusteKm, 124082);
  assert.equal(duasNovas.conferencia.razao, 1);
  // Dentro da janela, só vale o que foi lido agora (a guardada que sumiu do painel sai).
  const dentro = d.calibrar([], viagensKm, [{ id: 'x', fonte: 'atividade', t: desde + H, km: 5000, kmRastreador: 1000 }], desde);
  assert.equal(dentro.amostras.length, 0);
});

// ---- TEMPORÁRIO (2026-12-16): levantamento das máquinas com rastreador ----
test('rastreadores sem veículo: os da conta que não ligaram a nenhuma placa (nem como outro rastreador da placa)', () => {
  const ultimos = [
    { ras_vei_id: '1', ras_vei_placa: 'AAA1B11', ras_vei_veiculo: 'CAMINHAO' },
    { ras_vei_id: '2', ras_vei_placa: 'AAA1B11 -', ras_vei_veiculo: 'LOCALIZADOR' },
    { ras_vei_id: '3', ras_vei_placa: '', ras_vei_veiculo: 'ESCAVADEIRA KOMATSU', ras_eve_horimetro: '36000', ras_eve_hodometro: '5000', ras_eve_data_gps: '10/12/2026 13:00:00', ras_eve_latitude: '-27.57', ras_eve_longitude: '-54.66', ras_ras_data_ult_comunicacao: '10/12/2026 13:05:00' },
    { ras_vei_id: '4', ras_vei_placa: 'XYZ', ras_vei_veiculo: 'GERADOR', ras_eve_horimetro: String(99999 * 3600) },
  ];
  const ligados = new Map([['v1', { veiculoId: '1', outros: ['2'] }]]);
  const lista = d.rastreadoresSemVeiculo(ultimos, ligados);
  assert.deepEqual(lista.map((r) => r.veiculoId), ['3', '4']);
  assert.deepEqual([lista[0].nome, lista[0].placa, lista[0].horimetroH, lista[0].hodometroKm], ['ESCAVADEIRA KOMATSU', null, 10, 5]);
  assert.equal(lista[0].ultimaComunicacao, Date.UTC(2026, 11, 10, 13, 5, 0));
  assert.deepEqual(lista[0].ultimoPonto, { t: Date.UTC(2026, 11, 10, 13, 0, 0), lat: -27.57, lng: -54.66 });
  assert.equal(lista[1].horimetroH, null);
});

test('viagem resumida (levantamento temporário das máquinas): só as paradas de 30 min ou mais, as 30 mais longas', () => {
  const v = { saida: { t: T0, lat: 1, lng: 2, km: null }, chegada: { t: T0 + 10 * H, lat: 1, lng: 2, km: null }, maisLongeM: 12345, atual: null,
    paradas: [{ inicio: T0 + H, fim: T0 + H + 20 * 60e3, lat: 3, lng: 4 }, { inicio: T0 + 2 * H, fim: T0 + 5 * H, lat: 5, lng: 6 }] };
  const r = d.viagemResumida(v);
  assert.equal(r.maisLongeKm, 12.3);
  assert.deepEqual(r.paradas, [{ inicio: T0 + 2 * H, fim: T0 + 5 * H, lat: 5, lng: 6 }]);
  assert.deepEqual(r.chegada, { t: T0 + 10 * H, lat: 1, lng: 2 });
});

test('eventos consolidados por dia (temporário): ligada = andando + ociosa, buraco vira sem sinal, km pelo hodômetro', () => {
  const ev = (m, ign, vel, hor, hod, lat = F.lat) => ({ ras_eve_data_gps: (() => { const s = new Date(T0 + m * 60e3).toISOString(); return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 19)}`; })(),
    ras_eve_latitude: String(lat), ras_eve_longitude: String(F.lng), ras_eve_ignicao: ign, ras_eve_velocidade: vel, ras_eve_horimetro: String(hor * 3600), ras_eve_hodometro: String(hod * 1000) });
  const pontos = [ev(0, 1, 0, 100, 5000), ev(10, 1, 20, 100.2, 5000), ev(20, 1, 0, 100.3, 5004), ev(30, 0, 0, 100.5, 5004), ev(130, 0, 0, 100.5, 5004)].map(d.pontoMaquina);
  assert.equal(pontos[0].ignicao, true);
  assert.equal(pontos[0].horimetroH, 100);
  const [dia] = d.consolidarPorDia(pontos);
  assert.equal(dia.dia, '2026-11-10');
  assert.deepEqual([dia.ligadaH, dia.andandoH, dia.ociosaH, dia.desligadaH, dia.semSinalH], [0.5, 0.2, 0.3, 0.3, 1.3]);
  assert.deepEqual([dia.km, dia.kmFonte, dia.horimetroIni, dia.horimetroFim, dia.pontos], [4, 'hodometro', 100, 100.5, 5]);
  assert.equal(d.pontoMaquina({ ...pontos[0], ras_eve_data_gps: 'x' }), null);
});
