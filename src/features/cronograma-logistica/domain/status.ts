/**
 * Etiquetas de status (como os rótulos de status do Friday): a lista é editável e fica em logistica-config/status.
 * A programação grava o `id` da etiqueta; '' é sem status. Valores de antes das etiquetas editáveis guardam o nome
 * (resolvido pelo nome) ou um texto livre (aparece em cinza até alguém escolher uma etiqueta).
 */
export interface EtiquetaStatus { id: string; nome: string; cor: string }

/** As do quadro logístico do Monday (nas cores suaves de 2026-12-02), enquanto ninguém salvou outra lista. */
export const ETIQUETAS_PADRAO: readonly EtiquetaStatus[] = [
  { id: '1', nome: 'Em viagem', cor: '#c99d5e' },
  { id: '2', nome: 'Ag. NF', cor: '#cc7e5c' },
  { id: '3', nome: 'Carregar', cor: '#658cc3' },
  { id: '4', nome: 'Finalizado', cor: '#69bf88' },
  { id: '5', nome: 'Trabalhando', cor: '#a8bd6b' },
  { id: '6', nome: 'Ag. Conf. Acesso', cor: '#c16782' },
  { id: '7', nome: 'Parado', cor: '#c9625e' },
  { id: '8', nome: 'Lançar item ERP', cor: '#c57363' },
  { id: '9', nome: 'AG. Produção', cor: '#6fb8a6' },
  { id: '10', nome: 'CANCELADO', cor: '#bd6b94' },
  { id: '11', nome: 'Ag. Conf. Cliente', cor: '#c9b85e' },
  { id: '12', nome: 'Carregando', cor: '#67b9c1' },
  { id: '13', nome: 'Em Manutenção', cor: '#8191a7' },
  { id: '14', nome: 'Ag. Lista de Materiais', cor: '#916dba' },
  { id: '15', nome: 'AJUSTE ADM', cor: '#ab72b6' },
];

export const MAX_ETIQUETAS = 40;
export const COR_SEM_STATUS = '#797e93';

/** Cores para escolher no editor: as suaves (2026-12-02, as das etiquetas em uso), depois as do Monday e as do Friday. */
export const CORES_ETIQUETA = [
  '#658cc3', '#67b9c1', '#c99d5e', '#69bf88', '#cc7e5c', '#c16782', '#c9b85e', '#916dba', '#69a2bf', '#6fb8a6',
  '#a8bd6b', '#c57363', '#ab72b6', '#c9625e', '#bd6b94', '#8191a7', '#89b474',
  '#fdbc64', '#ff7bd0', '#2b76e5', '#33d391', '#cab641', '#ff8b8b', '#e2445c', '#ff7f50', '#175a63', '#c4587a',
  '#ffcb00', '#2d9fd6', '#5c5c5c', '#a25ddc', '#b8a3f5', '#00a36c', '#fdab3d', '#579bfc', '#037f4c', '#9cd326',
  '#0086c0', '#66ccff', '#bb3354', '#ff158a', '#784bd1', '#7f5347', '#c4c4c4', '#333333',
];

/** Texto escuro sobre fundo claro (o mesmo critério do Friday). */
export function textoEscuro(cor: string): boolean {
  const hex = cor.replace('#', '');
  if (hex.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 175;
}

export interface StatusExibido { nome: string; cor: string; etiqueta: EtiquetaStatus | null }

/** O que a célula mostra: a etiqueta pelo id, a de mesmo nome (valor de antes) ou o texto em cinza. */
export function statusExibido(valor: string, etiquetas: readonly EtiquetaStatus[]): StatusExibido {
  const etiqueta = etiquetas.find((item) => item.id === valor) ?? etiquetas.find((item) => valor !== '' && item.nome === valor) ?? null;
  return etiqueta ? { nome: etiqueta.nome, cor: etiqueta.cor, etiqueta } : { nome: valor, cor: COR_SEM_STATUS, etiqueta: null };
}

const normal = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase('pt-BR');

/** Mesmo nome de etiqueta, sem diferença de acento, maiúsculas e espaços nas pontas. */
export const mesmoNome = (a: string, b: string) => normal(a) === normal(b);

/** Status que encerram a programação: ela não continua nas semanas seguintes. */
export const STATUS_ENCERRADOS = ['Finalizado', 'CANCELADO'] as const;

export function statusEncerrado(valor: string, etiquetas: readonly EtiquetaStatus[]): boolean {
  const { nome } = statusExibido(valor, etiquetas);
  return STATUS_ENCERRADOS.some((encerrado) => mesmoNome(nome, encerrado));
}

export function novoIdEtiqueta(etiquetas: readonly EtiquetaStatus[]): string {
  return String(Math.max(0, ...etiquetas.map((item) => Number(item.id) || 0)) + 1);
}

/** Lista válida para gravar: nomes aparados e não vazios, sem repetir id nem nome. */
export function etiquetasLimpas(etiquetas: readonly EtiquetaStatus[]): EtiquetaStatus[] {
  const ids = new Set<string>();
  const nomes = new Set<string>();
  const limpas: EtiquetaStatus[] = [];
  for (const etiqueta of etiquetas) {
    const nome = etiqueta.nome.trim().slice(0, 60);
    const chave = nome.toLocaleLowerCase('pt-BR');
    if (!nome || ids.has(etiqueta.id) || nomes.has(chave)) continue;
    ids.add(etiqueta.id);
    nomes.add(chave);
    limpas.push({ id: etiqueta.id, nome, cor: etiqueta.cor });
  }
  return limpas.slice(0, MAX_ETIQUETAS);
}

/**
 * Ao salvar a lista, as programações acompanham: a que aponta para uma etiqueta excluída fica sem status, e a que
 * ainda guarda o nome de uma etiqueta (valor de antes) passa a guardar o id, para não se perder num renomear.
 */
export function statusAoSalvarEtiquetas(
  programacoes: readonly { id: string; status: string }[],
  antes: readonly EtiquetaStatus[],
  depois: readonly EtiquetaStatus[],
): { id: string; status: string }[] {
  const idsDepois = new Set(depois.map((etiqueta) => etiqueta.id));
  const mudancas: { id: string; status: string }[] = [];
  for (const programacao of programacoes) {
    if (!programacao.status) continue;
    const pelaId = antes.find((etiqueta) => etiqueta.id === programacao.status) ?? depois.find((etiqueta) => etiqueta.id === programacao.status);
    if (pelaId) {
      if (!idsDepois.has(pelaId.id)) mudancas.push({ id: programacao.id, status: '' });
      continue;
    }
    const peloNome = antes.find((etiqueta) => etiqueta.nome === programacao.status);
    if (peloNome) mudancas.push({ id: programacao.id, status: idsDepois.has(peloNome.id) ? peloNome.id : '' });
  }
  return mudancas;
}
