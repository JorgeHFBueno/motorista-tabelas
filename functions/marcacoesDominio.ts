// Regras puras da marcação por página (piloto de 2026-12-08; sem Firebase, teste em test/marcacoes.test.mjs): quem
// usa a WEB marca pessoas na página em que está, com um recado e, se quiser, o campo; cada marcado recebe o aviso no
// sino (e o push), que abre a página. Desde a versão 2 (UpDog, 2026-12-08), a marcação é uma tarefa com conversa: os
// participantes respondem e marcam mais gente até quem a iniciou concluir; concluída, a conversa fecha.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md e avisos.md.
import { createHash } from 'node:crypto';
import { areasDe, credenciaisDe } from './credenciais.js';

type AnyRecord = Record<string, any>;

/** Teto de pessoas numa marcação (o mesmo da WEB). */
export const MAX_PARA = 20;
export const MAX_MENSAGEM = 300;
export const MAX_TITULO = 120;
export const MAX_CAMPO = 100;
export const MAX_ROTA = 300;
/** Teto de uma resposta na conversa. */
export const MAX_TEXTO = 1000;

/** Onde a pessoa estava: na WEB ou no app UpDog (separa os números do piloto). */
export type Via = 'web' | 'updog';
export const viaDe = (v: unknown): Via => (v === 'updog' ? 'updog' : 'web');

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

export type PedidoDeMarcacao = { para: string[]; rota: string; titulo: string; campo: string | null; mensagem: string; origem: Via };

const listaDeUids = (v: unknown, fora: string) =>
  [...new Set((Array.isArray(v) ? v : []).filter((u: unknown): u is string => typeof u === 'string' && u !== '' && !u.includes('/')))]
    .filter(u => u !== fora);

/** O pedido da tela, limpo; ou o motivo de recusa. */
export function lerPedido(data: unknown, autor: string): PedidoDeMarcacao | string {
  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const para = listaDeUids(d.para, autor);
  if (!para.length) return 'Escolha ao menos uma pessoa.';
  if (para.length > MAX_PARA) return `Marque no máximo ${MAX_PARA} pessoas.`;
  const origem = viaDe(d.origem);
  // No UpDog a tarefa pode nascer sem página: o aviso abre o Início, onde a conversa aparece.
  const rota = origem === 'updog' && (d.rota === undefined || d.rota === null || d.rota === '') ? '/' : rotaLimpa(d.rota);
  if (!rota) return 'Página inválida.';
  const mensagem = typeof d.mensagem === 'string' ? d.mensagem.trim() : '';
  if (!mensagem) return 'Escreva o recado.';
  if (mensagem.length > MAX_MENSAGEM) return `O recado tem no máximo ${MAX_MENSAGEM} caracteres.`;
  return {
    para, rota, mensagem, origem,
    titulo: texto(d.titulo, MAX_TITULO) || (origem === 'updog' && rota === '/' ? 'uma tarefa' : 'uma página'),
    campo: texto(d.campo, MAX_CAMPO) || null,
  };
}

/** A rota do aviso: a página marcada com ?marcacao=<id>, que conta a abertura quando a pessoa chega por ele. */
export function rotaDoAviso(rota: string, marcacaoId: string): string {
  return `${rota}${rota.includes('?') ? '&' : '?'}marcacao=${encodeURIComponent(marcacaoId)}`;
}

type Pagina = { rota: string; titulo: string; campo: string | null };

/** Aviso de marcação, sem o criadoEm (hora do servidor, posta na gravação). */
export function avisoDeMarcacao(a: { marcacaoId: string; pedido: Pagina & { mensagem: string }; deUid: string; deNome: string; titulo?: string }) {
  const { pedido } = a;
  return {
    area: 'sistema', tipo: 'marcacao',
    titulo: (a.titulo ?? `marcou você em ${pedido.titulo}`).slice(0, 200),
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

// ---------------------------------------------------------------- conversa (versão 2, UpDog)

export type PedidoDeResposta = { id: string; texto: string; marcar: string[]; via: Via };

/** { id, texto, marcar?, via? }: a resposta limpa; ou o motivo de recusa. */
export function lerResposta(data: unknown, autor: string): PedidoDeResposta | string {
  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const id = typeof d.id === 'string' ? d.id.trim() : '';
  if (!id || id.includes('/')) return 'Tarefa inválida.';
  const texto = typeof d.texto === 'string' ? d.texto.trim() : '';
  if (!texto) return 'Escreva a mensagem.';
  if (texto.length > MAX_TEXTO) return `A mensagem tem no máximo ${MAX_TEXTO} caracteres.`;
  const marcar = listaDeUids(d.marcar, autor);
  if (marcar.length > MAX_PARA) return `Marque no máximo ${MAX_PARA} pessoas.`;
  return { id, texto, marcar, via: viaDe(d.via) };
}

/** Quem está na conversa: quem iniciou, os marcados e quem entrou depois (a versão 1 não tinha a lista). */
export function participantesDe(m: AnyRecord): string[] {
  const todos = [m.deUid, ...(Array.isArray(m.para) ? m.para : []), ...(Array.isArray(m.participantes) ? m.participantes : [])];
  return [...new Set(todos.filter((u): u is string => typeof u === 'string' && u !== ''))];
}

/** Sem situação (versão 1) conta como aberta. */
export const estaAberta = (m: AnyRecord) => m.situacao !== 'concluida';

/** Id de um aviso da conversa: um por marcação, pessoa e acontecimento (mensagem ou conclusão). */
export const idAvisoConversa = (marcacaoId: string, uid: string, chave: string) =>
  `mpr_${createHash('sha256').update(`${marcacaoId}|${uid}|${chave}`).digest('hex').slice(0, 28)}`;

/** A página da marcação gravada (rota, título e campo), para os avisos da conversa. */
export function paginaDe(m: AnyRecord): Pagina {
  return {
    rota: typeof m.rota === 'string' && m.rota.startsWith('/') ? m.rota : '/',
    titulo: typeof m.titulo === 'string' && m.titulo ? m.titulo : 'uma página',
    campo: typeof m.campo === 'string' && m.campo ? m.campo : null,
  };
}

/** Aviso de uma resposta: para quem já está na conversa, "respondeu em"; para quem foi marcado agora, "marcou você em". */
export function avisoDeResposta(a: { marcacaoId: string; marcacao: AnyRecord; texto: string; deUid: string; deNome: string; novo: boolean }) {
  const pagina = paginaDe(a.marcacao);
  const titulo = a.novo ? `marcou você em ${pagina.titulo}` : `respondeu em ${pagina.titulo}`;
  return avisoDeMarcacao({ marcacaoId: a.marcacaoId, pedido: { ...pagina, mensagem: a.texto }, deUid: a.deUid, deNome: a.deNome, titulo });
}

/** Aviso de conclusão: a conversa fechou. */
export function avisoDeConclusao(a: { marcacaoId: string; marcacao: AnyRecord; deUid: string; deNome: string }) {
  const pagina = paginaDe(a.marcacao);
  const recado = typeof a.marcacao.mensagem === 'string' ? a.marcacao.mensagem : '';
  return avisoDeMarcacao({ marcacaoId: a.marcacaoId, pedido: { ...pagina, mensagem: recado }, deUid: a.deUid, deNome: a.deNome, titulo: `concluiu a tarefa de ${pagina.titulo}` });
}
