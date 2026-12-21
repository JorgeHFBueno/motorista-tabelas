// Compras › Pedidos de compra (/compras/pedidos; The Manuscript, 01_FIRESTORE/COLECOES/compras-pedidos.md): as regras do
// pedido, sem Firestore (pedidosDados.ts lê e grava). Nasceu como protótipo em /testes/pedidos-compra (2026-12-10); desde
// 2026-12-16 grava em compras-pedidos, com os itens do quadro de Compras do Friday importados (tools/importar-pedidos-compra).

export type Status = 'aberto' | 'em_analise' | 'aprovado' | 'pedido' | 'entregue' | 'negado';
export type Prioridade = 'baixa' | 'normal' | 'alta' | 'urgente';
type Cor = 'default' | 'secondary' | 'warning' | 'success' | 'error' | 'info';

export const STATUS: Record<Status, { rotulo: string; cor: Cor; descricao: string }> = {
  aberto: { rotulo: 'Aberto', cor: 'default', descricao: 'Enviado; o Compras ainda não olhou.' },
  em_analise: { rotulo: 'Em análise', cor: 'warning', descricao: 'O Compras está avaliando o pedido.' },
  aprovado: { rotulo: 'Aprovado', cor: 'secondary', descricao: 'Aprovado; o Compras vai cotar e comprar.' },
  pedido: { rotulo: 'Pedido', cor: 'info', descricao: 'Comprado; aguardando a entrega do fornecedor.' },
  entregue: { rotulo: 'Entregue', cor: 'success', descricao: 'O item chegou.' },
  negado: { rotulo: 'Negado', cor: 'error', descricao: 'O Compras não vai comprar este item.' },
};
export const LISTA_STATUS = Object.keys(STATUS) as Status[];

/** O caminho de um pedido que dá certo (o Negado sai dele em qualquer ponto antes do Pedido). */
export const FLUXO: readonly Status[] = ['aberto', 'em_analise', 'aprovado', 'pedido', 'entregue'];
/** A ordem dos grupos na lista do Compras: o que pede ação primeiro, os concluídos no fim. */
export const ORDEM_GRUPOS: readonly Status[] = ['aberto', 'em_analise', 'aprovado', 'pedido', 'entregue', 'negado'];

export const PRIORIDADES: Record<Prioridade, { rotulo: string; cor: Cor; dica: string; peso: number }> = {
  baixa: { rotulo: 'Baixa', cor: 'default', dica: 'Pode esperar; compra quando der.', peso: 0 },
  normal: { rotulo: 'Normal', cor: 'secondary', dica: 'Precisa, mas não trava o trabalho.', peso: 1 },
  alta: { rotulo: 'Alta', cor: 'warning', dica: 'Vai atrasar o trabalho se não chegar.', peso: 2 },
  urgente: { rotulo: 'Urgente', cor: 'error', dica: 'O trabalho está parado esperando.', peso: 3 },
};
export const LISTA_PRIORIDADES = Object.keys(PRIORIDADES) as Prioridade[];

/** Quantos pedidos quem só vê a área Compras pode ter em andamento (de Aberto a Pedido) ao mesmo tempo (conferido na tela). */
export const LIMITE_EM_ANDAMENTO = 3;

export const UNIDADES = ['un', 'pç', 'cx', 'pct', 'par', 'm', 'm²', 'kg', 'l', 'rolo', 'sc', 'gl'] as const;

/** id: o documento em funcionarios (com ou sem login); null quando só se sabe o nome. */
export type Pessoa = { id: string | null; nome: string };
export type Evento = { em: string; quem: string; texto: string };

export type Pedido = {
  /** O id do documento: o número, como texto. */
  id: string;
  numero: number;
  item: string;
  /** null = não informado (pedidos vindos do Friday). */
  quantidade: number | null;
  unidade: string;
  /** Marca, medida, modelo, link de referência: o que ajuda o Compras a achar o item certo. */
  detalhes: string;
  /** Onde vai ser usado (obra, setor, veículo); '' = não informado. */
  destino: string;
  /** Onde o Compras comprou ou vai comprar; '' = ainda não. */
  fornecedor: string;
  /** null = não se sabe quem pediu (pedidos vindos do Friday). */
  solicitante: Pessoa | null;
  /** Quando foi aberto, em Brasília (AAAA-MM-DDTHH:MM). */
  criadoEm: string;
  criadoPor: string | null;
  /** O que o solicitante sugeriu e a data de que precisa (AAAA-MM-DD; null = não informada). */
  prioridadeSugerida: Prioridade;
  precisaAte: string | null;
  /** O que o Compras definiu (null = ainda não revisou). */
  prioridade: Prioridade | null;
  prazoPrevisto: string | null;
  status: Status;
  /** Por que foi negado (obrigatório no Negado). */
  motivo: string | null;
  /** A cotação do item em /compras/cotacoes (COT-…), quando o Compras já abriu uma. */
  cotacao: string | null;
  historico: Evento[];
  /** O item do quadro de Compras do Friday de onde veio (importação de 2026-12-16). */
  origem: { fridayItem: number; fridayGrupo: string; fridayStatus: string; arquivado: boolean } | null;
  /** A avaria do checklist de onde o mecânico abriu o pedido (2026-12-17): checklist, item e fotos; não conta no limite. */
  checklist: PedidoDoChecklist | null;
};

export type PedidoDoChecklist = { id: string; itemId: string; item: string; fotos: string[] };

/** O número como o pedido é chamado: PC-0001. */
export const codigo = (p: Pick<Pedido, 'numero'>) => `PC-${String(p.numero).padStart(4, '0')}`;

// ---------------------------------------------------------------- datas

/** Hoje em Brasília (AAAA-MM-DD). */
export const hojeBrasilia = (agora = new Date()) => agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const dataHoraBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)} ${iso.slice(11, 16)}`;

/** Agora em Brasília, como AAAA-MM-DDTHH:MM (o histórico). */
export const agoraBrasilia = (agora = new Date()) =>
  `${hojeBrasilia(agora)}T${agora.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false })}`;

// ---------------------------------------------------------------- regras

export const emAndamento = (p: Pedido) => p.status !== 'entregue' && p.status !== 'negado';

/** Os pedidos da pessoa em andamento, sem os abertos de uma avaria de checklist (não contam no limite, 2026-12-17). */
export const emAndamentoDe = (pedidos: readonly Pedido[], pessoa: string) =>
  pedidos.filter((p) => p.solicitante?.id === pessoa && emAndamento(p) && !p.checklist).length;

export const podeAbrirPedido = (pedidos: readonly Pedido[], pessoa: string) => emAndamentoDe(pedidos, pessoa) < LIMITE_EM_ANDAMENTO;

/** O que falta no pedido (os vindos do Friday não tinham estes campos); o Compras completa no detalhe. */
export function pendencias(p: Pedido): string[] {
  return [
    !p.solicitante && 'quem pediu',
    p.quantidade === null && 'quantidade',
    !p.destino.trim() && 'onde vai usar',
    !p.precisaAte && 'data de que precisa',
  ].filter((x): x is string => Boolean(x));
}

/** A prioridade que vale: a do Compras ou, sem ela, a sugerida. */
export const prioridadeEfetiva = (p: Pedido) => p.prioridade ?? p.prioridadeSugerida;
/** A data que vale: o prazo previsto pelo Compras ou, sem ele, a data de que o solicitante precisa (null = nenhuma). */
export const dataEfetiva = (p: Pedido) => p.prazoPrevisto ?? p.precisaAte;

export type SituacaoPrazo = 'atrasado' | 'depois' | 'apertado' | null;

/**
 * Alerta de prazo de um pedido em andamento: 'atrasado' (a data que vale já passou), 'depois' (o Compras previu entregar
 * depois da data de que o solicitante precisa), 'apertado' (faltam 3 dias ou menos). Concluídos e sem data não têm alerta.
 */
export function situacaoPrazo(p: Pedido, hoje: string): SituacaoPrazo {
  const data = dataEfetiva(p);
  if (!emAndamento(p) || !data) return null;
  if (diasEntre(hoje, data) < 0) return 'atrasado';
  if (p.prazoPrevisto && p.precisaAte && p.prazoPrevisto > p.precisaAte) return 'depois';
  if (diasEntre(hoje, data) <= 3) return 'apertado';
  return null;
}

/** Ordem dentro de um grupo: prioridade que vale (maior primeiro), depois a data que vale (sem data no fim), depois o mais antigo. */
export function ordenarPedidos(pedidos: readonly Pedido[]): Pedido[] {
  return [...pedidos].sort((a, b) => PRIORIDADES[prioridadeEfetiva(b)].peso - PRIORIDADES[prioridadeEfetiva(a)].peso
    || (dataEfetiva(a) ?? '9999').localeCompare(dataEfetiva(b) ?? '9999')
    || a.criadoEm.localeCompare(b.criadoEm));
}

/** Concluídos (Entregue e Negado): os mais recentes primeiro, porque o histórico do Friday é longo. */
export const ordenarConcluidos = (pedidos: readonly Pedido[]) =>
  [...pedidos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.numero - a.numero);

export function agruparPorStatus(pedidos: readonly Pedido[]): { status: Status; pedidos: Pedido[] }[] {
  return ORDEM_GRUPOS.map((status) => {
    const doGrupo = pedidos.filter((p) => p.status === status);
    return { status, pedidos: status === 'entregue' || status === 'negado' ? ordenarConcluidos(doGrupo) : ordenarPedidos(doGrupo) };
  });
}

export function filtrarPedidos(pedidos: readonly Pedido[], busca: string): Pedido[] {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (!termos.length) return [...pedidos];
  return pedidos.filter((p) => {
    const texto = normalizar([codigo(p), p.item, p.detalhes, p.destino, p.fornecedor, p.solicitante?.nome ?? ''].join(' '));
    return termos.every((t) => texto.includes(t));
  });
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Onde costuma ir: os destinos já usados, sem repetir, do mais usado para o menos. */
export function sugestoesDestino(pedidos: readonly Pedido[]): string[] {
  const conta = new Map<string, number>();
  for (const p of pedidos) { const d = p.destino.trim(); if (d) conta.set(d, (conta.get(d) ?? 0) + 1); }
  return [...conta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([d]) => d);
}

export type NovoPedido = { item: string; quantidade: number; unidade: string; detalhes: string; destino: string; prioridadeSugerida: Prioridade; precisaAte: string };

/** O que falta no formulário do pedido (null = pode enviar). */
export function validarNovoPedido(n: NovoPedido, hoje: string): string | null {
  if (!n.item.trim()) return 'Diga qual é o item.';
  if (!(n.quantidade > 0)) return 'A quantidade precisa ser maior que zero.';
  if (!n.destino.trim()) return 'Diga onde o item vai ser usado.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.precisaAte)) return 'Diga até quando precisa do item.';
  if (n.precisaAte < hoje) return 'A data de que precisa não pode ser no passado.';
  return null;
}

/**
 * Os campos do pedido novo (o número vem do contador, na gravação), conferindo o formulário e o limite da pessoa. O pedido
 * de uma avaria de checklist (`checklist`) não passa pelo limite, nem o de quem edita a área Compras (`semLimite`, 2026-12-18).
 */
export function novoPedido(meus: readonly Pedido[], n: NovoPedido, quem: { id: string; nome: string }, agora: string, checklist: PedidoDoChecklist | null = null, semLimite = false): Omit<Pedido, 'id' | 'numero'> | { erro: string } {
  const erro = validarNovoPedido(n, agora.slice(0, 10));
  if (erro) return { erro };
  if (!checklist && !semLimite && !podeAbrirPedido(meus, quem.id)) return { erro: `Você já tem ${LIMITE_EM_ANDAMENTO} pedidos em andamento. Espere um terminar ou cancele um que ainda está Aberto.` };
  return {
    item: n.item.trim(), quantidade: n.quantidade, unidade: n.unidade, detalhes: n.detalhes.trim(), destino: n.destino.trim(), fornecedor: '',
    solicitante: { id: quem.id, nome: quem.nome }, criadoEm: agora, criadoPor: quem.id,
    prioridadeSugerida: n.prioridadeSugerida, precisaAte: n.precisaAte, prioridade: null, prazoPrevisto: null, status: 'aberto',
    motivo: null, cotacao: null, origem: null, checklist,
    historico: [{ em: agora, quem: quem.nome, texto: checklist ? `Abriu o pedido pela avaria do checklist (${checklist.item})` : 'Abriu o pedido' }],
  };
}

/** A cotação aparece para o Compras a partir do Aprovado (antes disso, ainda não se decidiu comprar). */
export const mostraCotacao = (p: Pedido) => p.status === 'aprovado' || p.status === 'pedido' || p.status === 'entregue';

/** O endereço da cotação em Cotações; `conversas` abre a aba Conversas já filtrada por ela. */
export const linkCotacao = (cotacao: string, conversas = false) =>
  `/compras/cotacoes?cotacao=${encodeURIComponent(cotacao)}${conversas ? '&aba=conversas' : ''}`;

/** Quem pediu altera o próprio pedido até ele ser aprovado (Aberto ou Em análise; pedido do responsável, 2026-12-21). */
export const podeAlterar = (p: Pedido, pessoa: string) => p.solicitante?.id === pessoa && (p.status === 'aberto' || p.status === 'em_analise');

/** O formulário do pedido preenchido com o que ele tem (a quantidade e a data vazias dos importados ficam para completar). */
export const formDoPedido = (p: Pedido): NovoPedido => ({
  item: p.item, quantidade: p.quantidade ?? 1, unidade: p.unidade || 'un', detalhes: p.detalhes, destino: p.destino,
  prioridadeSugerida: p.prioridadeSugerida, precisaAte: p.precisaAte ?? '',
});

const curto = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}...` : s) || 'vazio';

/**
 * A alteração de quem pediu, conferida como no pedido novo (a data só não pode ir para o passado se mudou). O histórico
 * ganha um evento "Alterou o pedido" com cada campo de → para; sem mudança, devolve o próprio pedido.
 */
export function alterarMeuPedido(p: Pedido, n: NovoPedido, quem: string, agora: string): Pedido | { erro: string } {
  const hoje = agora.slice(0, 10);
  const erro = validarNovoPedido({ ...n, precisaAte: n.precisaAte === p.precisaAte ? '9999-12-31' : n.precisaAte }, hoje);
  if (erro) return { erro };
  const novo = { item: n.item.trim(), quantidade: n.quantidade, unidade: n.unidade, detalhes: n.detalhes.trim(), destino: n.destino.trim(), prioridadeSugerida: n.prioridadeSugerida, precisaAte: n.precisaAte };
  const mudou: string[] = [];
  if (novo.item !== p.item) mudou.push(`item: ${curto(p.item)} → ${curto(novo.item)}`);
  if (novo.quantidade !== p.quantidade || novo.unidade !== p.unidade) {
    mudou.push(`quantidade: ${p.quantidade === null ? 'não informada' : `${p.quantidade} ${p.unidade}`.trim()} → ${novo.quantidade} ${novo.unidade}`.trim());
  }
  if (novo.destino !== p.destino) mudou.push(`onde vai usar: ${curto(p.destino)} → ${curto(novo.destino)}`);
  if (novo.detalhes !== p.detalhes) mudou.push(`detalhes: ${curto(p.detalhes)} → ${curto(novo.detalhes)}`);
  if (novo.prioridadeSugerida !== p.prioridadeSugerida) mudou.push(`prioridade sugerida: ${PRIORIDADES[p.prioridadeSugerida].rotulo} → ${PRIORIDADES[novo.prioridadeSugerida].rotulo}`);
  if (novo.precisaAte !== p.precisaAte) mudou.push(`data de que precisa: ${p.precisaAte ? dataBr(p.precisaAte) : 'não informada'} → ${dataBr(novo.precisaAte)}`);
  if (!mudou.length) return p;
  return { ...p, ...novo, historico: [...p.historico, { em: agora, quem, texto: `Alterou o pedido: ${mudou.join('; ')}` }] };
}

/** O solicitante só cancela enquanto o Compras não começou a análise. */
export const podeCancelar = (p: Pedido, pessoa: string) => p.solicitante?.id === pessoa && p.status === 'aberto';

/** O que o Compras completa ou corrige no detalhe. */
export type Dados = Partial<Pick<Pedido, 'item' | 'quantidade' | 'unidade' | 'detalhes' | 'destino' | 'fornecedor' | 'precisaAte'>> & { solicitanteNome?: string };

const ROTULO_DADO: Record<keyof Dados, string> = {
  item: 'item', quantidade: 'quantidade', unidade: 'unidade', detalhes: 'detalhes', destino: 'onde vai usar', fornecedor: 'fornecedor',
  precisaAte: 'data de que precisa', solicitanteNome: 'quem pediu',
};

export type Mudanca =
  | { tipo: 'status'; status: Status; motivo?: string }
  | { tipo: 'prioridade'; prioridade: Prioridade }
  | { tipo: 'prazo'; prazo: string | null }
  | { tipo: 'aprovar' }
  | { tipo: 'negar'; motivo: string }
  | { tipo: 'dados'; dados: Dados };

/**
 * Aplica uma mudança do Compras e registra no histórico. Aprovar sem prioridade ou prazo definidos assume a sugestão do
 * solicitante (fica registrado). Negar exige motivo. Voltar de Negado limpa o motivo. Dados: só o que mudou entra no histórico;
 * o nome de quem pediu só se troca quando o pedido não está ligado a uma pessoa.
 */
export function aplicarMudanca(p: Pedido, m: Mudanca, quem: string, agora: string): Pedido | { erro: string } {
  const evento = (texto: string): Evento => ({ em: agora, quem, texto });
  switch (m.tipo) {
    case 'prioridade':
      if (m.prioridade === p.prioridade) return p;
      return { ...p, prioridade: m.prioridade, historico: [...p.historico, evento(`Prioridade: ${PRIORIDADES[m.prioridade].rotulo}`)] };
    case 'prazo':
      if (m.prazo === p.prazoPrevisto) return p;
      return { ...p, prazoPrevisto: m.prazo, historico: [...p.historico, evento(m.prazo ? `Prazo previsto: ${dataBr(m.prazo)}` : 'Tirou o prazo previsto')] };
    case 'aprovar': {
      const prioridade = p.prioridade ?? p.prioridadeSugerida;
      const prazoPrevisto = p.prazoPrevisto ?? p.precisaAte;
      const assumidos = [!p.prioridade && `prioridade ${PRIORIDADES[prioridade].rotulo.toLowerCase()}`, !p.prazoPrevisto && prazoPrevisto && `prazo ${dataBr(prazoPrevisto)}`].filter(Boolean);
      const texto = assumidos.length ? `Aprovou (assumiu a sugestão: ${assumidos.join(' e ')})` : 'Aprovou';
      return { ...p, status: 'aprovado', prioridade, prazoPrevisto, motivo: null, historico: [...p.historico, evento(texto)] };
    }
    case 'negar':
      return aplicarMudanca(p, { tipo: 'status', status: 'negado', motivo: m.motivo }, quem, agora);
    case 'status': {
      if (m.status === p.status) return p;
      if (m.status === 'negado') {
        const motivo = m.motivo?.trim();
        if (!motivo) return { erro: 'Diga o motivo para negar: o solicitante vê.' };
        return { ...p, status: 'negado', motivo, historico: [...p.historico, evento(`Negou: ${motivo}`)] };
      }
      return { ...p, status: m.status, motivo: null, historico: [...p.historico, evento(`Status: ${STATUS[m.status].rotulo}`)] };
    }
    case 'dados': {
      const d = m.dados;
      const novo: Pedido = { ...p };
      const mudou: string[] = [];
      const texto = (k: 'item' | 'unidade' | 'detalhes' | 'destino' | 'fornecedor') => {
        const v = d[k];
        if (v === undefined || v.trim() === p[k]) return;
        novo[k] = v.trim();
        mudou.push(ROTULO_DADO[k]);
      };
      (['item', 'unidade', 'detalhes', 'destino', 'fornecedor'] as const).forEach(texto);
      if (!novo.item) return { erro: 'O item não pode ficar em branco.' };
      if (d.quantidade !== undefined && d.quantidade !== p.quantidade) {
        if (d.quantidade !== null && !(d.quantidade > 0)) return { erro: 'A quantidade precisa ser maior que zero.' };
        novo.quantidade = d.quantidade;
        mudou.push(ROTULO_DADO.quantidade);
      }
      if (d.precisaAte !== undefined && d.precisaAte !== p.precisaAte) {
        if (d.precisaAte !== null && !/^\d{4}-\d{2}-\d{2}$/.test(d.precisaAte)) return { erro: 'Data inválida.' };
        novo.precisaAte = d.precisaAte;
        mudou.push(ROTULO_DADO.precisaAte);
      }
      if (d.solicitanteNome !== undefined && !p.solicitante?.id) {
        const nome = d.solicitanteNome.trim();
        if (nome !== (p.solicitante?.nome ?? '')) {
          novo.solicitante = nome ? { id: null, nome } : null;
          mudou.push(ROTULO_DADO.solicitanteNome);
        }
      }
      if (!mudou.length) return p;
      return { ...novo, historico: [...p.historico, evento(`Completou ou corrigiu: ${mudou.join(', ')}`)] };
    }
  }
}

// ---------------------------------------------------------------- documento

const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const dataOuNulo = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const prioridadeOuNulo = (v: unknown) => (typeof v === 'string' && v in PRIORIDADES ? (v as Prioridade) : null);

function lerChecklist(v: unknown): PedidoDoChecklist | null {
  const c = v as Record<string, unknown> | null | undefined;
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !c.id) return null;
  return { id: c.id, itemId: texto(c.itemId), item: texto(c.item), fotos: Array.isArray(c.fotos) ? c.fotos.filter((f): f is string => typeof f === 'string') : [] };
}

/** O pedido de um documento de compras-pedidos, com o que faltar no lugar certo (nunca quebra a tela). */
export function pedidoDoDocumento(id: string, d: Record<string, unknown>): Pedido {
  const s = d.solicitante as { id?: unknown; nome?: unknown } | null | undefined;
  const o = d.origem as Pedido['origem'] | null | undefined;
  return {
    id,
    numero: typeof d.numero === 'number' ? d.numero : Number(id) || 0,
    item: texto(d.item) || '(sem nome)',
    quantidade: typeof d.quantidade === 'number' ? d.quantidade : null,
    unidade: texto(d.unidade),
    detalhes: texto(d.detalhes),
    destino: texto(d.destino),
    fornecedor: texto(d.fornecedor),
    solicitante: s && typeof s.nome === 'string' && s.nome ? { id: typeof s.id === 'string' ? s.id : null, nome: s.nome } : null,
    criadoEm: texto(d.criadoEm),
    criadoPor: typeof d.criadoPor === 'string' ? d.criadoPor : null,
    prioridadeSugerida: prioridadeOuNulo(d.prioridadeSugerida) ?? 'normal',
    precisaAte: dataOuNulo(d.precisaAte),
    prioridade: prioridadeOuNulo(d.prioridade),
    prazoPrevisto: dataOuNulo(d.prazoPrevisto),
    status: typeof d.status === 'string' && d.status in STATUS ? (d.status as Status) : 'aberto',
    motivo: typeof d.motivo === 'string' && d.motivo ? d.motivo : null,
    cotacao: typeof d.cotacao === 'string' && d.cotacao ? d.cotacao : null,
    historico: Array.isArray(d.historico)
      ? d.historico.filter((e): e is Evento => Boolean(e) && typeof e === 'object').map((e) => ({ em: texto(e.em), quem: texto(e.quem), texto: texto(e.texto) }))
      : [],
    origem: o && typeof o === 'object' && typeof o.fridayItem === 'number' ? o : null,
    checklist: lerChecklist(d.checklist),
  };
}

/** Os campos que o Compras muda (a gravação inteira passa pelas Rules; número, criação e origem não mudam). */
export function camposEditaveis(p: Pedido) {
  return {
    item: p.item, quantidade: p.quantidade, unidade: p.unidade, detalhes: p.detalhes, destino: p.destino, fornecedor: p.fornecedor,
    solicitante: p.solicitante, prioridadeSugerida: p.prioridadeSugerida, precisaAte: p.precisaAte, prioridade: p.prioridade,
    prazoPrevisto: p.prazoPrevisto, status: p.status, motivo: p.motivo, cotacao: p.cotacao, historico: p.historico,
  };
}
