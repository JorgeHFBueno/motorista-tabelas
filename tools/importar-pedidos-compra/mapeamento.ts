// Importação do quadro de Compras do Friday (1793804120703975) para compras-pedidos (2026-12-16). Contrato: The Manuscript,
// 01_FIRESTORE/COLECOES/compras-pedidos.md (seção "Importação do Friday"). Só regras puras: importar.ts lê e grava.
//
// O quadro tem Pessoa (quem comprou e, quase sempre, quem pediu), Descrição (na prática, o fornecedor), Status e Prioridade.
// Quantidade, onde vai usar e a data de que precisa não existiam: ficam vazios e a tela os marca "A completar".
import type { Evento, Pedido, Prioridade, Status } from '../../src/features/compras/pedidos/pedidosCompra';

export type ItemFriday = {
  id: number; grupo_id: number; nome: string; valores?: string | Record<string, unknown> | null;
  criado_por?: string | null; criado_em?: string | null; atualizado_em?: string | null; arquivado_em?: string | null; excluido_em?: string | null;
};
export type GrupoFriday = { id: number; nome: string };
export type ColunaFriday = { id: number; titulo: string; tipo: string; config?: string | Record<string, unknown> | null };
export type AtualizacaoFriday = { item_id: number; usuario_id?: string | null; autor_monday?: string | null; texto?: string | null; criado_em?: string | null };

export type Entrada = {
  itens: ItemFriday[]; grupos: GrupoFriday[]; colunas: ColunaFriday[]; atualizacoes: AtualizacaoFriday[];
  /** Nome de cada funcionarios/{id} citado (pessoas, autores, menções). */
  nomes: Record<string, string>;
  /** Quem compra (o dono do quadro): não conta como quem pediu. */
  compradores: string[];
  /** Agora em Brasília (AAAA-MM-DDTHH:MM), para o evento da importação. */
  agora: string;
};

export type PedidoImportado = Omit<Pedido, 'id'>;

const json = (v: unknown): Record<string, unknown> => {
  if (v && typeof v === 'object') return v as Record<string, unknown>;
  if (typeof v === 'string' && v.trim()) { try { return JSON.parse(v) as Record<string, unknown>; } catch { return {}; } }
  return {};
};
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** 'AAAA-MM-DD HH:MM:SS' (hora de Brasília, como o Friday grava) → 'AAAA-MM-DDTHH:MM'. */
export function instanteFriday(v: unknown): string | null {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(v) : null;
  return m ? `${m[1]}T${m[2]}` : null;
}

/** O status do quadro (rótulo; sem rótulo, o grupo) no status do pedido. */
export function statusDoFriday(rotulo: string, grupo: string): Status {
  const de = (t: string): Status | null => {
    const s = semAcento(t);
    if (!s) return null;
    if (s.startsWith('finalizado') || s.startsWith('recebido')) return 'entregue';
    if (s.startsWith('aguard')) return 'pedido';
    if (s.startsWith('em cota') || s.includes('comprar')) return 'aprovado';
    if (s.startsWith('parado')) return 'em_analise';
    return null;
  };
  return de(rotulo) ?? de(grupo) ?? 'aberto';
}

/** Alta, Urgente, Média e Baixa do quadro; sem rótulo, null. */
export function prioridadeDoFriday(rotulo: string): Prioridade | null {
  const s = semAcento(rotulo);
  if (s === 'alta') return 'alta';
  if (s === 'urgente') return 'urgente';
  if (s === 'media') return 'normal';
  if (s === 'baixa') return 'baixa';
  return null;
}

/** A Descrição do quadro é o fornecedor, salvo quando só diz que falta cotar. */
export const fornecedorDoFriday = (descricao: string) => (/^(cotar|cota[cç][aã]o|em cota[cç][aã]o)$/i.test(descricao.trim()) ? '' : descricao.trim().slice(0, 120));

const comMencoes = (texto: string, nomes: Record<string, string>) => texto.replace(/@\{([^}]+)\}/g, (_m, id: string) => `@${nomes[id] ?? 'alguém'}`);

/**
 * Os pedidos do quadro, numerados de 1 pela ordem de criação. Fora: os da lixeira e as cópias "(cópia)" de um item que ainda
 * existe com o mesmo nome. Arquivados entram (são o histórico).
 */
export function mapearQuadro(e: Entrada): { pedidos: PedidoImportado[]; fora: { item: number; nome: string; motivo: string }[] } {
  const col = (titulo: string) => e.colunas.find((c) => semAcento(c.titulo) === titulo);
  const cPessoa = col('pessoa');
  const cDescricao = col('descricao');
  const cStatus = col('status');
  const cPrioridade = col('prioridade');
  const rotulos = (c?: ColunaFriday) => new Map(((json(c?.config).rotulos as { id: string; texto: string }[] | undefined) ?? []).map((r) => [String(r.id), r.texto ?? '']));
  const rStatus = rotulos(cStatus);
  const rPrioridade = rotulos(cPrioridade);
  const grupo = new Map(e.grupos.map((g) => [g.id, g.nome]));
  const nome = (id: string) => e.nomes[id] ?? id;

  const fora: { item: number; nome: string; motivo: string }[] = [];
  const vivos = e.itens.filter((i) => {
    if (i.excluido_em) { fora.push({ item: i.id, nome: i.nome, motivo: 'na lixeira do Friday' }); return false; }
    return true;
  });
  const nomesVivos = new Set(vivos.filter((i) => !/\(cópia\)\s*$/.test(i.nome)).map((i) => i.nome.trim()));
  const itens = vivos.filter((i) => {
    const original = i.nome.replace(/\s*\(cópia\)\s*$/, '').trim();
    if (original !== i.nome.trim() && nomesVivos.has(original)) { fora.push({ item: i.id, nome: i.nome, motivo: 'cópia de um item que existe' }); return false; }
    return true;
  });

  const quando = (i: ItemFriday) => instanteFriday(i.criado_em) ?? instanteFriday(i.atualizado_em) ?? '2026-01-01T00:00';
  itens.sort((a, b) => quando(a).localeCompare(quando(b)) || a.id - b.id);

  const pedidos = itens.map((i, n): PedidoImportado => {
    const v = json(i.valores);
    const pessoas = (cPessoa && Array.isArray(v[String(cPessoa.id)]) ? v[String(cPessoa.id)] as string[] : []).filter((p) => typeof p === 'string');
    const quemPediu = pessoas.find((p) => !e.compradores.includes(p)) ?? null;
    const descricao = cDescricao && typeof v[String(cDescricao.id)] === 'string' ? (v[String(cDescricao.id)] as string) : '';
    const rotuloStatus = cStatus ? rStatus.get(String(v[String(cStatus.id)] ?? '')) ?? '' : '';
    const rotuloPrioridade = cPrioridade ? rPrioridade.get(String(v[String(cPrioridade.id)] ?? '')) ?? '' : '';
    const nomeGrupo = grupo.get(i.grupo_id) ?? '';
    const prioridade = prioridadeDoFriday(rotuloPrioridade);
    const status = statusDoFriday(rotuloStatus, nomeGrupo);
    const criadoEm = quando(i);

    const historico: Evento[] = [{ em: criadoEm, quem: i.criado_por ? nome(i.criado_por) : 'Friday', texto: 'Aberto no quadro de Compras do Friday' }];
    e.atualizacoes
      .filter((a) => a.item_id === i.id && (a.texto ?? '').trim())
      .sort((a, b) => (a.criado_em ?? '').localeCompare(b.criado_em ?? ''))
      .forEach((a) => historico.push({
        em: instanteFriday(a.criado_em) ?? criadoEm,
        quem: a.usuario_id ? nome(a.usuario_id) : a.autor_monday || 'Friday',
        texto: `Comentário no Friday: ${comMencoes((a.texto ?? '').replace(/\uFEFF/g, '').trim(), e.nomes)}`.slice(0, 1500),
      }));
    historico.push({
      em: e.agora, quem: 'Importação do Friday',
      texto: `Importado do quadro de Compras: grupo "${nomeGrupo}", status "${rotuloStatus || 'sem status'}", prioridade "${rotuloPrioridade || 'sem prioridade'}"${i.arquivado_em ? ', arquivado' : ''}`,
    });

    return {
      numero: n + 1,
      item: i.nome.replace(/\s*\(cópia\)\s*$/, '').trim().slice(0, 200) || '(sem nome)',
      quantidade: null, unidade: '', detalhes: '', destino: '',
      fornecedor: fornecedorDoFriday(descricao),
      solicitante: quemPediu ? { id: quemPediu, nome: nome(quemPediu).slice(0, 120) } : null,
      criadoEm, criadoPor: i.criado_por ?? null,
      prioridadeSugerida: prioridade ?? 'normal', precisaAte: null, prioridade, prazoPrevisto: null,
      status, motivo: null, cotacao: null, historico,
      origem: { fridayItem: i.id, fridayGrupo: nomeGrupo, fridayStatus: rotuloStatus, arquivado: Boolean(i.arquivado_em) },
    };
  });
  return { pedidos, fora };
}
