// /testes/pedidos-compra (2026-12-10): regras e dados fictícios dos pedidos de compra (em memória; nada lê nem grava no
// Firestore). Pessoas, itens e obras são inventados. As datas do exemplo andam com o dia de hoje, para o teste não envelhecer.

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

/** Quantos pedidos uma pessoa pode ter em andamento (de Aberto a Pedido) ao mesmo tempo. */
export const LIMITE_EM_ANDAMENTO = 3;

export const UNIDADES = ['un', 'pç', 'cx', 'pct', 'par', 'm', 'm²', 'kg', 'l', 'rolo', 'sc', 'gl'] as const;

export type Pessoa = { id: string; nome: string; setor: string };
export type Evento = { em: string; quem: string; texto: string };

export type Pedido = {
  id: string;
  item: string;
  quantidade: number;
  unidade: string;
  /** Marca, medida, modelo, link de referência: o que ajuda o Compras a achar o item certo. */
  detalhes: string;
  /** Onde vai ser usado (obra, setor, veículo). */
  destino: string;
  solicitante: Pessoa;
  criadoEm: string;
  /** O que o solicitante sugeriu e a data de que precisa (AAAA-MM-DD). */
  prioridadeSugerida: Prioridade;
  precisaAte: string;
  /** O que o Compras definiu (null = ainda não revisou). */
  prioridade: Prioridade | null;
  prazoPrevisto: string | null;
  status: Status;
  /** Por que foi negado (obrigatório no Negado). */
  motivo?: string;
  /** A cotação do item em /testes/cotacoes (COT-…), quando o Compras já abriu uma. */
  cotacao?: string;
  historico: Evento[];
};

// ---------------------------------------------------------------- datas

/** Hoje em Brasília (AAAA-MM-DD). */
export const hojeBrasilia = (agora = new Date()) => agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d + dias));
  return data.toISOString().slice(0, 10);
}

export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const dataHoraBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;

/** Agora em Brasília, como AAAA-MM-DDTHH:MM (o histórico do teste). */
export const agoraBrasilia = (agora = new Date()) =>
  `${hojeBrasilia(agora)}T${agora.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false })}`;

// ---------------------------------------------------------------- regras

export const emAndamento = (p: Pedido) => p.status !== 'entregue' && p.status !== 'negado';

export const emAndamentoDe = (pedidos: readonly Pedido[], pessoa: string) =>
  pedidos.filter((p) => p.solicitante.id === pessoa && emAndamento(p)).length;

export const podeAbrirPedido = (pedidos: readonly Pedido[], pessoa: string) => emAndamentoDe(pedidos, pessoa) < LIMITE_EM_ANDAMENTO;

/** A prioridade que vale: a do Compras ou, sem ela, a sugerida. */
export const prioridadeEfetiva = (p: Pedido) => p.prioridade ?? p.prioridadeSugerida;
/** A data que vale: o prazo previsto pelo Compras ou, sem ele, a data de que o solicitante precisa. */
export const dataEfetiva = (p: Pedido) => p.prazoPrevisto ?? p.precisaAte;

export type SituacaoPrazo = 'atrasado' | 'depois' | 'apertado' | null;

/**
 * Alerta de prazo de um pedido em andamento: 'atrasado' (a data que vale já passou), 'depois' (o Compras previu entregar
 * depois da data de que o solicitante precisa), 'apertado' (faltam 3 dias ou menos). Concluídos não têm alerta.
 */
export function situacaoPrazo(p: Pedido, hoje: string): SituacaoPrazo {
  if (!emAndamento(p)) return null;
  if (diasEntre(hoje, dataEfetiva(p)) < 0) return 'atrasado';
  if (p.prazoPrevisto && p.prazoPrevisto > p.precisaAte) return 'depois';
  if (diasEntre(hoje, dataEfetiva(p)) <= 3) return 'apertado';
  return null;
}

/** Ordem dentro de um grupo: prioridade que vale (maior primeiro), depois a data que vale, depois o mais antigo. */
export function ordenarPedidos(pedidos: readonly Pedido[]): Pedido[] {
  return [...pedidos].sort((a, b) => PRIORIDADES[prioridadeEfetiva(b)].peso - PRIORIDADES[prioridadeEfetiva(a)].peso
    || dataEfetiva(a).localeCompare(dataEfetiva(b))
    || a.criadoEm.localeCompare(b.criadoEm));
}

export function agruparPorStatus(pedidos: readonly Pedido[]): { status: Status; pedidos: Pedido[] }[] {
  return ORDEM_GRUPOS.map((status) => ({ status, pedidos: ordenarPedidos(pedidos.filter((p) => p.status === status)) }));
}

export function filtrarPedidos(pedidos: readonly Pedido[], busca: string): Pedido[] {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (!termos.length) return [...pedidos];
  return pedidos.filter((p) => {
    const texto = normalizar([p.id, p.item, p.detalhes, p.destino, p.solicitante.nome, p.solicitante.setor].join(' '));
    return termos.every((t) => texto.includes(t));
  });
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type NovoPedido = Pick<Pedido, 'item' | 'quantidade' | 'unidade' | 'detalhes' | 'destino' | 'prioridadeSugerida' | 'precisaAte'>;

/** O que falta no formulário do pedido (null = pode enviar). */
export function validarNovoPedido(n: NovoPedido, hoje: string): string | null {
  if (!n.item.trim()) return 'Diga qual é o item.';
  if (!(n.quantidade > 0)) return 'A quantidade precisa ser maior que zero.';
  if (!n.destino.trim()) return 'Diga onde o item vai ser usado.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.precisaAte)) return 'Diga até quando precisa do item.';
  if (n.precisaAte < hoje) return 'A data de que precisa não pode ser no passado.';
  return null;
}

/** Cria o pedido, conferindo o formulário e o limite de pedidos em andamento da pessoa. */
export function criarPedido(pedidos: readonly Pedido[], n: NovoPedido, quem: Pessoa, agora: string): Pedido | { erro: string } {
  const erro = validarNovoPedido(n, agora.slice(0, 10));
  if (erro) return { erro };
  if (!podeAbrirPedido(pedidos, quem.id)) return { erro: `Você já tem ${LIMITE_EM_ANDAMENTO} pedidos em andamento. Espere um terminar ou cancele um que ainda está Aberto.` };
  const maior = pedidos.reduce((m, p) => Math.max(m, Number(p.id.replace(/\D/g, '')) || 0), 0);
  return {
    id: `PC-${String(maior + 1).padStart(4, '0')}`,
    item: n.item.trim(), quantidade: n.quantidade, unidade: n.unidade, detalhes: n.detalhes.trim(), destino: n.destino.trim(),
    solicitante: quem, criadoEm: agora, prioridadeSugerida: n.prioridadeSugerida, precisaAte: n.precisaAte,
    prioridade: null, prazoPrevisto: null, status: 'aberto',
    historico: [{ em: agora, quem: quem.nome, texto: 'Abriu o pedido' }],
  };
}

/** A cotação aparece para o Compras a partir do Aprovado (antes disso, ainda não se decidiu comprar). */
export const mostraCotacao = (p: Pedido) => p.status === 'aprovado' || p.status === 'pedido' || p.status === 'entregue';

/** O endereço da cotação no protótipo de Cotações; `conversas` abre a aba Conversas já filtrada por ela. */
export const linkCotacao = (cotacao: string, conversas = false) =>
  `/testes/cotacoes?cotacao=${encodeURIComponent(cotacao)}${conversas ? '&aba=conversas' : ''}`;

/** O solicitante só cancela enquanto o Compras não começou a análise. */
export const podeCancelar = (p: Pedido, pessoa: string) => p.solicitante.id === pessoa && p.status === 'aberto';

export type Mudanca =
  | { tipo: 'status'; status: Status; motivo?: string }
  | { tipo: 'prioridade'; prioridade: Prioridade }
  | { tipo: 'prazo'; prazo: string | null }
  | { tipo: 'aprovar' }
  | { tipo: 'negar'; motivo: string };

/**
 * Aplica uma mudança do Compras e registra no histórico. Aprovar sem prioridade ou prazo definidos assume a sugestão do
 * solicitante (fica registrado). Negar exige motivo. Voltar de Negado limpa o motivo.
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
      const assumidos = [!p.prioridade && `prioridade ${PRIORIDADES[prioridade].rotulo.toLowerCase()}`, !p.prazoPrevisto && `prazo ${dataBr(prazoPrevisto)}`].filter(Boolean);
      const texto = assumidos.length ? `Aprovou (assumiu a sugestão: ${assumidos.join(' e ')})` : 'Aprovou';
      return { ...p, status: 'aprovado', prioridade, prazoPrevisto, motivo: undefined, historico: [...p.historico, evento(texto)] };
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
      return { ...p, status: m.status, motivo: undefined, historico: [...p.historico, evento(`Status: ${STATUS[m.status].rotulo}`)] };
    }
  }
}

// ---------------------------------------------------------------- dados fictícios

/** Quem está "logado" no teste (o nome vem do perfil, quando há). */
export const EU_ID = 'voce';

const OBRAS = ['ARROIO DO TIGRE 112/2026', 'PM ALEGRIA 141/2026', 'ESCOLA VENÂNCIO 098/2026', 'GINÁSIO ESTRELA 120/2026'];
export const DESTINOS = [...OBRAS, 'Fábrica de pré-moldados', 'Oficina mecânica', 'Almoxarifado', 'Escritório (sede)', 'Logística (caminhões)'];

const P = {
  carla: { id: 'p-carla', nome: 'Carla Menezes', setor: 'Engenharia' },
  diego: { id: 'p-diego', nome: 'Diego Ramos', setor: 'Mecânica' },
  elias: { id: 'p-elias', nome: 'Elias Becker', setor: 'Fábrica' },
  fabi: { id: 'p-fabi', nome: 'Fabiana Lopes', setor: 'Administrativo' },
  gui: { id: 'p-gui', nome: 'Guilherme Souza', setor: 'Logística' },
  helena: { id: 'p-helena', nome: 'Helena Krause', setor: 'Engenharia' },
  ivo: { id: 'p-ivo', nome: 'Ivo Schmitt', setor: 'Almoxarifado' },
} satisfies Record<string, Pessoa>;

const COMPRAS = 'Compras (Rafaela)';

/** Os pedidos do exemplo, com datas relativas a `hoje`; os de `eu` são os do "Meus pedidos". */
export function pedidosDeExemplo(hoje: string, eu: Pessoa): Pedido[] {
  const d = (dias: number) => somarDias(hoje, dias);
  const h = (dias: number, hora: string) => `${d(dias)}T${hora}`;
  let n = 230;
  const pedido = (x: Omit<Pedido, 'id'>): Pedido => ({ id: `PC-${String(++n).padStart(4, '0')}`, ...x });
  return [
    pedido({
      item: 'Disco de corte 7" para concreto', quantidade: 10, unidade: 'un', detalhes: 'Diamantado, furo 22,23 mm', destino: OBRAS[0],
      solicitante: P.carla, criadoEm: h(-9, '08:12'), prioridadeSugerida: 'alta', precisaAte: d(-3),
      prioridade: 'alta', prazoPrevisto: d(-2), status: 'entregue',
      historico: [{ em: h(-9, '08:12'), quem: P.carla.nome, texto: 'Abriu o pedido' }, { em: h(-8, '10:40'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-7, '15:05'), quem: COMPRAS, texto: 'Status: Pedido' }, { em: h(-2, '09:30'), quem: COMPRAS, texto: 'Status: Entregue' }],
    }),
    pedido({
      item: 'Filtro de ar da escavadeira', quantidade: 2, unidade: 'un', detalhes: 'Primário e secundário; a referência está no manual da máquina', destino: 'Oficina mecânica',
      solicitante: P.diego, criadoEm: h(-6, '07:45'), prioridadeSugerida: 'urgente', precisaAte: d(-1),
      prioridade: 'urgente', prazoPrevisto: d(1), status: 'pedido',
      historico: [{ em: h(-6, '07:45'), quem: P.diego.nome, texto: 'Abriu o pedido' }, { em: h(-6, '09:02'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-5, '11:20'), quem: COMPRAS, texto: 'Status: Pedido' }, { em: h(-5, '11:21'), quem: COMPRAS, texto: `Prazo previsto: ${dataBr(d(1))}` }],
    }),
    pedido({
      item: 'Luva de raspa (cano curto)', quantidade: 24, unidade: 'par', detalhes: '', destino: 'Almoxarifado',
      solicitante: P.ivo, criadoEm: h(-5, '13:10'), prioridadeSugerida: 'normal', precisaAte: d(6),
      prioridade: 'normal', prazoPrevisto: d(5), status: 'pedido',
      historico: [{ em: h(-5, '13:10'), quem: P.ivo.nome, texto: 'Abriu o pedido' }, { em: h(-4, '08:15'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-3, '16:40'), quem: COMPRAS, texto: 'Status: Pedido' }],
    }),
    pedido({
      item: 'Óleo hidráulico ISO 68', quantidade: 2, unidade: 'gl', detalhes: 'Galão de 20 l', destino: 'Logística (caminhões)',
      solicitante: P.gui, criadoEm: h(-4, '10:00'), prioridadeSugerida: 'urgente', precisaAte: d(2),
      prioridade: 'alta', prazoPrevisto: d(4), status: 'aprovado',
      historico: [{ em: h(-4, '10:00'), quem: P.gui.nome, texto: 'Abriu o pedido' }, { em: h(-3, '09:12'), quem: COMPRAS, texto: 'Prioridade: Alta' },
        { em: h(-3, '09:13'), quem: COMPRAS, texto: `Prazo previsto: ${dataBr(d(4))}` }, { em: h(-3, '09:13'), quem: COMPRAS, texto: 'Aprovou' }],
    }),
    pedido({
      item: 'Nível a laser de linhas', quantidade: 1, unidade: 'un', detalhes: 'Verde, 3 linhas 360°, com tripé', destino: OBRAS[1],
      solicitante: P.helena, criadoEm: h(-3, '14:30'), prioridadeSugerida: 'alta', precisaAte: d(12),
      prioridade: 'normal', prazoPrevisto: d(15), status: 'em_analise',
      historico: [{ em: h(-3, '14:30'), quem: P.helena.nome, texto: 'Abriu o pedido' }, { em: h(-2, '08:50'), quem: COMPRAS, texto: 'Status: Em análise' },
        { em: h(-2, '08:52'), quem: COMPRAS, texto: 'Prioridade: Normal' }, { em: h(-2, '08:52'), quem: COMPRAS, texto: `Prazo previsto: ${dataBr(d(15))}` }],
    }),
    // Os três ligados a cotações de /testes/cotacoes (dadosCotacoes.ts): pronta, com a IA cotando e já decidida.
    pedido({
      item: 'Cimento CP-II-F-32 (saco 50 kg)', quantidade: 400, unidade: 'sc', detalhes: 'Para as fundações', destino: OBRAS[0],
      solicitante: P.carla, criadoEm: h(-3, '08:05'), prioridadeSugerida: 'alta', precisaAte: d(5),
      prioridade: 'alta', prazoPrevisto: d(5), status: 'aprovado', cotacao: 'COT-0418',
      historico: [{ em: h(-3, '08:05'), quem: P.carla.nome, texto: 'Abriu o pedido' }, { em: h(-3, '08:40'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-3, '08:45'), quem: COMPRAS, texto: 'Abriu a cotação COT-0418' }],
    }),
    pedido({
      item: 'Vergalhão CA-50 10,0 mm (barra 12 m)', quantidade: 250, unidade: 'br', detalhes: 'Para as vigas', destino: OBRAS[1],
      solicitante: P.helena, criadoEm: h(-3, '13:50'), prioridadeSugerida: 'normal', precisaAte: d(10),
      prioridade: 'normal', prazoPrevisto: d(9), status: 'aprovado', cotacao: 'COT-0417',
      historico: [{ em: h(-3, '13:50'), quem: P.helena.nome, texto: 'Abriu o pedido' }, { em: h(-3, '14:20'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-3, '14:30'), quem: COMPRAS, texto: 'Abriu a cotação COT-0417' }],
    }),
    pedido({
      item: 'Disco de corte 7" (180 mm) para aço', quantidade: 200, unidade: 'un', detalhes: 'Reposição do estoque', destino: 'Almoxarifado',
      solicitante: P.ivo, criadoEm: h(-10, '09:30'), prioridadeSugerida: 'normal', precisaAte: d(3),
      prioridade: 'normal', prazoPrevisto: d(2), status: 'pedido', cotacao: 'COT-0414',
      historico: [{ em: h(-10, '09:30'), quem: P.ivo.nome, texto: 'Abriu o pedido' }, { em: h(-9, '10:00'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-9, '10:20'), quem: COMPRAS, texto: 'Abriu a cotação COT-0414' }, { em: h(-4, '15:10'), quem: COMPRAS, texto: 'Status: Pedido' }],
    }),
    pedido({
      item: 'Cadeira de escritório', quantidade: 1, unidade: 'un', detalhes: 'A minha quebrou o pistão', destino: 'Escritório (sede)',
      solicitante: P.fabi, criadoEm: h(-8, '09:00'), prioridadeSugerida: 'urgente', precisaAte: d(-5),
      prioridade: 'baixa', prazoPrevisto: null, status: 'negado', motivo: 'Tem cadeira sobrando no almoxarifado; o Ivo separa para você.',
      historico: [{ em: h(-8, '09:00'), quem: P.fabi.nome, texto: 'Abriu o pedido' }, { em: h(-7, '10:30'), quem: COMPRAS, texto: 'Prioridade: Baixa' },
        { em: h(-7, '10:31'), quem: COMPRAS, texto: 'Negou: Tem cadeira sobrando no almoxarifado; o Ivo separa para você.' }],
    }),
    pedido({
      item: 'Broca SDS Plus 12 mm', quantidade: 6, unidade: 'un', detalhes: 'Comprimento 310 mm', destino: OBRAS[2],
      solicitante: P.elias, criadoEm: h(-1, '16:20'), prioridadeSugerida: 'normal', precisaAte: d(7),
      prioridade: null, prazoPrevisto: null, status: 'aberto',
      historico: [{ em: h(-1, '16:20'), quem: P.elias.nome, texto: 'Abriu o pedido' }],
    }),
    pedido({
      item: 'Lona preta 4 x 50 m', quantidade: 3, unidade: 'rolo', detalhes: '150 micras', destino: OBRAS[3],
      solicitante: P.carla, criadoEm: h(0, '07:35'), prioridadeSugerida: 'alta', precisaAte: d(3),
      prioridade: null, prazoPrevisto: null, status: 'aberto',
      historico: [{ em: h(0, '07:35'), quem: P.carla.nome, texto: 'Abriu o pedido' }],
    }),
    pedido({
      item: 'Toner da impressora do RH', quantidade: 2, unidade: 'un', detalhes: 'Brother TN-3472', destino: 'Escritório (sede)',
      solicitante: P.fabi, criadoEm: h(0, '08:05'), prioridadeSugerida: 'baixa', precisaAte: d(20),
      prioridade: null, prazoPrevisto: null, status: 'aberto',
      historico: [{ em: h(0, '08:05'), quem: P.fabi.nome, texto: 'Abriu o pedido' }],
    }),
    // Os do "Meus pedidos": dois em andamento (sobra 1 vaga), um entregue e um negado.
    pedido({
      item: 'Trena de aço 8 m', quantidade: 2, unidade: 'un', detalhes: 'Com trava e ímã na ponta', destino: OBRAS[0],
      solicitante: eu, criadoEm: h(-12, '10:10'), prioridadeSugerida: 'normal', precisaAte: d(-6),
      prioridade: 'normal', prazoPrevisto: d(-6), status: 'entregue',
      historico: [{ em: h(-12, '10:10'), quem: eu.nome, texto: 'Abriu o pedido' }, { em: h(-11, '08:30'), quem: COMPRAS, texto: 'Aprovou' },
        { em: h(-10, '14:00'), quem: COMPRAS, texto: 'Status: Pedido' }, { em: h(-6, '11:15'), quem: COMPRAS, texto: 'Status: Entregue' }],
    }),
    pedido({
      item: 'Notebook novo', quantidade: 1, unidade: 'un', detalhes: 'O atual está lento', destino: 'Escritório (sede)',
      solicitante: eu, criadoEm: h(-10, '15:40'), prioridadeSugerida: 'alta', precisaAte: d(-2),
      prioridade: 'baixa', prazoPrevisto: null, status: 'negado', motivo: 'Fora do orçamento deste mês. A TI vai ver se troca a memória do atual.',
      historico: [{ em: h(-10, '15:40'), quem: eu.nome, texto: 'Abriu o pedido' }, { em: h(-9, '09:00'), quem: COMPRAS, texto: 'Prioridade: Baixa' },
        { em: h(-9, '09:01'), quem: COMPRAS, texto: 'Negou: Fora do orçamento deste mês. A TI vai ver se troca a memória do atual.' }],
    }),
    pedido({
      item: 'Capacete de segurança com jugular', quantidade: 5, unidade: 'un', detalhes: 'Branco, classe B', destino: OBRAS[1],
      solicitante: eu, criadoEm: h(-2, '09:25'), prioridadeSugerida: 'urgente', precisaAte: d(4),
      prioridade: 'alta', prazoPrevisto: d(6), status: 'aprovado',
      historico: [{ em: h(-2, '09:25'), quem: eu.nome, texto: 'Abriu o pedido' }, { em: h(-1, '10:05'), quem: COMPRAS, texto: 'Prioridade: Alta' },
        { em: h(-1, '10:06'), quem: COMPRAS, texto: `Prazo previsto: ${dataBr(d(6))}` }, { em: h(-1, '10:06'), quem: COMPRAS, texto: 'Aprovou' }],
    }),
    pedido({
      item: 'Cabo PP 3 x 2,5 mm', quantidade: 50, unidade: 'm', detalhes: 'Para a extensão da betoneira', destino: 'Fábrica de pré-moldados',
      solicitante: eu, criadoEm: h(-1, '13:50'), prioridadeSugerida: 'normal', precisaAte: d(9),
      prioridade: null, prazoPrevisto: null, status: 'aberto',
      historico: [{ em: h(-1, '13:50'), quem: eu.nome, texto: 'Abriu o pedido' }],
    }),
  ];
}
