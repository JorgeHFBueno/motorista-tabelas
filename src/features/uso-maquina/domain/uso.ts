// Uso de máquina (2026-12-09): o operador escolhe a máquina (`EXTRA`), informa o horímetro, a obra e o motivo, e o
// registro fica aberto ("em uso") até ele tocar em Parar e informar o horímetro final. Grava em `atividades` com
// `tipo: 'uso_maquina'`, no mesmo formato da Saída (motorista, criadoPor, item, obra, data), com o horímetro inteiro em
// `horimetro` (nunca em `km`, que é só de veículo) e a parada em `parada`. Contrato: The Manuscript,
// 01_FIRESTORE/COLECOES/atividades.md ("Uso de máquina").
import { obraSnapshot, type ItemFrotaV2, type ObraV2 } from '../../../utils/cadastrosV2';
import type { Pessoa } from '../../saida-chegada/domain/atividade';

export const TIPO_USO = 'uso_maquina';

/** Sugestões do Motivo; o texto livre continua aceito. */
export const MOTIVOS_USO = ['Carga e descarga', 'Montagem', 'Movimentação de peças', 'Terraplenagem', 'Limpeza', 'Uso Fábrica'];

export type InicioUso = {
  /** Id do documento, gerado no aparelho: reenviar não duplica. */
  id: string;
  itemFrotaId: string;
  itemFrotaSnapshot: { categoria: string; identificador: string; nome: string };
  horimetro: number;
  obraId: string;
  obraSnapshot: ReturnType<typeof obraSnapshot>;
  motivo: string;
  motorista: Pessoa;
  criadoPor: Pessoa;
  /** Hora do aparelho no início; vira o `data` do documento. */
  iniciadoEm: Date;
};

export type ParadaUso = { horimetro: number; por: Pessoa; paradoEm: Date };

/** Um uso deste aparelho com algo a enviar, ou aberto aqui (para aparecer "em uso" mesmo sem internet). */
export type UsoLocal = {
  inicio: InicioUso;
  parada: ParadaUso | null;
  /** O início já está no servidor: falta só a parada (ou nada, se ainda em uso). */
  inicioEnviado: boolean;
  tentativas: number;
  proximaTentativa: Date | null;
  ultimoErro: string | null;
};

/** Uso aberto que a tela mostra: do servidor (de qualquer operador) ou deste aparelho; `aguardandoEnvio`: o início ainda não foi. */
export type UsoAberto = { inicio: InicioUso; aguardandoEnvio: boolean };

const dois = (n: number) => String(n).padStart(2, '0');

/** `uso_maquina - yyyy-MM-dd HH-mm-ss - <identificador>`, como o da Saída. */
export function idUso(identificador: string, data: Date): string {
  const dia = `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
  return `${TIPO_USO} - ${dia} ${dois(data.getHours())}-${dois(data.getMinutes())}-${dois(data.getSeconds())} - ${identificador}`;
}

/** Máquina que pode ser usada: `EXTRA` ativa, com identificador. */
export const maquinaDeUso = (item: ItemFrotaV2) => item.categoria === 'EXTRA' && item.ativo && item.identificador.trim() !== '';

export function novoUso(dados: { maquina: ItemFrotaV2; horimetro: number; obra: ObraV2; motivo: string; operador: Pessoa; agora: Date }): UsoLocal {
  const { maquina } = dados;
  return {
    inicio: {
      id: idUso(maquina.identificador, dados.agora),
      itemFrotaId: maquina.id,
      itemFrotaSnapshot: { categoria: maquina.categoria, identificador: maquina.identificador, nome: maquina.nome },
      horimetro: dados.horimetro,
      obraId: dados.obra.id,
      obraSnapshot: obraSnapshot(dados.obra),
      motivo: dados.motivo.trim(),
      motorista: dados.operador,
      criadoPor: dados.operador,
      iniciadoEm: dados.agora,
    },
    parada: null,
    inicioEnviado: false,
    tentativas: 0,
    proximaTentativa: null,
    ultimoErro: null,
  };
}

/** Quem envia o que falta: quem parou (pode ser outro operador) ou quem começou. As Rules conferem essa pessoa. */
export const quemEnvia = (u: UsoLocal) => (u.parada ? u.parada.por.uid : u.inicio.criadoPor.uid);

/** Tem algo a enviar (o início, ou a parada de um já enviado). */
export const temEnvio = (u: UsoLocal) => !u.inicioEnviado || u.parada !== null;

const parada = <D, S>(p: ParadaUso, data: D, registradoEm: S) => ({
  data, horimetro: p.horimetro, por: { uid: p.por.uid, nome: p.por.nome }, registradoEm,
});

/** Documento de `atividades/{id}`; aberto e parado sem internet, já vai fechado. As datas vêm prontas do Firestore. */
export function documentoUso<D, S>(u: UsoLocal, dataDe: (d: Date) => D, registradoEm: S) {
  const i = u.inicio;
  const local = i.obraSnapshot.local ?? '';
  return {
    schemaVersion: 2,
    tipo: TIPO_USO,
    data: dataDe(i.iniciadoEm),
    registradoEm,
    destino: local,
    local,
    horimetro: i.horimetro,
    motivo: i.motivo,
    motorista: { uid: i.motorista.uid, nome: i.motorista.nome },
    criadoPor: { uid: i.criadoPor.uid, nome: i.criadoPor.nome },
    item_frota_id: i.itemFrotaId,
    item_frota_snapshot: i.itemFrotaSnapshot,
    id_obra: i.obraId,
    id_obra_snap: i.obraSnapshot,
    emUso: u.parada === null,
    parada: u.parada ? parada(u.parada, dataDe(u.parada.paradoEm), registradoEm) : null,
  };
}

/** A parada de um uso que já está no servidor: só `emUso` e `parada` mudam. */
export const atualizacaoParada = <D, S>(p: ParadaUso, dataDe: (d: Date) => D, registradoEm: S) => ({
  emUso: false,
  parada: parada(p, dataDe(p.paradoEm), registradoEm),
});

// ------------------------------------------------------------------ leitura

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const mapa = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const dataDe = (v: unknown): Date | null => {
  if (v instanceof Date) return v;
  const t = v as { toDate?: () => Date } | null;
  return t && typeof t.toDate === 'function' ? t.toDate() : null;
};
const pessoa = (v: unknown): Pessoa => ({ uid: texto(mapa(v).uid), nome: texto(mapa(v).nome) });

/** Uso lido de `atividades` (aberto), no formato do aparelho, para parar ou mostrar quem está usando. */
export function lerInicioUso(id: string, d: Record<string, unknown>): InicioUso | null {
  if (d.tipo !== TIPO_USO || typeof d.horimetro !== 'number') return null;
  const snap = mapa(d.item_frota_snapshot);
  const obra = mapa(d.id_obra_snap);
  return {
    id,
    itemFrotaId: texto(d.item_frota_id),
    itemFrotaSnapshot: { categoria: texto(snap.categoria) || 'EXTRA', identificador: texto(snap.identificador), nome: texto(snap.nome) },
    horimetro: Math.trunc(d.horimetro),
    obraId: texto(d.id_obra),
    obraSnapshot: {
      codObra: (obra.codObra as number | string) ?? '',
      siglaObra: texto(obra.siglaObra),
      nomeObra: texto(obra.nomeObra),
      local: typeof obra.local === 'string' ? obra.local : null,
    } as ReturnType<typeof obraSnapshot>,
    motivo: texto(d.motivo),
    motorista: pessoa(d.motorista),
    criadoPor: pessoa(d.criadoPor),
    iniciadoEm: dataDe(d.data) ?? new Date(0),
  };
}

/**
 * Usos em aberto para a tela: os do servidor e os deste aparelho. Um que este aparelho já parou (e ainda vai enviar)
 * sai da lista; um aberto aqui e ainda não enviado entra.
 */
export function usosAbertos(servidor: readonly InicioUso[], locais: readonly UsoLocal[]): UsoAberto[] {
  const paradosAqui = new Set(locais.filter((u) => u.parada).map((u) => u.inicio.id));
  const lista = new Map<string, UsoAberto>();
  for (const i of servidor) if (!paradosAqui.has(i.id)) lista.set(i.id, { inicio: i, aguardandoEnvio: false });
  for (const u of locais) if (!u.parada && !lista.has(u.inicio.id)) lista.set(u.inicio.id, { inicio: u.inicio, aguardandoEnvio: !u.inicioEnviado });
  return [...lista.values()].sort((a, b) => b.inicio.iniciadoEm.getTime() - a.inicio.iniciadoEm.getTime());
}

// ------------------------------------------------------------------ validação e tempo

/** Horímetro digitado: só dígitos, inteiro (sem casas decimais, como KM: 01_FIRESTORE/02_UNIDADES_E_CONVENCOES.md). */
export function lerHorimetro(texto: string): number | null {
  const t = texto.trim();
  return /^\d+$/.test(t) ? Number.parseInt(t, 10) : null;
}

/** Início: igual ou maior que o último do cadastro. */
export function validarHorimetroInicio(texto: string, ultimo: number | null): string | null {
  if (!texto.trim()) return 'Informe o horímetro.';
  const h = lerHorimetro(texto);
  if (h == null) return 'Use só números, sem pontos nem vírgulas.';
  if (ultimo != null && h < ultimo) return 'O horímetro deve ser maior ou igual ao último registrado.';
  return null;
}

/** Parada: igual ou maior que o do início. */
export function validarHorimetroFinal(texto: string, inicio: number): string | null {
  if (!texto.trim()) return 'Informe o horímetro final.';
  const h = lerHorimetro(texto);
  if (h == null) return 'Use só números, sem pontos nem vírgulas.';
  if (h < inicio) return `O horímetro final não pode ser menor que o do início (${inicio.toLocaleString('pt-BR')}).`;
  return null;
}

/** "2 h 35 min", "45 min", "menos de 1 min", pelo relógio (início e parada). */
export function tempoDeUso(inicio: Date, fim: Date): string {
  const minutos = Math.max(0, Math.floor((fim.getTime() - inicio.getTime()) / 60_000));
  if (minutos < 1) return 'menos de 1 min';
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** O horímetro da máquina só sobe (igual à Saída). */
export const deveAtualizarHorimetro = (atual: number | null, valor: number) => atual == null || valor > atual;
