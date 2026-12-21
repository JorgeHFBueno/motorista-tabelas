// Regras puras dos avisos dos pedidos de compra (WEB /compras/pedidos, coleção compras-pedidos; sem Firebase; teste em
// test/comprasPedidoAvisos.test.mjs). Pedido de 2026-12-21:
// - pedido novo: aviso para quem edita a área Compras (`areas.compras == 'editar'`, ativo), menos quem pediu;
// - mudança de status: aviso para quem pediu, menos quando foi ele mesmo quem mudou.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/avisos.md e compras-pedidos.md.
import { createHash } from 'node:crypto';
import { areasDe } from './credenciais.js';

type AnyRecord = Record<string, any>;

export const ROTA_PEDIDOS = '/compras/pedidos';
export const LOCAL_PEDIDOS = 'Pedidos de compra';

const PRIORIDADES: Record<string, string> = { baixa: 'Baixa', normal: 'Normal', alta: 'Alta', urgente: 'Urgente' };
const STATUS: Record<string, string> = {
  aberto: 'voltou para Aberto', em_analise: 'está em análise', aprovado: 'foi aprovado', pedido: 'foi comprado',
  entregue: 'foi entregue', negado: 'foi negado',
};

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** 104 → "PC-0104" (o mesmo da tela). */
export const codigo = (numero: unknown) => `PC-${String(typeof numero === 'number' ? numero : '').padStart(4, '0')}`;

/** "2026-12-28" → "28/12". */
const dataBr = (v: unknown) => {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(texto(v));
  return m ? `${m[2]}/${m[1]}` : null;
};

/** "3 cx Cimento CP-II" (sem quantidade, só o item). */
function itemComQuantidade(p: AnyRecord) {
  const q = typeof p.quantidade === 'number' && Number.isFinite(p.quantidade) ? `${p.quantidade.toLocaleString('pt-BR')} ${texto(p.unidade) || 'un'} ` : '';
  return `${q}${texto(p.item) || 'Item sem nome'}`;
}

const solicitanteId = (p: AnyRecord | undefined) => texto(p?.solicitante?.id) || null;

/** Quem fez a última mudança: o `quem` do último evento do histórico (nome, como a tela grava). */
export function autorDaMudanca(p: AnyRecord): string {
  const h = Array.isArray(p.historico) ? p.historico : [];
  return texto(h[h.length - 1]?.quem);
}

/** O status mudou (criação e exclusão não contam). */
export const mudouStatus = (antes: AnyRecord | undefined, depois: AnyRecord | undefined) =>
  !!antes && !!depois && typeof depois.status === 'string' && antes.status !== depois.status && depois.status in STATUS;

/** Aviso do pedido novo, sem o criadoEm (hora do servidor, posta na gravação). */
export function avisoPedidoNovo(id: string, p: AnyRecord) {
  const prioridade = PRIORIDADES[texto(p.prioridadeSugerida)];
  const ate = dataBr(p.precisaAte);
  return {
    area: 'compras', tipo: 'pedido_compra_novo',
    titulo: `Novo pedido de compra ${codigo(p.numero)}`.slice(0, 200),
    mensagem: [itemComQuantidade(p), ate && `precisa até ${ate}`, prioridade && `prioridade sugerida ${prioridade.toLowerCase()}`]
      .filter(Boolean).join(' · ').slice(0, 300),
    rota: ROTA_PEDIDOS, local: LOCAL_PEDIDOS,
    deUid: solicitanteId(p), deNome: texto(p.solicitante?.nome) || null,
    origem: { colecao: 'compras-pedidos', id },
    lida: false,
  };
}

/** Quem recebe o pedido novo: todo funcionário ativo que edita a área Compras, menos quem pediu. */
export function destinatariosPedidoNovo(funcionarios: { id: string; data: AnyRecord | undefined }[], p: AnyRecord): string[] {
  const fora = new Set([solicitanteId(p), texto(p.criadoPor)].filter(Boolean));
  return funcionarios.filter(f => f.data?.ativo === true && areasDe(f.data).compras === 'editar' && !fora.has(f.id)).map(f => f.id);
}

/** Aviso da mudança de status para quem pediu, sem o criadoEm. */
export function avisoStatus(id: string, p: AnyRecord) {
  const prazo = (p.status === 'aprovado' || p.status === 'pedido') ? dataBr(p.prazoPrevisto) : null;
  const motivo = p.status === 'negado' ? texto(p.motivo) : '';
  const autor = autorDaMudanca(p);
  return {
    area: 'compras', tipo: 'pedido_compra_status',
    titulo: `Seu pedido ${codigo(p.numero)} ${STATUS[p.status]}`.slice(0, 200),
    mensagem: [itemComQuantidade(p), prazo && `prazo previsto ${prazo}`, motivo && `motivo: ${motivo}`].filter(Boolean).join(' · ').slice(0, 300),
    rota: ROTA_PEDIDOS, local: LOCAL_PEDIDOS,
    deNome: autor || null,
    origem: { colecao: 'compras-pedidos', id },
    lida: false,
  };
}

/** Quem recebe a mudança de status: quem pediu, se não foi ele que mudou (o histórico grava o nome). */
export function destinatarioStatus(p: AnyRecord): string | null {
  const uid = solicitanteId(p);
  if (!uid) return null;
  const autor = autorDaMudanca(p);
  return autor && normal(autor) === normal(texto(p.solicitante?.nome)) ? null : uid;
}

/** Id estável: o pedido novo, um por pedido e pessoa; o status, um por evento e pessoa (a nova tentativa não repete). */
export const idAvisoPedidoNovo = (pedidoId: string, uid: string) =>
  `pcn_${createHash('sha256').update(`${pedidoId}|${uid}`).digest('hex').slice(0, 28)}`;
export const idAvisoStatus = (eventoId: string, uid: string) =>
  `pcs_${createHash('sha256').update(`${eventoId}|${uid}`).digest('hex').slice(0, 28)}`;
