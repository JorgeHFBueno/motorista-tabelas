// Regras puras da marcação por página (piloto de 2026-12-08; sem Firebase, teste em test/marcacoes.test.mjs): quem
// usa a WEB marca pessoas na página em que está, com um recado e, se quiser, o campo; cada marcado recebe o aviso no
// sino (e o push), que abre a página. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md e avisos.md.
import { createHash } from 'node:crypto';
import { areasDe, credenciaisDe } from './credenciais.js';

type AnyRecord = Record<string, any>;

/** Teto de pessoas numa marcação (o mesmo da WEB). */
export const MAX_PARA = 20;
export const MAX_MENSAGEM = 300;
export const MAX_TITULO = 120;
export const MAX_CAMPO = 100;
export const MAX_ROTA = 300;

/** Usa a WEB: ativo, com adm2 ou alguma área (motorista e frentista sozinhos ficam de fora). */
export function usaWeb(funcionario: AnyRecord | null | undefined): boolean {
  if (funcionario?.ativo !== true) return false;
  return credenciaisDe(funcionario.perfis).adm2 || Object.keys(areasDe(funcionario)).length > 0;
}

export const nomeDe = (funcionario: AnyRecord | null | undefined, uid: string) =>
  typeof funcionario?.nome === 'string' && funcionario.nome.trim() ? funcionario.nome.trim().replace(/\s+/g, ' ') : uid;

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** Rota da WEB: caminho interno (começa com uma barra só), sem o ?aviso= e o ?marcacao= de uma marcação anterior. */
export function rotaLimpa(v: unknown): string | null {
  if (typeof v !== 'string' || !v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /\s/.test(v)) return null;
  const [caminho, busca = ''] = v.split('#')[0].split('?');
  const params = new URLSearchParams(busca);
  params.delete('aviso');
  params.delete('marcacao');
  const resto = params.toString();
  const rota = resto ? `${caminho}?${resto}` : caminho;
  return rota.length <= MAX_ROTA ? rota : null;
}

export type PedidoDeMarcacao = { para: string[]; rota: string; titulo: string; campo: string | null; mensagem: string };

/** O pedido da tela, limpo; ou o motivo de recusa. */
export function lerPedido(data: unknown, autor: string): PedidoDeMarcacao | string {
  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const lista = Array.isArray(d.para) ? d.para : [];
  const para = [...new Set(lista.filter((u: unknown): u is string => typeof u === 'string' && u !== '' && !u.includes('/')))]
    .filter(u => u !== autor);
  if (!para.length) return 'Escolha ao menos uma pessoa.';
  if (para.length > MAX_PARA) return `Marque no máximo ${MAX_PARA} pessoas.`;
  const rota = rotaLimpa(d.rota);
  if (!rota) return 'Página inválida.';
  const mensagem = typeof d.mensagem === 'string' ? d.mensagem.trim() : '';
  if (!mensagem) return 'Escreva o recado.';
  if (mensagem.length > MAX_MENSAGEM) return `O recado tem no máximo ${MAX_MENSAGEM} caracteres.`;
  return {
    para, rota, mensagem,
    titulo: texto(d.titulo, MAX_TITULO) || 'uma página',
    campo: texto(d.campo, MAX_CAMPO) || null,
  };
}

/** A rota do aviso: a página marcada com ?marcacao=<id>, que conta a abertura quando a pessoa chega por ele. */
export function rotaDoAviso(rota: string, marcacaoId: string): string {
  return `${rota}${rota.includes('?') ? '&' : '?'}marcacao=${encodeURIComponent(marcacaoId)}`;
}

/** Aviso de marcação, sem o criadoEm (hora do servidor, posta na gravação). */
export function avisoDeMarcacao(a: { marcacaoId: string; pedido: PedidoDeMarcacao; deUid: string; deNome: string }) {
  const { pedido } = a;
  return {
    area: 'sistema', tipo: 'marcacao',
    titulo: `marcou você em ${pedido.titulo}`.slice(0, 200),
    mensagem: pedido.mensagem.slice(0, MAX_MENSAGEM),
    rota: rotaDoAviso(pedido.rota, a.marcacaoId),
    local: (pedido.campo ? `${pedido.titulo} · ${pedido.campo}` : pedido.titulo).slice(0, 200),
    deUid: a.deUid, deNome: a.deNome,
    origem: { colecao: 'marcacoes', id: a.marcacaoId },
    lida: false,
  };
}

/** Id estável por marcação e pessoa. */
export const idAvisoMarcacao = (marcacaoId: string, uid: string) =>
  `mpg_${createHash('sha256').update(`${marcacaoId}|${uid}`).digest('hex').slice(0, 28)}`;
