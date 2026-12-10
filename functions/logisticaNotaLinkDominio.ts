// Link curto da nota do CronoLog (Cronograma Logístico): /n/{programação}/{chave} no site da WEB leva ao PDF da nota.
// A chave é o número do envio no começo do nome do arquivo (logistica/notas/{programação}/{Date.now()}-{nome}), então
// cada link aponta sempre para o mesmo PDF. Contrato: The Manuscript, 03_APLICACAO_WEB/15_LOGISTICA.md.
type AnyRecord = Record<string, unknown>;

export interface NotaGravada { caminho: string; url: string }

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const CHAVE = /^\d{1,20}$/;

/** "/n/{programação}/{chave}" (com ou sem barra no fim); null fora disso. */
export function rotaDoLink(caminho: string): { id: string; chave: string } | null {
  const partes = caminho.replace(/^\/+|\/+$/g, '').split('/');
  if (partes.length !== 3 || partes[0] !== 'n') return null;
  const [, id, chave] = partes;
  return ID.test(id) && CHAVE.test(chave) ? { id, chave } : null;
}

/** Número do envio no começo do nome do arquivo; null sem ele. O mesmo cálculo da WEB (domain/linkNota.ts). */
export function chaveDaNota(caminho: string): string | null {
  return /\/(\d{1,20})-[^/]*$/.exec(caminho)?.[1] ?? null;
}

const notaDo = (valor: unknown): NotaGravada | null => {
  if (!valor || typeof valor !== 'object') return null;
  const { caminho, url } = valor as AnyRecord;
  return typeof caminho === 'string' && typeof url === 'string' ? { caminho, url } : null;
};

/**
 * URL do PDF da nota da chave, entre `notas` e o campo `nota` de antes (um PDF só). Só vale a nota da pasta da própria
 * programação com o link de download do Storage do projeto: o link curto nunca leva a outro endereço.
 */
export function urlDaNota(id: string, dados: AnyRecord, chave: string, bucket: string): string | null {
  const notas = [notaDo(dados.nota), ...(Array.isArray(dados.notas) ? dados.notas.map(notaDo) : [])];
  const nota = notas.find((item): item is NotaGravada => item !== null
    && item.caminho.startsWith(`logistica/notas/${id}/`)
    && item.url.startsWith(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o/`)
    && chaveDaNota(item.caminho) === chave);
  return nota?.url ?? null;
}
