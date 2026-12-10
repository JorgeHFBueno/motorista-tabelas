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

/**
 * Rótulo do PDF na tela (2026-12-10): o arquivo com o nome da chave de acesso da NF-e (44 dígitos; modelo 55 ou 65)
 * aparece como "NF 410", o número da nota (posições 26 a 34 da chave); outro nome aparece como veio.
 */
export function rotuloDaNota(nome: string): string {
  const chave = /^(\d{44})\.pdf$/i.exec(nome.trim())?.[1];
  if (!chave || !['55', '65'].includes(chave.slice(20, 22))) return nome;
  return `NF ${Number(chave.slice(25, 34))}`;
}
