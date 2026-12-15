// Novidades da Home (patch notes): os commits do main viram itens curtos, lidos na hora do build (vite.config.ts,
// módulo virtual:novidades). Regras puras, sem Firebase; teste em tests/home-novidades.test.ts.
// O JS do site é público: só vai para ele a primeira frase de cada commit, sem hash, autor ou corpo.
import type { Area } from '../../services/areasWeb';

export type Novidade = {
  data: string; // AAAA-MM-DD do commit
  tipo: 'novo' | 'correcao' | 'melhoria';
  // Áreas do escopo; vazio = de uso geral (aparece para todos).
  areas: Area[];
  // Rótulo da etiqueta (o escopo do commit, legível).
  etiqueta: string;
  texto: string;
};

// Escopo do commit → área que precisa ver para ver a novidade. null = de uso geral. Escopo fora da lista (testes, dev,
// rules, firestore, api, custos e outros técnicos) não vira novidade.
const ESCOPOS: Record<string, { areas: Area[]; etiqueta: string } | null> = {
  friday: { areas: ['friday'], etiqueta: 'Friday' },
  'friday-cadastros': { areas: ['friday'], etiqueta: 'Friday' },
  'friday-api': { areas: ['friday'], etiqueta: 'Friday' },
  erp: { areas: ['erp'], etiqueta: 'ERP' },
  logistica: { areas: ['logistica'], etiqueta: 'Logística' },
  combustivel: { areas: ['logistica'], etiqueta: 'Logística' },
  rastreador: { areas: ['logistica'], etiqueta: 'Logística' },
  obras: { areas: ['engenharia'], etiqueta: 'Engenharia' },
  prefabricados: { areas: ['engenharia'], etiqueta: 'Engenharia' },
  plannix: { areas: ['engenharia'], etiqueta: 'Engenharia' },
  cronograma: { areas: ['engenharia', 'logistica'], etiqueta: 'Cronograma' },
  mecanica: { areas: ['mecanica'], etiqueta: 'Mecânica' },
  frota: { areas: ['mecanica'], etiqueta: 'Mecânica' },
  cadastros: { areas: ['cadastros'], etiqueta: 'Cadastros' },
  credenciais: { areas: ['cadastros'], etiqueta: 'Cadastros' },
  funcionarios: { areas: ['cadastros'], etiqueta: 'Cadastros' },
  portal: { areas: ['portal'], etiqueta: 'Portal do cliente' },
  comercial: { areas: ['comercial'], etiqueta: 'Comercial' },
  gestao: { areas: ['gestao'], etiqueta: 'Gestão' },
  faturamento: { areas: ['faturamento'], etiqueta: 'Faturamento' },
  compras: { areas: ['almoxarifado'], etiqueta: 'Compras' },
  resultado: { areas: ['resultado'], etiqueta: 'Resultado por obra' },
  dashboard: { areas: ['dashboard'], etiqueta: 'Dashboard financeiro' },
  almoxarifado: { areas: ['almoxarifado'], etiqueta: 'Almoxarifado' },
  escritorio: { areas: ['escritorio'], etiqueta: 'Escritório' },
  automacoes: { areas: ['automacoes'], etiqueta: 'Central dos robôs' },
  manuscript: { areas: ['manuscript'], etiqueta: 'The Manuscript' },
  // De uso geral: o que todos veem (Home, menu, cabeçalho, avisos, app instalado, login, Saída/Chegada do motorista).
  web: null, menu: null, nav: null, layout: null, cabecalho: null, home: null, avisos: null, pwa: null, auth: null,
  privacidade: null, motorista: null,
};

// Privacidade do Retr0 (2026-12-11, pedido do responsável): nada ligado à credencial retr0 vira novidade — a área DEV
// (/dev), o corvo (mascote, nos avisos e em 3D), a Central dos robôs Retro e qualquer commit que cite o Retr0. Os escopos
// dev, corvo, mascote e retr0 já ficam fora (não estão em ESCOPOS); aqui sai também o commit de escopo geral que fala
// deles no assunto, inteiro (não só na frase que iria para a tela).
export const LIGADO_AO_RETR0 = /\bretr[0o]\b|corvo|mascote|\/dev\b/i;

const TIPOS: Record<string, Novidade['tipo']> = { feat: 'novo', fix: 'correcao', perf: 'melhoria' };
const LIMITE = 180;

// "feat(erp): Exclusão de Baixas em demonstração — a FN_... ; ..." → "Exclusão de Baixas em demonstração".
export function resumir(texto: string): string {
  let primeira = texto.split(/ — | – |; /)[0].trim();
  // O corte caiu dentro de um parêntese ("menor (14 px; 13 no celular)"): fica só o que vem antes dele.
  const aberto = primeira.lastIndexOf('(');
  if (aberto > 0 && aberto > primeira.lastIndexOf(')')) primeira = primeira.slice(0, aberto).trim();
  primeira = primeira.replace(/[.:,]$/, '');
  const curta = primeira.length > LIMITE ? `${primeira.slice(0, LIMITE - 1).replace(/\s+\S*$/, '')}…` : primeira;
  return curta.charAt(0).toUpperCase() + curta.slice(1);
}

// Uma linha "AAAA-MM-DD<TAB>assunto" do git log → novidade, ou null (merge, docs, chore, escopo técnico ou desconhecido,
// ou ligado ao Retr0).
export function lerCommit(linha: string): Novidade | null {
  const [data, ...resto] = linha.split('\t');
  const m = /^(feat|fix|perf)\(([^)]+)\)!?:\s*(.+)$/.exec(resto.join('\t').trim());
  if (!m || !/^\d{4}-\d{2}-\d{2}/.test(data)) return null;
  if (LIGADO_AO_RETR0.test(m[3])) return null;
  const escopos = m[2].split(',').map((e) => e.trim().toLowerCase());
  if (escopos.some((e) => !(e in ESCOPOS))) return null;
  const mapeados = escopos.map((e) => ESCOPOS[e]);
  const geral = mapeados.some((x) => x === null);
  const areas = geral ? [] : [...new Set(mapeados.flatMap((x) => x!.areas))];
  const etiqueta = geral ? 'Geral' : [...new Set(mapeados.map((x) => x!.etiqueta))].join(' · ');
  const texto = resumir(m[3]);
  return texto ? { data: data.slice(0, 10), tipo: TIPOS[m[1]], areas, etiqueta, texto } : null;
}

export const lerCommits = (log: string, maximo = 150): Novidade[] =>
  log.split(/\r?\n/).map(lerCommit).filter((n): n is Novidade => n !== null).slice(0, maximo);

// As novidades que a pessoa vê: as de uso geral e as de alguma área que ela vê.
export const novidadesPara = (lista: Novidade[], ve: (area: Area) => boolean, quantas = 10) =>
  lista.filter((n) => !n.areas.length || n.areas.some(ve)).slice(0, quantas);
