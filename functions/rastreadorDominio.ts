// Regras puras das viagens do rastreador (Fulltrack/Soluzion), sem Firebase; teste em test/rastreador.test.mjs.
// Uma viagem é a saída do raio da Fábrica até a volta. O motorista e a obra vêm do Cronograma Logístico.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/atividades-rastreador.md.

type AnyRecord = Record<string, any>;

/** Ponto "Fábrica" cadastrado na Fulltrack. */
export const FABRICA = { lat: -27.89404950766663, lng: -53.26996386051178 };
export const RAIO_FABRICA_M = 1000;
export const RAIO_OBRA_M = 600;
/** Viagem que não passou disto da Fábrica é volta no quarteirão ou ruído do GPS: não é gravada. */
export const DISTANCIA_MINIMA_M = 3000;
/** Parada: pontos a até 300 m do primeiro por 10 min ou mais, fora da Fábrica. */
export const RAIO_PARADA_M = 300;
export const PARADA_MINIMA_MIN = 10;
export const MAX_PARADAS = 60;
/** Antes disso, a saída é o primeiro ponto fora (o último dentro estava parado há muito tempo). */
const FOLGA_SAIDA_MIN = 10;
export const OBRA_FABRICA_ID = 'O4hkkxZX3LbeZyluMsrt';

export type Ponto = { t: number; lat: number; lng: number; km: number | null };
export type Parada = { inicio: number; fim: number; lat: number; lng: number };
export type ViagemAberta = {
  saida: Ponto;
  maisLongeM: number;
  paradas: Parada[];
  /** Parada em formação: âncora e último ponto perto dela. */
  atual: { inicio: number; fim: number; lat: number; lng: number } | null;
};
export type EstadoVeiculo = { ultimoT: number | null; ultimoDentro: Ponto | null; dentro: boolean | null; aberta: ViagemAberta | null };
export type ViagemFechada = ViagemAberta & { chegada: Ponto };

const rad = (x: number) => (x * Math.PI) / 180;
export function distancia(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** "22/11/2026 03:19:38" da Fulltrack está em UTC → milissegundos. */
export function dataFulltrack(texto: unknown): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(texto ?? '').trim());
  if (!m) return null;
  const t = Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]);
  return Number.isFinite(t) ? t : null;
}

/** Ponto de events/interval ou events/all; sem data ou coordenada, null. Hodômetro em metros → km; 0 → sem km. */
export function pontoFulltrack(e: AnyRecord): Ponto | null {
  const t = dataFulltrack(e.ras_eve_data_gps);
  const lat = Number(e.ras_eve_latitude), lng = Number(e.ras_eve_longitude);
  if (t == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) < 1 || Math.abs(lng) < 1 || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const metros = Number(e.ras_eve_hodometro);
  return { t, lat, lng, km: Number.isFinite(metros) && metros > 0 ? metros / 1000 : null };
}

/** Pontos em ordem de data, sem repetir a mesma data. */
export function ordenarPontos(pontos: Ponto[]) {
  const porT = new Map<number, Ponto>();
  for (const p of pontos) porT.set(p.t, p);
  return [...porT.values()].sort((a, b) => a.t - b.t);
}

const compacta = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Placa comparável: 7 primeiros caracteres, no padrão antigo (Mercosul IRO2B46 → IRO2146). Sem placa, null. */
export function chavePlaca(texto: unknown): string | null {
  const p = compacta(texto).slice(0, 7);
  if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(p)) return null;
  return /[A-J]/.test(p[4]) ? p.slice(0, 4) + 'ABCDEFGHIJ'.indexOf(p[4]) + p.slice(5) : p;
}

const ehLocalizador = (r: AnyRecord) => /LOCALIZADOR/i.test(String(r.ras_vei_veiculo ?? '')) || /\s-\s*\S{0,3}$|\s-$/.test(String(r.ras_vei_placa ?? ''));

/**
 * Rastreador de cada veículo com placa: liga pela placa (os textos da Fulltrack variam: "IRO 2B46 - ", "ITU1I21 ") e,
 * quando há mais de um (o principal e o "LOCALIZADOR"), prefere o que comunicou nos últimos 3 dias, depois o que não é
 * localizador (manda muito menos dados), depois o que tem hodômetro, depois o que comunicou por último.
 */
export function ligarRastreadores(ultimos: AnyRecord[], veiculos: { id: string; identificador: string }[], agora: number) {
  const porPlaca = new Map<string, AnyRecord[]>();
  for (const r of ultimos) {
    const k = chavePlaca(r.ras_vei_placa) ?? chavePlaca(r.ras_vei_veiculo);
    if (!k) continue;
    if (!porPlaca.has(k)) porPlaca.set(k, []);
    porPlaca.get(k)!.push(r);
  }
  const ligados = new Map<string, { veiculoId: string; placa: string; nome: string; ultimaComunicacao: number | null; outros: string[] }>();
  for (const v of veiculos) {
    const k = chavePlaca(v.identificador);
    const candidatos = k ? porPlaca.get(k) : undefined;
    if (!candidatos?.length) continue;
    const nota = (r: AnyRecord) => {
      const ult = dataFulltrack(r.ras_ras_data_ult_comunicacao) ?? 0;
      return [ult >= agora - 3 * 864e5 ? 1 : 0, ehLocalizador(r) ? 0 : 1, Number(r.ras_eve_hodometro) > 0 ? 1 : 0, ult];
    };
    const ordenados = [...candidatos].sort((a, b) => {
      const na = nota(a), nb = nota(b);
      for (let i = 0; i < na.length; i++) if (na[i] !== nb[i]) return nb[i] - na[i];
      return 0;
    });
    const r = ordenados[0];
    ligados.set(v.id, {
      veiculoId: String(r.ras_vei_id), placa: String(r.ras_vei_placa ?? '').trim(), nome: String(r.ras_vei_veiculo ?? '').trim(),
      ultimaComunicacao: dataFulltrack(r.ras_ras_data_ult_comunicacao), outros: ordenados.slice(1).map((x) => String(x.ras_vei_id)),
    });
  }
  return ligados;
}

export const estadoInicial = (): EstadoVeiculo => ({ ultimoT: null, ultimoDentro: null, dentro: null, aberta: null });

function fecharParada(v: ViagemAberta) {
  const a = v.atual;
  if (a && a.fim - a.inicio >= PARADA_MINIMA_MIN * 60e3) {
    v.paradas.push({ inicio: a.inicio, fim: a.fim, lat: a.lat, lng: a.lng });
    if (v.paradas.length > MAX_PARADAS) {
      // Fica a mais longa de todas e as mais recentes.
      const longa = v.paradas.reduce((m, p) => (p.fim - p.inicio > m.fim - m.inicio ? p : m));
      v.paradas = [longa, ...v.paradas.filter((p) => p !== longa).slice(-(MAX_PARADAS - 1))].sort((x, y) => x.inicio - y.inicio);
    }
  }
  v.atual = null;
}

/** Paradas da viagem, contando a que está em formação (aberta) quando já tem o tempo mínimo. */
export function paradasDaViagem(v: ViagemAberta): Parada[] {
  const a = v.atual;
  return a && a.fim - a.inicio >= PARADA_MINIMA_MIN * 60e3 ? [...v.paradas, { inicio: a.inicio, fim: a.fim, lat: a.lat, lng: a.lng }] : v.paradas;
}

/**
 * Passa os pontos novos (já ordenados, depois de `ultimoT`) pelo estado do veículo. Devolve o estado novo, as viagens
 * fechadas (voltou ao raio da Fábrica) e a aberta, se houver. Viagens que não passaram de DISTANCIA_MINIMA_M somem.
 */
export function processarPontos(estadoAntes: EstadoVeiculo, pontos: Ponto[]) {
  const e: EstadoVeiculo = JSON.parse(JSON.stringify(estadoAntes));
  const fechadas: ViagemFechada[] = [];
  for (const p of pontos) {
    if (e.ultimoT != null && p.t <= e.ultimoT) continue;
    const dentro = distancia(p, FABRICA) <= RAIO_FABRICA_M;
    if (dentro) {
      if (e.aberta) {
        fecharParada(e.aberta);
        if (e.aberta.maisLongeM > DISTANCIA_MINIMA_M) fechadas.push({ ...e.aberta, chegada: p });
        e.aberta = null;
      }
      e.ultimoDentro = p.km == null && e.ultimoDentro?.km != null ? { ...p, km: e.ultimoDentro.km } : p;
    } else {
      if (!e.aberta) {
        // Sem ponto dentro antes (primeira leitura já fora), a saída é este ponto; o último dentro parado há muito
        // tempo também dá lugar ao primeiro ponto fora, com o KM do último dentro.
        const ud = e.ultimoDentro;
        const saida = !ud ? p : p.t - ud.t <= FOLGA_SAIDA_MIN * 60e3 ? ud : { ...p, km: ud.km ?? p.km };
        e.aberta = { saida, maisLongeM: 0, paradas: [], atual: null };
      }
      const v = e.aberta;
      v.maisLongeM = Math.max(v.maisLongeM, distancia(p, FABRICA));
      if (v.atual && distancia(p, v.atual) <= RAIO_PARADA_M) v.atual.fim = p.t;
      else { fecharParada(v); v.atual = { inicio: p.t, fim: p.t, lat: p.lat, lng: p.lng }; }
    }
    e.dentro = dentro;
    e.ultimoT = p.t;
  }
  return { estado: e, fechadas, aberta: e.aberta && e.aberta.maisLongeM > DISTANCIA_MINIMA_M ? e.aberta : null };
}

/** Data civil de Brasília (UTC−3, sem horário de verão). */
export const diaBrasilia = (t: number) => new Date(t - 3 * 3600e3).toISOString().slice(0, 10);

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const veiculosDaProgramacao = (p: AnyRecord): AnyRecord[] => (Array.isArray(p.veiculos) ? p.veiculos : [p.veiculo]).filter((x) => x && typeof x === 'object');

/** Programações do Cronograma com o veículo cujo período (início a fim) cruza os dias da viagem. */
export function programacoesDaViagem(programacoes: AnyRecord[], itemFrotaId: string, saidaT: number, chegadaT: number | null, agora: number) {
  const de = diaBrasilia(saidaT), ate = diaBrasilia(chegadaT ?? agora);
  return programacoes.filter((p) => {
    const inicio = texto(p.inicio);
    if (!inicio) return false;
    const fim = texto(p.fim) || inicio;
    return inicio <= ate && fim >= de && veiculosDaProgramacao(p).some((x) => x.id === itemFrotaId);
  });
}

/** Onde a obra está: o Local da programação; sem ele, os LOTEs da obra com coordenada (obras-v2). A Fábrica não conta. */
export function alvosDaProgramacao(p: AnyRecord, obras: Map<string, AnyRecord>) {
  const obraId = texto(p.obra?.id);
  if (!obraId || obraId === OBRA_FABRICA_ID) return [];
  const local = p.local;
  if (local && Number.isFinite(local.lat) && Number.isFinite(local.lng)) {
    return [{ nome: [texto(local.cidade), texto(local.uf)].filter(Boolean).join(' - ') || 'Local da programação', lat: local.lat, lng: local.lng, origem: 'local' as const }];
  }
  const lotes = obras.get(obraId)?.lotes;
  return Object.values(lotes && typeof lotes === 'object' ? lotes : {})
    .filter((l: any) => Number.isFinite(l?.coordenada?.lat) && Number.isFinite(l?.coordenada?.lng))
    .map((l: any) => ({ nome: texto(l.nome) || 'LOTE', lat: l.coordenada.lat as number, lng: l.coordenada.lng as number, origem: 'lote' as const }));
}

/** Primeira e última parada a até RAIO_OBRA_M de algum ponto da obra. */
export function visitaObra(paradas: Parada[], alvos: ReturnType<typeof alvosDaProgramacao>) {
  const perto = paradas.map((p) => ({ p, alvo: alvos.find((a) => distancia(p, a) <= RAIO_OBRA_M) })).filter((x) => x.alvo);
  if (!perto.length) return null;
  const primeira = perto[0], ultima = perto[perto.length - 1];
  return { chegou: primeira.p.inicio, saiu: ultima.p.fim, nome: primeira.alvo!.nome, origem: primeira.alvo!.origem };
}

/** Motorista da programação em funcionarios: `{uid}` (linhas antigas) ou `{id}` do item do Friday (`fridayItemId`). */
export function motoristaDaProgramacao(p: AnyRecord, funcionarios: { uid: string; nome: string; fridayItemId: string | null }[]) {
  const m = p.motorista;
  if (!m || typeof m !== 'object') return null;
  const nome = texto(m.nome);
  const f = texto(m.uid) ? funcionarios.find((x) => x.uid === m.uid) : texto(m.id) ? funcionarios.find((x) => x.fridayItemId === String(m.id)) : undefined;
  if (f) return { uid: f.uid, nome: f.nome || nome };
  return nome ? { uid: null, nome } : null;
}

/** Campos do documento da viagem (sem as datas do servidor nem o motorista manual, que a gravação preserva). */
export function documentoViagem(args: {
  itemFrotaId: string; veiculo: AnyRecord; rastreador: { veiculoId: string; placa: string };
  viagem: ViagemAberta & { chegada?: Ponto | null };
  programacoes: AnyRecord[]; obras: Map<string, AnyRecord>; funcionarios: { uid: string; nome: string; fridayItemId: string | null }[];
  agora: number;
}) {
  const { viagem: v } = args;
  const chegada = v.chegada ?? null;
  const progs = programacoesDaViagem(args.programacoes, args.itemFrotaId, v.saida.t, chegada?.t ?? null, args.agora);
  const paradas = paradasDaViagem(v);
  let visita: (NonNullable<ReturnType<typeof visitaObra>> & { programacaoId: string }) | null = null;
  for (const p of progs) {
    const vis = visitaObra(paradas, alvosDaProgramacao(p, args.obras));
    if (vis && (!visita || vis.chegou < visita.chegou)) visita = { ...vis, programacaoId: String(p.id) };
  }
  const motoristas = progs.map((p) => motoristaDaProgramacao(p, args.funcionarios)).filter(Boolean) as { uid: string | null; nome: string }[];
  const unicos = [...new Map(motoristas.map((m) => [m.uid ?? `nome:${m.nome}`, m])).values()];
  const longa = paradas.length ? paradas.reduce((m, p) => (p.fim - p.inicio > m.fim - m.inicio ? p : m)) : null;
  const ponto = (p: Ponto) => ({ data: new Date(p.t), km: p.km == null ? null : Math.round(p.km), lat: p.lat, lng: p.lng });
  const ident = args.veiculo.identificacao ?? {};
  return {
    schemaVersion: 1,
    item_frota_id: args.itemFrotaId,
    item_frota_snapshot: { categoria: texto(ident.categoria) || 'PLACA', identificador: texto(ident.identificador), nome: texto(ident.nome) },
    rastreador: { fornecedor: 'fulltrack', veiculoId: args.rastreador.veiculoId, placa: args.rastreador.placa },
    situacao: chegada ? 'concluida' : 'em_andamento',
    saida: ponto(v.saida),
    chegada: chegada ? ponto(chegada) : null,
    kmRodado: chegada && v.saida.km != null && chegada.km != null ? Math.round(chegada.km - v.saida.km) : null,
    maisLongeKm: Math.round(v.maisLongeM / 100) / 10,
    paradas: paradas.map((p) => ({ inicio: new Date(p.inicio), fim: new Date(p.fim), lat: p.lat, lng: p.lng })),
    paradaMaisLonga: longa ? { inicio: new Date(longa.inicio), fim: new Date(longa.fim), minutos: Math.round((longa.fim - longa.inicio) / 60e3), lat: longa.lat, lng: longa.lng } : null,
    programacoes: progs.map((p) => ({ id: String(p.id), item: texto(p.item), obra: p.obra?.id ? { id: String(p.obra.id), nome: texto(p.obra.nome) } : null, motorista: texto(p.motorista?.nome) || null, inicio: texto(p.inicio), fim: texto(p.fim) || texto(p.inicio) })),
    visitaObra: visita ? { chegou: new Date(visita.chegou), saiu: new Date(visita.saiu), nome: visita.nome, origem: visita.origem, programacaoId: visita.programacaoId } : null,
    /** Motorista pela programação: um só; com mais de um (ou nenhum), fica para a atribuição manual. */
    motoristaProgramacao: unicos.length === 1 ? unicos[0] : null,
  };
}

/** Id estável da viagem: o veículo e o segundo da saída (reprocessar não duplica). */
export const idViagem = (itemFrotaId: string, saidaT: number) => `${itemFrotaId}_${Math.floor(saidaT / 1000)}`;

// ---- Fase A.1: KM calibrado e Saída/Chegada prontas em `atividades` (decisões do responsável de 2026-11-23) ----

/** Registro do App ou da WEB a até 60 min da saída/volta do rastreador é o mesmo: o rastreador não grava outro. */
export const JANELA_REGISTRO_MIN = 60;
/** O rastreador espera 30 min depois da saída/volta antes de gravar, para o registro do App chegar primeiro. */
export const ESPERA_GRAVAR_MIN = 30;
/**
 * KM do painel (decisão do responsável de 2026-11-30): o hodômetro da Fulltrack não foi acertado com o do veículo na
 * instalação, é só a soma do que o rastreador andou. O KM é o último KM informado (Saída/Chegada do App ou da WEB,
 * abastecimento) mais o que o rastreador andou desde então. Guardadas as 7 leituras mais recentes que dá para comparar.
 */
export const CALIBRACAO_AMOSTRAS = 7;
/** Trava: entre as duas leituras mais recentes com 20 km ou mais de rastreador, o painel tem de andar de 0,8 a 1,25 vez o rastreador. */
export const CONFERENCIA_MINIMA_KM = 20;
export const CONFERENCIA_RAZAO_MIN = 0.8;
export const CONFERENCIA_RAZAO_MAX = 1.25;
/** Leituras do painel e viagens usadas na calibração, e janela das viagens conferidas a cada execução. */
export const CALIBRACAO_DIAS = 15;
export const LOCAL_PADRAO_CHEGADA = 'Palmeira das Missões - RS';
export const MOTIVO_CHEGADA = 'Volta a Fábrica';
export const CRIADO_POR_RASTREADOR = { uid: null, nome: 'Rastreador' };

export type LeituraPainel = { id: string; fonte: 'atividade' | 'combustivel'; t: number; km: number };
export type ViagemKm = { saida: { t: number; km: number | null }; chegada: { t: number; km: number | null } | null };
type Borda = { t: number; km: number | null; tipo: 'saida' | 'chegada' };

/**
 * Hodômetro do rastreador na hora de uma leitura do painel: o da saída ou volta mais próxima, quando a leitura está a
 * até 60 min dela ou quando o veículo estava parado na Fábrica entre duas viagens (a volta e a saída seguinte com o
 * mesmo hodômetro). No meio de uma viagem, null: não dá para saber quanto ele já tinha andado.
 */
export function kmRastreadorNaHora(t: number, viagens: ViagemKm[]): number | null {
  const bordas: Borda[] = viagens
    .flatMap((v) => [{ t: v.saida.t, km: v.saida.km, tipo: 'saida' as const }, ...(v.chegada ? [{ t: v.chegada.t, km: v.chegada.km, tipo: 'chegada' as const }] : [])])
    .sort((a, b) => a.t - b.t);
  let antes: Borda | undefined, depois: Borda | undefined;
  for (const b of bordas) { if (b.t <= t) antes = b; else { depois = b; break; } }
  const perto = [antes, depois].filter((b): b is Borda => Boolean(b) && b!.km != null).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
  if (!perto) return null;
  if (Math.abs(perto.t - t) <= JANELA_REGISTRO_MIN * 60e3) return perto.km;
  const naFabrica = antes?.tipo === 'chegada' && depois?.tipo === 'saida' && antes.km != null && depois.km != null && Math.abs(depois.km - antes.km) <= 3;
  return naFabrica ? perto.km : null;
}

export type AmostraKm = { t: number; km: number; kmRastreador: number };
/** Leitura guardada no estado do veículo (`calibracao.amostras`), com o hodômetro já achado na hora dela. */
export type GuardadaKm = AmostraKm & { id: string; fonte: 'atividade' | 'combustivel' };

/**
 * Leituras do painel (Saída/Chegada do App e da WEB, completadas por uma pessoa, abastecimentos) com o hodômetro do
 * rastreador na mesma hora, as 7 mais recentes. `ajusteKm` é a diferença da mais recente (painel − rastreador), só
 * para mostrar; o KM de cada saída/volta sai de `kmPainelNaHora`. A trava confere as duas mais recentes com 20 km ou
 * mais de rastreador entre elas: o painel fora de 0,8 a 1,25 vez o rastreador (KM com a casa decimal, digitado errado)
 * deixa o veículo sem KM, a completar.
 */
export function calibrar(leituras: LeituraPainel[], viagens: ViagemKm[], guardadas: GuardadaKm[] = [], desde = -Infinity) {
  const novas = leituras
    .filter((l) => Number.isFinite(l.km) && l.km > 0)
    .flatMap((l) => {
      const kr = kmRastreadorNaHora(l.t, viagens);
      return kr == null ? [] : [{ ...l, kmRastreador: Math.round(kr), diferenca: Math.round(l.km - kr) }];
    });
  // As guardadas de antes da janela das leituras (15 dias) continuam valendo: o hodômetro é só um contador, então uma
  // base antiga segue certa, e a trava não solta só porque a leitura que a armou ficou velha (2026-12-16). Dentro da
  // janela, vale o que foi lido agora (a leitura corrigida ou apagada no painel muda aqui também).
  const antigas = guardadas
    .filter((g) => g.t < desde && Number.isFinite(g.km) && Number.isFinite(g.kmRastreador) && !novas.some((n) => n.id === g.id))
    .map((g) => ({ ...g, diferenca: Math.round(g.km - g.kmRastreador) }));
  const amostras = [...novas, ...antigas].sort((a, b) => b.t - a.t).slice(0, CALIBRACAO_AMOSTRAS);
  if (!amostras.length) return { ajusteKm: null, motivo: 'nenhum KM informado perto de uma saída ou volta', amostras, conferencia: null };
  const recente = amostras[0];
  const anterior = amostras.find((a) => recente.kmRastreador - a.kmRastreador >= CONFERENCIA_MINIMA_KM);
  const conferencia = anterior ? {
    de: anterior.t, ate: recente.t, kmPainel: recente.km - anterior.km, kmRastreador: recente.kmRastreador - anterior.kmRastreador,
    razao: Math.round(((recente.km - anterior.km) / (recente.kmRastreador - anterior.kmRastreador)) * 100) / 100,
  } : null;
  if (conferencia && (conferencia.razao < CONFERENCIA_RAZAO_MIN || conferencia.razao > CONFERENCIA_RAZAO_MAX)) {
    return { ajusteKm: null, motivo: `o KM do App não acompanha o rastreador: ${conferencia.kmPainel} km no painel contra ${conferencia.kmRastreador} km no rastreador`, amostras, conferencia };
  }
  return { ajusteKm: recente.diferenca, motivo: null, amostras, conferencia };
}

/**
 * KM do painel numa saída/volta: o último KM informado até a hora (ou até 60 min depois, o registro do App que chega
 * logo depois) mais o que o rastreador andou desde ele; sem leitura antes, a primeira depois menos o que andou até
 * ela. Sem calibração (sem leitura ou travado), null.
 */
export function kmPainelNaHora(cal: { ajusteKm: number | null; amostras: AmostraKm[] } | null, t: number, kmRastreador: number | null) {
  if (kmRastreador == null || !cal || cal.ajusteKm == null || !cal.amostras.length) return null;
  const ordem = [...cal.amostras].sort((a, b) => a.t - b.t);
  const base = ordem.filter((a) => a.t <= t + JANELA_REGISTRO_MIN * 60e3).pop() ?? ordem[0];
  return Math.round(base.km + (kmRastreador - base.kmRastreador));
}

export type Pessoa = { uid: string | null; nome: string };
export type AtividadeLida = { id: string; tipo: 'saida' | 'chegada'; t: number; itemFrotaId: string; motorista: Pessoa | null; rastreadorViagemId: string | null };
export type Falta = 'motorista' | 'obra' | 'destino' | 'motivo' | 'km' | 'saida';
export type Registro = {
  /** `app`: registrado pelo App/WEB; `rastreador`: gravado pelo rastreador; `aguardando`: menos de 30 min; `pendente`: a completar. */
  estado: 'app' | 'rastreador' | 'aguardando' | 'pendente';
  atividadeId: string | null;
  faltam: Falta[];
  km: number | null;
  motorista: Pessoa | null;
  obra: { id: string; nome: string } | null;
  destino: string | null;
  motivo: string | null;
};

/**
 * Registro do App/WEB do mesmo veículo e tipo, o mais perto da hora, a até 60 min. Um registro vale para uma viagem
 * só: se outra saída/volta do mesmo tipo do veículo (`outras`, as horas) está mais perto dele, não é desta.
 */
export function registroDoApp(atividades: AtividadeLida[], itemFrotaId: string, tipo: 'saida' | 'chegada', t: number, outras: number[] = []) {
  return atividades
    .filter((a) => !a.rastreadorViagemId && a.itemFrotaId === itemFrotaId && a.tipo === tipo && Math.abs(a.t - t) <= JANELA_REGISTRO_MIN * 60e3)
    .filter((a) => !outras.some((o) => o !== t && Math.abs(a.t - o) < Math.abs(a.t - t)))
    .sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0] ?? null;
}

/** Id como o do app (`<tipo> - yyyy-MM-dd HH-mm-ss - <identificador>`), na hora de Brasília. */
export function idAtividadeRastreador(tipo: 'saida' | 'chegada', identificador: string, t: number) {
  const s = new Date(t - 3 * 3600e3).toISOString();
  return `${tipo} - ${s.slice(0, 10)} ${s.slice(11, 19).replace(/:/g, '-')} - ${identificador}`;
}

const snapshotObra = (o: AnyRecord) => ({ codObra: o.codObra ?? null, siglaObra: texto(o.siglaObra), nomeObra: texto(o.nomeObra), local: typeof o.local === 'string' ? o.local : null });

/** Documento de `atividades` de uma Saída/Chegada da viagem, gravada pelo rastreador ou completada por uma pessoa (`criadoPor`). */
export function documentoAtividade(args: {
  tipo: 'saida' | 'chegada'; t: number; viagemId: string; itemFrotaId: string; veiculoSnapshot: { categoria: string; identificador: string; nome: string };
  destino: string | null; motivo: string | null; km: number | null; motorista: Pessoa | null; obraId: string; obra: AnyRecord; criadoPor: Pessoa;
}) {
  return {
    schemaVersion: 2, tipo: args.tipo, data: new Date(args.t), destino: args.destino, local: args.destino, km: args.km, motivo: args.motivo,
    motorista: args.motorista, criadoPor: args.criadoPor,
    item_frota_id: args.itemFrotaId, item_frota_snapshot: args.veiculoSnapshot,
    id_obra: args.obraId, id_obra_snap: snapshotObra(args.obra),
    origem: 'rastreador', rastreadorViagemId: args.viagemId,
  };
}

/**
 * Saída e Chegada da viagem em `atividades`: já registradas (App ou rastreador), aguardando os 30 min, prontas para
 * gravar ou a completar (com o que falta). A Saída fica pronta com motorista (ligado a um funcionário), obra
 * confirmada (o veículo parou a até 600 m dela), destino, motivo (o item da programação) e KM calibrado; a Chegada,
 * com a Saída registrada, motorista e KM calibrado (obra Fábrica, como no app).
 */
export function registrosDaViagem(args: {
  viagemId: string; itemFrotaId: string; veiculoSnapshot: { categoria: string; identificador: string; nome: string };
  saida: { t: number; km: number | null }; chegada: { t: number; km: number | null } | null;
  motorista: Pessoa | null; programacaoDaVisita: AnyRecord | null;
  /** KM do painel na hora pelo hodômetro do rastreador (`kmPainelNaHora`); null sem calibração. */
  kmPainel: (t: number, kmRastreador: number | null) => number | null;
  /** Horas das saídas e voltas do veículo (as guardadas no estado), para um registro do App valer para uma viagem só. */
  bordas?: { saida: number[]; chegada: number[] };
  obras: Map<string, AnyRecord>; atividades: AtividadeLida[]; agora: number;
}) {
  // O nome da obra é o `nomeObra`, como o snapshot mostra na aba Geral (o filtro Obra serve aos dois).
  const gravar: { id: string; campos: AnyRecord }[] = [];
  const documento = (tipo: 'saida' | 'chegada', t: number, r: Registro, obraId: string) => documentoAtividade({
    tipo, t, viagemId: args.viagemId, itemFrotaId: args.itemFrotaId, veiculoSnapshot: args.veiculoSnapshot,
    destino: r.destino, motivo: r.motivo, km: r.km, motorista: r.motorista, obraId, obra: args.obras.get(obraId)!, criadoPor: CRIADO_POR_RASTREADOR,
  });
  const decidir = (tipo: 'saida' | 'chegada', t: number, r: Omit<Registro, 'estado' | 'atividadeId'>, obraId: string | null): Registro => {
    // Gravada pelo rastreador ou completada por uma pessoa: o motorista é o do registro (o completado pode não estar na programação).
    const doRastreador = args.atividades.find((a) => a.rastreadorViagemId === args.viagemId && a.tipo === tipo);
    if (doRastreador) return { ...r, faltam: [], estado: 'rastreador', atividadeId: doRastreador.id, motorista: doRastreador.motorista ?? r.motorista };
    const app = registroDoApp(args.atividades, args.itemFrotaId, tipo, t, args.bordas?.[tipo]);
    if (app) return { ...r, faltam: [], estado: 'app', atividadeId: app.id, motorista: app.motorista };
    if (args.agora - t < ESPERA_GRAVAR_MIN * 60e3) return { ...r, estado: 'aguardando', atividadeId: null };
    if (r.faltam.length || !obraId) return { ...r, estado: 'pendente', atividadeId: null };
    const id = idAtividadeRastreador(tipo, args.veiculoSnapshot.identificador, t);
    const registro: Registro = { ...r, estado: 'rastreador', atividadeId: id };
    gravar.push({ id, campos: documento(tipo, t, registro, obraId) });
    return registro;
  };

  const motoristaOk = args.motorista?.uid ? args.motorista : null;
  const prog = args.programacaoDaVisita;
  const obraId = texto(prog?.obra?.id);
  const obra = obraId ? args.obras.get(obraId) : undefined;
  const local = prog?.local;
  const destino = [texto(local?.cidade), texto(local?.uf)].filter(Boolean).join(' - ') || (obra && typeof obra.local === 'string' ? obra.local.trim() : '');
  const motivo = texto(prog?.item);
  const kmSaida = args.kmPainel(args.saida.t, args.saida.km);
  const faltamSaida: Falta[] = [
    ...(!motoristaOk ? ['motorista' as const] : []),
    ...(!obra ? ['obra' as const] : []),
    ...(!destino ? ['destino' as const] : []),
    ...(motivo.length < 3 ? ['motivo' as const] : []),
    ...(kmSaida == null ? ['km' as const] : []),
  ];
  const saida = decidir('saida', args.saida.t, {
    faltam: faltamSaida, km: kmSaida, motorista: motoristaOk,
    obra: obra ? { id: obraId, nome: texto(obra.nomeObra) } : null, destino: destino || null, motivo: motivo || null,
  }, obra ? obraId : null);
  if (!args.chegada) return { saida, chegada: null, gravar };

  const fabrica = args.obras.get(OBRA_FABRICA_ID);
  const motoristaChegada = motoristaOk ?? (saida.motorista?.uid ? saida.motorista : null);
  const kmChegada = args.kmPainel(args.chegada.t, args.chegada.km);
  const faltamChegada: Falta[] = [
    ...(saida.estado === 'pendente' || saida.estado === 'aguardando' ? ['saida' as const] : []),
    ...(!motoristaChegada ? ['motorista' as const] : []),
    ...(!fabrica ? ['obra' as const] : []),
    ...(kmChegada == null ? ['km' as const] : []),
  ];
  const chegada = decidir('chegada', args.chegada.t, {
    faltam: faltamChegada, km: kmChegada, motorista: motoristaChegada,
    obra: fabrica ? { id: OBRA_FABRICA_ID, nome: texto(fabrica.nomeObra) } : null, destino: LOCAL_PADRAO_CHEGADA, motivo: MOTIVO_CHEGADA,
  }, fabrica ? OBRA_FABRICA_ID : null);
  return { saida, chegada, gravar };
}

// ---- Volta de 2026-11-24: duas rodadas por dia e o botão por placa, lendo pouco do Firestore ----

/** Viagens já gravadas que cada rodada reavalia (Cronograma editado, motorista atribuído, registro do App atrasado). */
export const REAVALIAR_DIAS = 2;
/** Programações lidas: as que começam até 14 dias antes da viagem mais antiga da rodada. */
export const PROGRAMACAO_ANTES_DIAS = 14;
/** Saídas e voltas guardadas no estado do veículo para a calibração (que usa 15 dias). */
export const BORDAS_DIAS = 16;

/** Dia `AAAA-MM-DD` somado de `n` dias. */
export const somaDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Saída e volta (com o hodômetro) das viagens, guardadas no estado do veículo: a mesma saída é substituída (a viagem aberta que fechou), e as de mais de 16 dias saem. */
export function juntarBordas(bordas: ViagemKm[], novas: ViagemKm[], agora: number): ViagemKm[] {
  const porSaida = new Map<number, ViagemKm>();
  for (const v of [...bordas, ...novas]) porSaida.set(v.saida.t, v);
  return [...porSaida.values()].filter((v) => v.saida.t >= agora - BORDAS_DIAS * 864e5).sort((a, b) => a.saida.t - b.saida.t);
}

/** Viagem → só a saída e a volta com o hodômetro (inteiro), como fica guardada. */
export const bordaDaViagem = (v: { saida: Ponto; chegada?: Ponto | null }): ViagemKm => ({
  saida: { t: v.saida.t, km: v.saida.km == null ? null : Math.round(v.saida.km) },
  chegada: v.chegada ? { t: v.chegada.t, km: v.chegada.km == null ? null : Math.round(v.chegada.km) } : null,
});

// ---- Fase B: o botão Completar (quem edita a Mecânica ou a Logística), 2026-11-30 ----

export type EntradaCompletar = {
  viagemId: string;
  saida: { motoristaUid: string; obraId: string; destino: string; motivo: string; km: number } | null;
  chegada: { motoristaUid: string; km: number } | null;
};

const ID_DOC = /^[\w-]{1,128}$/;
const kmValido = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 10_000_000 ? v : null);

/** O que a tela manda para completar uma viagem; texto do erro quando não serve. */
export function entradaCompletar(dados: unknown): EntradaCompletar | string {
  const d = (dados && typeof dados === 'object' ? dados : {}) as AnyRecord;
  if (typeof d.viagemId !== 'string' || !ID_DOC.test(d.viagemId)) return 'Viagem inválida.';
  let saida: EntradaCompletar['saida'] = null, chegada: EntradaCompletar['chegada'] = null;
  if (d.saida != null) {
    const s = d.saida as AnyRecord;
    const destino = texto(s.destino), motivo = texto(s.motivo), km = kmValido(s.km);
    if (typeof s.motoristaUid !== 'string' || !ID_DOC.test(s.motoristaUid)) return 'Escolha o motorista da Saída.';
    if (typeof s.obraId !== 'string' || !ID_DOC.test(s.obraId) || s.obraId === OBRA_FABRICA_ID) return 'Escolha a obra da Saída.';
    if (destino.length < 2 || destino.length > 120) return 'Informe o local da Saída.';
    if (motivo.length < 3 || motivo.length > 300) return 'Informe o motivo da Saída (3 letras ou mais).';
    if (km == null) return 'Informe o KM da Saída.';
    saida = { motoristaUid: s.motoristaUid, obraId: s.obraId, destino, motivo, km };
  }
  if (d.chegada != null) {
    const c = d.chegada as AnyRecord;
    const km = kmValido(c.km);
    if (typeof c.motoristaUid !== 'string' || !ID_DOC.test(c.motoristaUid)) return 'Escolha o motorista da Chegada.';
    if (km == null) return 'Informe o KM da Chegada.';
    chegada = { motoristaUid: c.motoristaUid, km };
  }
  if (!saida && !chegada) return 'Nada para completar.';
  if (saida && chegada && chegada.km < saida.km) return 'O KM da Chegada é menor que o da Saída.';
  return { viagemId: d.viagemId, saida, chegada };
}

const ms = (v: unknown) => (v instanceof Date ? v.getTime() : v && typeof (v as AnyRecord).toMillis === 'function' ? (v as AnyRecord).toMillis() as number : null);

/**
 * O que completar grava: as Saídas/Chegadas a completar da viagem, com o que a pessoa informou, em `atividades` (como as
 * gravadas pelo rastreador, com `criadoPor` = quem completou), e os registros da viagem. A Chegada a completar só vai
 * com a Saída já registrada ou completada junto; a pendente que ficar sem dados é erro (a tela manda as duas juntas).
 */
export function planoCompletar(args: {
  viagemId: string; viagem: AnyRecord; entrada: EntradaCompletar;
  pessoas: Map<string, string>; obras: Map<string, AnyRecord>; eu: { uid: string; nome: string };
}): { erro: string } | { gravar: { id: string; campos: AnyRecord }[]; registros: AnyRecord } {
  const { viagem: v, entrada: e } = args;
  const regs = (v.registros ?? {}) as AnyRecord;
  const saidaT = ms(v.saida?.data), chegadaT = ms(v.chegada?.data);
  const snapshot = v.item_frota_snapshot as { categoria: string; identificador: string; nome: string } | undefined;
  if (saidaT == null || !snapshot?.identificador || typeof v.item_frota_id !== 'string') return { erro: 'Viagem sem saída ou sem veículo.' };
  const pendente = { saida: regs.saida?.estado === 'pendente', chegada: regs.chegada?.estado === 'pendente' && chegadaT != null };
  if (!pendente.saida && !pendente.chegada) return { erro: 'Esta viagem já não tem nada a completar.' };
  if (pendente.saida !== Boolean(e.saida) || pendente.chegada !== Boolean(e.chegada)) {
    return { erro: pendente.saida && pendente.chegada ? 'Complete a Saída e a Chegada juntas.' : pendente.saida ? 'Só a Saída está a completar.' : 'Só a Chegada está a completar.' };
  }
  if (pendente.chegada && !pendente.saida && regs.saida?.estado !== 'app' && regs.saida?.estado !== 'rastreador') return { erro: 'A Saída desta viagem ainda não está registrada.' };
  const pessoa = (uid: string) => (args.pessoas.has(uid) ? { uid, nome: args.pessoas.get(uid)! } : null);
  const base = { viagemId: args.viagemId, itemFrotaId: v.item_frota_id as string, veiculoSnapshot: snapshot, criadoPor: args.eu };
  const gravar: { id: string; campos: AnyRecord }[] = [];
  const registros: AnyRecord = {};
  const completadoPor = { uid: args.eu.uid, nome: args.eu.nome };
  if (e.saida) {
    const motorista = pessoa(e.saida.motoristaUid), obra = args.obras.get(e.saida.obraId);
    if (!motorista) return { erro: 'Motorista da Saída não encontrado.' };
    if (!obra) return { erro: 'Obra da Saída não encontrada.' };
    const id = idAtividadeRastreador('saida', snapshot.identificador, saidaT);
    gravar.push({ id, campos: documentoAtividade({ ...base, tipo: 'saida', t: saidaT, destino: e.saida.destino, motivo: e.saida.motivo, km: e.saida.km, motorista, obraId: e.saida.obraId, obra }) });
    registros.saida = { estado: 'rastreador', atividadeId: id, faltam: [], km: e.saida.km, motorista, obra: { id: e.saida.obraId, nome: texto(obra.nomeObra) }, destino: e.saida.destino, motivo: e.saida.motivo, completadoPor };
  }
  if (e.chegada) {
    const motorista = pessoa(e.chegada.motoristaUid), fabrica = args.obras.get(OBRA_FABRICA_ID);
    if (!motorista) return { erro: 'Motorista da Chegada não encontrado.' };
    if (!fabrica) return { erro: 'A obra Fábrica não foi encontrada.' };
    const id = idAtividadeRastreador('chegada', snapshot.identificador, chegadaT!);
    gravar.push({ id, campos: documentoAtividade({ ...base, tipo: 'chegada', t: chegadaT!, destino: LOCAL_PADRAO_CHEGADA, motivo: MOTIVO_CHEGADA, km: e.chegada.km, motorista, obraId: OBRA_FABRICA_ID, obra: fabrica }) });
    registros.chegada = { estado: 'rastreador', atividadeId: id, faltam: [], km: e.chegada.km, motorista, obra: { id: OBRA_FABRICA_ID, nome: texto(fabrica.nomeObra) }, destino: LOCAL_PADRAO_CHEGADA, motivo: MOTIVO_CHEGADA, completadoPor };
  }
  return { gravar, registros };
}

// ---- TEMPORÁRIO (2026-12-16): levantamento das máquinas com rastreador. Marcado para possivelmente limpar depois. ----

/**
 * Rastreadores da conta que não ligaram a nenhum veículo `PLACA` (máquinas sem placa, se tiverem rastreador), da lista
 * do `events/all` que a rodada já lê. Só para o levantamento pedido pelo responsável em 2026-12-16: a rodada guarda
 * em `frota.rastreadoresSemVeiculo` e nada mais os usa. Horímetro em segundos na Fulltrack; 99.999 h ou mais é inválido.
 */
export function rastreadoresSemVeiculo(ultimos: AnyRecord[], ligados: Map<string, { veiculoId: string; outros: string[] }>) {
  const usados = new Set([...ligados.values()].flatMap((l) => [l.veiculoId, ...l.outros]));
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  return ultimos
    .filter((r) => r.ras_vei_id != null && !usados.has(String(r.ras_vei_id)))
    .map((r) => {
      const ponto = pontoFulltrack(r);
      const horimetro = num(r.ras_eve_horimetro);
      return {
        veiculoId: String(r.ras_vei_id),
        placa: texto(r.ras_vei_placa) || null,
        nome: texto(r.ras_vei_veiculo) || null,
        ultimaComunicacao: dataFulltrack(r.ras_ras_data_ult_comunicacao),
        ultimoPonto: ponto ? { t: ponto.t, lat: ponto.lat, lng: ponto.lng } : null,
        horimetroH: horimetro != null && horimetro > 0 && horimetro < 99999 * 3600 ? Math.round(horimetro / 360) / 10 : null,
        hodometroKm: ponto?.km == null ? null : Math.round(ponto.km),
      };
    })
    .sort((a, b) => String(a.nome ?? a.placa).localeCompare(String(b.nome ?? b.placa), 'pt-BR'));
}

/**
 * TEMPORÁRIO (2026-12-16): viagem de uma máquina com rastreador sem cadastro, resumida para o levantamento: saída,
 * volta, até onde foi e as paradas de 30 min ou mais (no máximo 30, as mais longas), para ver se esteve numa obra.
 */
export function viagemResumida(v: ViagemAberta & { chegada?: Ponto | null }) {
  const paradas = paradasDaViagem(v)
    .filter((p) => p.fim - p.inicio >= 30 * 60e3)
    .sort((a, b) => (b.fim - b.inicio) - (a.fim - a.inicio))
    .slice(0, 30)
    .sort((a, b) => a.inicio - b.inicio);
  return {
    saida: { t: v.saida.t, lat: v.saida.lat, lng: v.saida.lng },
    chegada: v.chegada ? { t: v.chegada.t, lat: v.chegada.lat, lng: v.chegada.lng } : null,
    maisLongeKm: Math.round(v.maisLongeM / 100) / 10,
    paradas: paradas.map((p) => ({ inicio: p.inicio, fim: p.fim, lat: p.lat, lng: p.lng })),
  };
}

/**
 * TEMPORÁRIO (2026-12-16): ponto do histórico de uma máquina com o que o "Eventos Consolidados" do painel usa: ignição,
 * velocidade, horímetro (segundos → horas; 99.999 h ou mais é inválido) e hodômetro (metros → km).
 */
export type PontoMaquina = { t: number; lat: number; lng: number; ignicao: boolean | null; velocidade: number; horimetroH: number | null; km: number | null };
export function pontoMaquina(e: AnyRecord): PontoMaquina | null {
  const p = pontoFulltrack(e);
  if (!p) return null;
  const ign = Number(e.ras_eve_ignicao), vel = Number(e.ras_eve_velocidade), hor = Number(e.ras_eve_horimetro);
  return {
    t: p.t, lat: p.lat, lng: p.lng, km: p.km,
    ignicao: Number.isFinite(ign) ? ign === 1 : null,
    velocidade: Number.isFinite(vel) && vel > 0 ? vel : 0,
    horimetroH: Number.isFinite(hor) && hor > 0 && hor < 99999 * 3600 ? hor / 3600 : null,
  };
}

/** Intervalo máximo entre dois pontos que conta como tempo contínuo; acima disso, o tempo vira "sem sinal". */
export const CONSOLIDADO_INTERVALO_MAX_MIN = 20;
/** Acima disso (km/h), a máquina está andando; abaixo, com a ignição ligada, está ociosa (motor ligado parada). */
export const CONSOLIDADO_ANDANDO_KMH = 3;

/**
 * TEMPORÁRIO (2026-12-16): eventos consolidados por dia (Brasília) de uma máquina, a partir dos pontos em ordem: horas
 * com a ignição ligada (andando e ociosa), km (pelo hodômetro do rastreador; sem ele, pela distância entre os pontos),
 * horímetro do primeiro e do último ponto do dia e o lugar onde ficou mais tempo (arredondado a ~100 m). Cada trecho
 * entre dois pontos vale o estado do primeiro, até 20 min; o que passa disso conta como sem sinal.
 */
export function consolidarPorDia(pontos: PontoMaquina[]) {
  type Dia = { dia: string; ligadaMin: number; andandoMin: number; ociosaMin: number; desligadaMin: number; semSinalMin: number;
    kmGps: number; kmIni: number | null; kmFim: number | null; horIni: number | null; horFim: number | null; pontos: number; lugares: Map<string, number> };
  const dias = new Map<string, Dia>();
  const dia = (t: number) => {
    const k = diaBrasilia(t);
    if (!dias.has(k)) dias.set(k, { dia: k, ligadaMin: 0, andandoMin: 0, ociosaMin: 0, desligadaMin: 0, semSinalMin: 0, kmGps: 0, kmIni: null, kmFim: null, horIni: null, horFim: null, pontos: 0, lugares: new Map() });
    return dias.get(k)!;
  };
  for (let i = 0; i < pontos.length; i++) {
    const a = pontos[i], d = dia(a.t);
    d.pontos += 1;
    if (a.km != null) { d.kmIni ??= a.km; d.kmFim = a.km; }
    if (a.horimetroH != null) { d.horIni ??= a.horimetroH; d.horFim = a.horimetroH; }
    const b = pontos[i + 1];
    if (!b) continue;
    const min = (b.t - a.t) / 60e3;
    const conta = Math.min(min, CONSOLIDADO_INTERVALO_MAX_MIN);
    d.semSinalMin += min - conta;
    if (a.ignicao) {
      d.ligadaMin += conta;
      if (a.velocidade > CONSOLIDADO_ANDANDO_KMH) d.andandoMin += conta; else d.ociosaMin += conta;
    } else d.desligadaMin += conta;
    const passo = distancia(a, b);
    if (passo < 50_000) d.kmGps += passo / 1000;
    const lugar = `${a.lat.toFixed(3)},${a.lng.toFixed(3)}`;
    d.lugares.set(lugar, (d.lugares.get(lugar) ?? 0) + conta);
  }
  const h = (m: number) => Math.round(m / 6) / 10;
  return [...dias.values()].sort((x, y) => x.dia.localeCompare(y.dia)).map((d) => {
    const [lugar, min] = [...d.lugares].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
    const kmHod = d.kmIni != null && d.kmFim != null && d.kmFim >= d.kmIni ? d.kmFim - d.kmIni : null;
    return {
      dia: d.dia, ligadaH: h(d.ligadaMin), andandoH: h(d.andandoMin), ociosaH: h(d.ociosaMin), desligadaH: h(d.desligadaMin), semSinalH: h(d.semSinalMin),
      km: Math.round((kmHod ?? d.kmGps) * 10) / 10, kmFonte: kmHod != null ? 'hodometro' : 'gps',
      horimetroIni: d.horIni == null ? null : Math.round(d.horIni * 10) / 10, horimetroFim: d.horFim == null ? null : Math.round(d.horFim * 10) / 10,
      pontos: d.pontos,
      lugar: lugar ? { lat: Number(lugar.split(',')[0]), lng: Number(lugar.split(',')[1]), h: h(min) } : null,
    };
  });
}
