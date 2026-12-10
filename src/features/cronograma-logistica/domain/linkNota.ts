import type { NotaProgramacao } from './models';

// Link curto da nota (2026-12-10): /n/{programação}/{chave} no site da WEB; o Hosting repassa à Function
// logisticaNotaLink, que redireciona ao PDF. A chave é o número do envio no começo do nome do arquivo
// (logistica/notas/{programação}/{Date.now()}-{nome}), o mesmo cálculo da Function (functions/logisticaNotaLinkDominio.ts).

/** Número do envio no começo do nome do arquivo; null sem ele. */
export function chaveDaNota(caminho: string): string | null {
  return /\/(\d{1,20})-[^/]*$/.exec(caminho)?.[1] ?? null;
}

/** Link curto da nota no site `origem`; sem chave no nome do arquivo, o link do Storage. */
export function linkCurtoDaNota(origem: string, programacaoId: string, nota: Pick<NotaProgramacao, 'caminho' | 'url'>): string {
  const chave = chaveDaNota(nota.caminho);
  return chave ? `${origem}/n/${programacaoId}/${chave}` : nota.url;
}
