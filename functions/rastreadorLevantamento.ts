// TEMPORÁRIO (2026-12-16) — levantamento das máquinas com rastreador sem cadastro, pedido pelo responsável para ver se
// alguma esteve na obra FREESHOP PORTO MAUÁ. Marcado para possivelmente limpar depois: apagar esta Function, o
// documento atividades-rastreador-veiculos/levantamento-maquinas e `viagemResumida`.
// Roda só quando disparada à mão (Cloud Scheduler "executar agora"); a agenda de 1º de janeiro não faz nada se o
// levantamento já foi feito. Lê o histórico, de 7 em 7 dias, dos rastreadores que a rodada
// guardou em frota.rastreadoresSemVeiculo (só as 5 máquinas), desde o início da obra (13/03/2026), e grava só o resumo das viagens. 1 leitura e 1 gravação.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as logger from 'firebase-functions/logger';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { VEICULOS, FROTA, chavesDaFulltrack, fulltrack, fulltrackApiKey, fulltrackSecretKey } from './rastreador.js';
import { consolidarPorDia, estadoInicial, ordenarPontos, pontoFulltrack, pontoMaquina, processarPontos, viagemResumida, type EstadoVeiculo, type PontoMaquina } from './rastreadorDominio.js';

const DOC = 'levantamento-maquinas';
/** Eventos consolidados por dia das máquinas (2026-12-16): desde que a Fulltrack guarda histórico (~17/09). */
const DOC_CONSOLIDADO = 'consolidado-maquinas';
const DESDE_CONSOLIDADO = Date.UTC(2026, 8, 14, 3, 0, 0);
/** Desde o início da obra FREESHOP PORTO MAUÁ (`dataInicial` 2026-03-13), pedido pelo responsável em 2026-12-16. */
const DESDE = Date.UTC(2026, 2, 13, 3, 0, 0);
/** Só as máquinas achadas em frota.rastreadoresSemVeiculo (o 9BM9515 - LOCALIZADOR não é máquina). */
const MAQUINAS = ['275756', '275770', '1556941', '1230477', '311019'];
const DIA = 864e5;

export const rastreadorLevantamentoMaquinas = onSchedule({
  schedule: '0 3 1 1 *', timeZone: 'America/Sao_Paulo', region: 'southamerica-east1', secrets: [fulltrackApiKey, fulltrackSecretKey],
  timeoutSeconds: 540, memory: '1GiB',
}, async () => {
  const ref = db.collection(VEICULOS).doc(DOC);
  const feito = await ref.get();
  const desdeFeito = feito.get('desde');
  const chaves = chavesDaFulltrack();
  if (!chaves) { logger.warn('rastreador:levantamento sem as chaves da Fulltrack'); return; }
  await consolidado(chaves);
  if (feito.exists && desdeFeito && desdeFeito.toMillis() <= DESDE) { logger.info('rastreador:levantamento já feito'); return; }
  const lista = ((await db.collection(VEICULOS).doc(FROTA).get()).get('rastreadoresSemVeiculo.lista') ?? []) as { veiculoId: string; nome: string | null; placa: string | null }[];
  const agora = Date.now();
  const fila = lista.filter((r) => MAQUINAS.includes(r.veiculoId));
  const resultado: Record<string, unknown>[] = [];
  const trabalhar = async () => {
    for (let r = fila.shift(); r; r = fila.shift()) {
      let estado: EstadoVeiculo = estadoInicial();
      const viagens: ReturnType<typeof viagemResumida>[] = [];
      let pontos = 0, chamadas = 0, janelasComErro = 0, erro: string | null = null, primeiroPonto: number | null = null;
      // De 7 em 7 dias (como a rodada); uma janela que falha (histórico antigo demais, por exemplo) não para as outras.
      for (let de = DESDE; de < agora; de += 7 * DIA) {
        try {
          const linhas = await fulltrack(`events/interval/id/${encodeURIComponent(r.veiculoId)}/begin/${Math.floor(de / 1000)}/end/${Math.floor(Math.min(de + 7 * DIA, agora) / 1000)}`, chaves);
          chamadas += 1;
          const ps = ordenarPontos(linhas.flatMap((l) => { const p = pontoFulltrack(l); return p ? [p] : []; }));
          pontos += ps.length;
          if (ps.length && primeiroPonto == null) primeiroPonto = ps[0].t;
          const { estado: novo, fechadas } = processarPontos(estado, ps);
          estado = novo;
          viagens.push(...fechadas.map(viagemResumida));
        } catch (e) {
          chamadas += 1;
          janelasComErro += 1;
          erro ??= String((e as Error)?.message ?? e).slice(0, 300);
        }
      }
      if (estado.aberta) viagens.push(viagemResumida(estado.aberta));
      resultado.push({
        veiculoId: r.veiculoId, nome: r.nome, placa: r.placa, chamadas, pontos, erro, janelasComErro, primeiroPonto,
        dentroDaFabricaAgora: estado.dentro, ultimoPonto: estado.ultimoT, viagens,
      });
    }
  };
  await Promise.all([trabalhar(), trabalhar(), trabalhar()]);
  await ref.set({
    temporario: true, motivo: 'levantamento das máquinas com rastreador (2026-12-16); possivelmente limpar depois',
    desde: new Date(DESDE), ate: new Date(agora), concluidoEm: FieldValue.serverTimestamp(), rastreadores: resultado,
  });
  logger.info('rastreador:levantamento', { rastreadores: resultado.length, chamadas: resultado.reduce((n, r) => n + Number(r.chamadas), 0), erros: resultado.filter((r) => r.erro).length });
});

/**
 * TEMPORÁRIO (2026-12-16): "Eventos Consolidados" das máquinas, pedido pela Logística: por máquina e por dia, horas com a
 * ignição ligada (andando e ociosa), km, horímetro e onde ficou mais tempo. As 5 máquinas sem cadastro e os rastreadores
 * do guindaste TRK-8I95. Grava atividades-rastreador-veiculos/consolidado-maquinas uma vez (não refaz se já existe).
 */
async function consolidado(chaves: NonNullable<ReturnType<typeof chavesDaFulltrack>>) {
  const ref = db.collection(VEICULOS).doc(DOC_CONSOLIDADO);
  if ((await ref.get()).exists) { logger.info('rastreador:consolidado já feito'); return; }
  const frota = await db.collection(VEICULOS).doc(FROTA).get();
  const semVeiculo = ((frota.get('rastreadoresSemVeiculo.lista') ?? []) as { veiculoId: string; nome: string | null }[]).filter((r) => MAQUINAS.includes(r.veiculoId));
  const guindaste = Object.values((frota.get('veiculos') ?? {}) as Record<string, { identificador?: string; nome?: string; rastreador?: { veiculoId: string; nome?: string; outros?: string[] } | null }>)
    .find((v) => v.identificador === 'TRK-8I95')?.rastreador;
  const fila = [
    ...semVeiculo.map((r) => ({ veiculoId: r.veiculoId, nome: r.nome ?? r.veiculoId })),
    ...(guindaste ? [guindaste.veiculoId, ...(guindaste.outros ?? [])].map((id, i) => ({ veiculoId: id, nome: `TRK-8I95 Guindaste${i ? ' (outro rastreador)' : ''}` })) : []),
  ];
  const agora = Date.now();
  const maquinas: Record<string, unknown>[] = [];
  const trabalhar = async () => {
    for (let r = fila.shift(); r; r = fila.shift()) {
      const pontos: PontoMaquina[] = [];
      let chamadas = 0, janelasComErro = 0, erro: string | null = null;
      for (let de = DESDE_CONSOLIDADO; de < agora; de += 7 * DIA) {
        try {
          const linhas = await fulltrack(`events/interval/id/${encodeURIComponent(r.veiculoId)}/begin/${Math.floor(de / 1000)}/end/${Math.floor(Math.min(de + 7 * DIA, agora) / 1000)}`, chaves);
          chamadas += 1;
          for (const l of linhas) { const p = pontoMaquina(l); if (p) pontos.push(p); }
        } catch (e) {
          chamadas += 1;
          janelasComErro += 1;
          erro ??= String((e as Error)?.message ?? e).slice(0, 300);
        }
      }
      const ordenados = [...new Map(pontos.map((p) => [p.t, p])).values()].sort((a, b) => a.t - b.t);
      maquinas.push({ veiculoId: r.veiculoId, nome: r.nome, chamadas, janelasComErro, erro, pontos: ordenados.length, dias: consolidarPorDia(ordenados) });
    }
  };
  await Promise.all([trabalhar(), trabalhar(), trabalhar()]);
  await ref.set({
    temporario: true, motivo: 'eventos consolidados das máquinas (2026-12-16); possivelmente limpar depois',
    desde: new Date(DESDE_CONSOLIDADO), ate: new Date(agora), concluidoEm: FieldValue.serverTimestamp(), maquinas,
  });
  logger.info('rastreador:consolidado', { maquinas: maquinas.length, chamadas: maquinas.reduce((n, m) => n + Number(m.chamadas), 0) });
}
