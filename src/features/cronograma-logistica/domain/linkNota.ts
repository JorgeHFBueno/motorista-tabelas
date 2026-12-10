import type { NotaProgramacao } from './models';

// Link curto da nota (2026-12-10): /n/{programação}/{chave} no site da WEB; o Hosting repassa à Function
// logisticaNotaLink, que redireciona ao PDF. A chave é o número do envio no começo do nome do arquivo
// (logistica/notas/{programação}/{Date.now()}-{nome}), o mesmo cálculo da Function (functions/logisticaNotaLinkDominio.ts).

/** Número do envio no começo do nome do arquivo; null sem ele. */
export function chaveDaNota(caminho: string): string | null {
  return /\/(\d{1,20})-[^/]*$/.exec(caminho)?.[1] ?? null;
}

/** Domínio da WEB: o link curto sai nele também para quem abriu pelo endereço do Firebase (*.web.app, *.firebaseapp.com). */
export const SITE_DA_WEB = 'https://interno.ledurprefabricados.com.br';

const origemDoLink = (origem: string) => (/\.(web\.app|firebaseapp\.com)$/.test(new URL(origem).hostname) ? SITE_DA_WEB : origem);

/** Link curto da nota a partir do site `origem`; sem chave no nome do arquivo, o link do Storage. */
export function linkCurtoDaNota(origem: string, programacaoId: string, nota: Pick<NotaProgramacao, 'caminho' | 'url'>): string {
  const chave = chaveDaNota(nota.caminho);
  return chave ? `${origemDoLink(origem)}/n/${programacaoId}/${chave}` : nota.url;
}
