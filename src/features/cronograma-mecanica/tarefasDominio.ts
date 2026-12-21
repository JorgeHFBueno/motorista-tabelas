// Cronograma Mecânica: as tarefas da oficina (2026-12-17; The Manuscript, 01_FIRESTORE/COLECOES/mecanica-tarefas.md e
// 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md#cronograma-mecânica). Uma tarefa é algo a fazer num veículo ou máquina;
// vem do quadro TAREFAS do Friday (importado uma vez) ou é programada na WEB. Ao começar pelo app (/motorista/manutencao),
// a tarefa guarda o id da manutenção (manutencoes-v2); a manutenção não guarda a tarefa, porque o app regrava o documento
// inteiro. A manutenção aberta sem tarefa entra no cronograma como "não programada". Regras puras (sem Firebase);
// teste em tests/cronograma-mecanica.test.ts.
import type { RevisaoLida } from '../revisao/domain/documento';
import { CATEGORIAS, tituloDe, type CategoriaId, type RevisaoTipo } from '../revisao/domain/listas';
import { diaDe, lerDia, type Dia } from '../revisao/domain/registro';
import { diasDoMes, periodoDaRevisao, type Mes } from './cronogramaMecanicaDominio';

export type PessoaRef = { uid: string; nome: string };
/** O veículo ou máquina (`veiculos-v2`), como no snapshot das manutenções. */
export type VeiculoRef = { id: string; categoria: string; identificador: string; nome: string };

/** Status gravados, na ordem da tela, com a cor da pílula (sem roxo). */
export const STATUS = {
  aguardando: { rotulo: 'Aguardando a vez', cor: '#8A96A3' },
  andamento: { rotulo: 'Em andamento', cor: '#E7A33E' },
  parado: { rotulo: 'Parado', cor: '#D64550' },
  orcamento: { rotulo: 'Aguardando orçamento', cor: '#4F8FE0' },
  cotacao: { rotulo: 'Solicitar cotação', cor: '#2A9DB5' },
  pecas: { rotulo: 'Aguardando peças', cor: '#2BA59B' },
  retifica: { rotulo: 'Retífica', cor: '#A0673A' },
  retorno_patio: { rotulo: 'Aguardando retorno ao pátio', cor: '#2F6B98' },
  feito: { rotulo: 'Feito', cor: '#2E9D6F' },
} as const;
export type StatusId = keyof typeof STATUS;
export const STATUS_IDS = Object.keys(STATUS) as StatusId[];

/** Status só da tela: a tarefa (ou a manutenção sem tarefa) com uma manutenção aberta. */
export const EM_MANUTENCAO = { rotulo: 'Em manutenção', cor: '#E07A3C' } as const;
export type StatusExibido = StatusId | 'manutencao';
export const statusInfo = (s: StatusExibido) => (s === 'manutencao' ? EM_MANUTENCAO : STATUS[s]);
export const STATUS_EXIBIDOS: StatusExibido[] = ['manutencao', ...STATUS_IDS];

export const PRIORIDADES = {
  critica: { rotulo: 'Crítica', cor: '#C13B3B' },
  alta: { rotulo: 'Alta', cor: '#E07A3C' },
  media: { rotulo: 'Média', cor: '#E7B416' },
  baixa: { rotulo: 'Baixa', cor: '#4F8FE0' },
} as const;
export type PrioridadeId = keyof typeof PRIORIDADES;
export const PRIORIDADE_IDS = Object.keys(PRIORIDADES) as PrioridadeId[];
const pesoPrioridade = (p: PrioridadeId | null) => (p ? PRIORIDADE_IDS.indexOf(p) : PRIORIDADE_IDS.length);

export const LIMITES = { nome: 300, observacao: 2000 } as const;

/** Onde a manutenção é feita (2026-12-17, pedido do mecânico): na fábrica ou terceirizada. Ausente nas tarefas antigas. */
export const LOCAIS = { fabrica: 'Fábrica', terceirizado: 'Terceirizado' } as const;
export type LocalId = keyof typeof LOCAIS;
export const LOCAL_IDS = Object.keys(LOCAIS) as LocalId[];

/** Sessão do "Controle de tempo" do Friday (só nas importadas, para consulta). */
export type SessaoFriday = { inicio: string; fim: string | null; por: string };

export type Tarefa = {
  id: string;
  /** Código do cronograma (2026-12-21): o mês e o ano de criação e a ordem no mês; null nas que ainda não receberam. */
  codigo: CodigoTarefa | null;
  nome: string;
  veiculo: VeiculoRef | null;
  categoria: CategoriaId | null;
  prioridade: PrioridadeId | null;
  status: StatusId;
  /** Fábrica ou Terceirizado; null nas tarefas sem a escolha. */
  local: LocalId | null;
  mecanicos: PessoaRef[];
  /** Dia planejado (opcional). */
  data: Dia | null;
  observacao: string;
  /** A manutenção (manutencoes-v2) começada a partir desta tarefa. */
  manutencaoId: string | null;
  comecadaEm: Date | null;
  comecadaPor: PessoaRef | null;
  /** Dia em que ficou feita. */
  concluidaEm: Dia | null;
  origem: 'web' | 'friday';
  /** A avaria do checklist de onde o mecânico abriu a tarefa (2026-12-17). */
  checklist: { id: string; itemId: string; item: string } | null;
  /** Só nas importadas: o item, as pessoas (nomes) e as sessões de tempo do quadro TAREFAS. */
  friday: { itemId: number; pessoas: string[]; sessoes: SessaoFriday[] } | null;
  criadoEm: Date | null;
  criadoPor: PessoaRef | null;
  atualizadoPor: PessoaRef | null;
};

// ---------------------------------------------------------------- código (MEC-MMAANN)

/** Gravado como `{ mes: 'AAAA-MM', numero }`; na tela, "MEC-" + mês, ano (dois dígitos) e a ordem no mês. */
export type CodigoTarefa = { mes: string; numero: number };

/**
 * "MEC-122601": mês 12, ano 26, a primeira do mês (pedido do responsável, 2026-12-21, como o código do CronoLog). A ordem
 * tem dois dígitos e cresce para três depois de 99.
 */
export const textoCodigo = (c: CodigoTarefa) => `MEC-${c.mes.slice(5, 7)}${c.mes.slice(2, 4)}${String(c.numero).padStart(2, '0')}`;

/** O mês (Brasília) em que a tarefa nasce, que escolhe o contador. */
export const mesDoCodigo = (hoje: Dia) => hoje.slice(0, 7);

const lerCodigo = (v: unknown): CodigoTarefa | null => {
  const c = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return typeof c.mes === 'string' && /^\d{4}-\d{2}$/.test(c.mes) && Number.isInteger(c.numero) && (c.numero as number) >= 1
    ? { mes: c.mes, numero: c.numero as number }
    : null;
};

// ---------------------------------------------------------------- leitura do documento

const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const mapa = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const data = (v: unknown): Date | null => {
  if (v instanceof Date) return v;
  const t = v as { toDate?: () => Date } | null;
  return t && typeof t.toDate === 'function' ? t.toDate() : null;
};
const pessoa = (v: unknown): PessoaRef | null => {
  const p = mapa(v);
  return typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};
const ehCategoria = (v: unknown): v is CategoriaId => CATEGORIAS.some((c) => c.id === v);

export function tarefaDoDocumento(id: string, d: Record<string, unknown>): Tarefa {
  const v = mapa(d.veiculo);
  const f = d.friday == null ? null : mapa(d.friday);
  return {
    id,
    codigo: lerCodigo(d.codigo),
    nome: texto(d.nome),
    veiculo: typeof v.id === 'string' && v.id
      ? { id: v.id, categoria: texto(v.categoria), identificador: texto(v.identificador), nome: texto(v.nome) }
      : null,
    categoria: ehCategoria(d.categoria) ? d.categoria : null,
    prioridade: typeof d.prioridade === 'string' && d.prioridade in PRIORIDADES ? (d.prioridade as PrioridadeId) : null,
    status: typeof d.status === 'string' && d.status in STATUS ? (d.status as StatusId) : 'aguardando',
    local: typeof d.local === 'string' && d.local in LOCAIS ? (d.local as LocalId) : null,
    mecanicos: Array.isArray(d.mecanicos) ? d.mecanicos.map(pessoa).filter((p): p is PessoaRef => p != null) : [],
    data: lerDia(d.data),
    observacao: texto(d.observacao),
    manutencaoId: typeof d.manutencaoId === 'string' && d.manutencaoId ? d.manutencaoId : null,
    comecadaEm: data(d.comecadaEm),
    comecadaPor: pessoa(d.comecadaPor),
    concluidaEm: lerDia(d.concluidaEm),
    origem: d.origem === 'friday' ? 'friday' : 'web',
    checklist: typeof mapa(d.checklist).id === 'string' && mapa(d.checklist).id
      ? { id: mapa(d.checklist).id as string, itemId: texto(mapa(d.checklist).itemId), item: texto(mapa(d.checklist).item) }
      : null,
    friday: f && typeof f.itemId === 'number'
      ? {
        itemId: f.itemId,
        pessoas: Array.isArray(f.pessoas) ? f.pessoas.filter((p): p is string => typeof p === 'string') : [],
        sessoes: Array.isArray(f.sessoes)
          ? f.sessoes.map(mapa).filter((s) => typeof s.inicio === 'string')
            .map((s) => ({ inicio: s.inicio as string, fim: typeof s.fim === 'string' ? s.fim : null, por: texto(s.por) }))
          : [],
      }
      : null,
    criadoEm: data(d.criadoEm),
    criadoPor: pessoa(d.criadoPor),
    atualizadoPor: pessoa(d.atualizadoPor),
  };
}

// ---------------------------------------------------------------- formulário

export type TarefaForm = {
  nome: string;
  veiculo: VeiculoRef | null;
  categoria: CategoriaId | null;
  prioridade: PrioridadeId | null;
  status: StatusId;
  local: LocalId | null;
  mecanicos: PessoaRef[];
  data: string;
  observacao: string;
};

export const formVazio = (): TarefaForm => ({
  nome: '', veiculo: null, categoria: null, prioridade: null, status: 'aguardando', local: null, mecanicos: [], data: '', observacao: '',
});

export const formDaTarefa = (t: Tarefa): TarefaForm => ({
  nome: t.nome, veiculo: t.veiculo, categoria: t.categoria, prioridade: t.prioridade, status: t.status, local: t.local,
  mecanicos: t.mecanicos, data: t.data ?? '', observacao: t.observacao,
});

/** O que impede salvar; null quando pode. */
export function erroDoForm(f: TarefaForm): string | null {
  if (!f.nome.trim()) return 'Diga o que fazer.';
  if (f.nome.trim().length > LIMITES.nome) return `O que fazer passa de ${LIMITES.nome} letras.`;
  if (f.observacao.length > LIMITES.observacao) return `A observação passa de ${LIMITES.observacao} letras.`;
  if (f.data && !lerDia(f.data)) return 'Data inválida.';
  return null;
}

/**
 * Os campos gravados a partir do formulário. `aberta` acompanha o status (índice das abertas); `concluidaEm` é o dia em
 * que passou a Feito (mantido se já estava feita) e volta a nulo quando reabre. `local` só vai quando escolhido: a tela
 * não deixa desfazer a escolha, e as tarefas antigas continuam sem o campo.
 */
export function camposDoForm(f: TarefaForm, hoje: Dia, antes: Tarefa | null) {
  const feita = f.status === 'feito';
  return {
    nome: f.nome.trim(),
    veiculo: f.veiculo,
    categoria: f.categoria,
    prioridade: f.prioridade,
    status: f.status,
    aberta: !feita,
    mecanicos: f.mecanicos.map((m) => ({ uid: m.uid, nome: m.nome })),
    data: f.data || null,
    observacao: f.observacao.trim(),
    concluidaEm: feita ? (antes?.concluidaEm ?? hoje) : null,
    ...(f.local ? { local: f.local } : {}),
  };
}

// ---------------------------------------------------------------- tarefa + manutenção

export type Linha = {
  /** `t-<tarefa>` ou `m-<manutenção sem tarefa>`. */
  chave: string;
  tarefa: Tarefa | null;
  manutencao: RevisaoLida | null;
  /** "MEC-122601"; vazio na manutenção sem tarefa e nas tarefas ainda sem código. */
  codigo: string;
  nome: string;
  veiculo: VeiculoRef | null;
  status: StatusExibido;
  prioridade: PrioridadeId | null;
  categoria: CategoriaId | null;
  /** Nomes de quem faz (na manutenção sem tarefa, quem a abriu). */
  mecanicos: string[];
  /** Programada no cronograma (tarefa) ou não (manutenção aberta direto no app). */
  programada: boolean;
  aberta: boolean;
  /** Desde quando existe: criação da tarefa ou início da manutenção sem tarefa. */
  desde: Dia;
  /** Dia no calendário: o planejado; sem ele, o início da manutenção. */
  dia: Dia | null;
  concluidaEm: Dia | null;
  /** Fábrica ou Terceirizado (da tarefa); null sem a escolha e na manutenção sem tarefa. */
  local: LocalId | null;
  /** Preventiva ou Corretiva, da manutenção do app; null enquanto não há manutenção. */
  tipo: RevisaoTipo | null;
};

const veiculoDaManutencao = (m: RevisaoLida): VeiculoRef => {
  const v = m.registro.veiculo;
  return { id: v.id, categoria: v.categoria, identificador: v.identificador, nome: v.nome };
};

/**
 * Junta as tarefas e as manutenções lidas. A tarefa ligada mostra a manutenção: aberta (ou ainda não enviada pelo
 * aparelho) é "Em manutenção"; fechada, Feito no dia que voltou. A manutenção sem tarefa vira uma linha não programada.
 */
export function montarLinhas(tarefas: readonly Tarefa[], manutencoes: readonly RevisaoLida[], hoje: Dia): Linha[] {
  const porId = new Map(manutencoes.map((m) => [m.registro.id, m]));
  const ligadas = new Set(tarefas.map((t) => t.manutencaoId).filter(Boolean));
  const linhas: Linha[] = tarefas.map((t) => {
    const m = t.manutencaoId ? porId.get(t.manutencaoId) ?? null : null;
    const p = m ? periodoDaRevisao(m, hoje) : null;
    const fechadaPeloApp = t.status !== 'feito' && p != null && !p.aberta;
    const status: StatusExibido = t.status === 'feito' || fechadaPeloApp ? 'feito' : t.manutencaoId ? 'manutencao' : t.status;
    return {
      chave: `t-${t.id}`,
      tarefa: t,
      manutencao: m,
      codigo: t.codigo ? textoCodigo(t.codigo) : '',
      nome: t.nome,
      veiculo: t.veiculo,
      status,
      prioridade: t.prioridade,
      categoria: t.categoria,
      mecanicos: t.mecanicos.length ? t.mecanicos.map((x) => x.nome) : t.friday?.pessoas ?? [],
      programada: true,
      aberta: status !== 'feito',
      desde: t.criadoEm ? diaDe(t.criadoEm) : t.data ?? hoje,
      dia: t.data ?? p?.inicio ?? null,
      concluidaEm: status !== 'feito' ? null : t.concluidaEm ?? (fechadaPeloApp ? m!.registro.dataRetorno : null) ?? null,
      local: t.local,
      tipo: m?.registro.tipo ?? null,
    };
  });
  for (const m of manutencoes) {
    if (ligadas.has(m.registro.id)) continue;
    const p = periodoDaRevisao(m, hoje);
    linhas.push({
      chave: `m-${m.registro.id}`,
      tarefa: null,
      manutencao: m,
      codigo: '',
      nome: m.registro.motivo.trim() || 'Manutenção sem motivo',
      veiculo: veiculoDaManutencao(m),
      status: p.aberta ? 'manutencao' : 'feito',
      prioridade: null,
      categoria: m.registro.itens.find((i) => i.categoria)?.categoria ?? null,
      mecanicos: m.criadoPorNome ? [m.criadoPorNome] : [],
      programada: false,
      aberta: p.aberta,
      desde: p.inicio,
      dia: p.inicio,
      concluidaEm: m.registro.dataRetorno,
      local: null,
      tipo: m.registro.tipo,
    });
  }
  return linhas;
}

/** Tarefas abertas cuja manutenção o app fechou: quem edita grava Feito, para saírem do índice das abertas. */
export function tarefasParaConcluir(linhas: readonly Linha[]): { id: string; concluidaEm: Dia }[] {
  return linhas.flatMap((l) => (l.tarefa && l.tarefa.status !== 'feito' && l.status === 'feito' && l.concluidaEm
    ? [{ id: l.tarefa.id, concluidaEm: l.concluidaEm }]
    : []));
}

// ---------------------------------------------------------------- período, filtros e ordem

export const limitesDoMes = (mes: Mes) => {
  const dias = diasDoMes(mes);
  return { de: dias[0], ate: dias[dias.length - 1] };
};

/** A linha toca o mês: existiu nele (de `desde` até a conclusão, ou até hoje se aberta) ou está planejada para ele. */
export function tocaMes(l: Linha, mes: Mes, hoje: Dia): boolean {
  const { de, ate } = limitesDoMes(mes);
  const fim = l.concluidaEm ?? (l.aberta ? hoje : l.desde);
  return (l.desde <= ate && (fim < l.desde ? l.desde : fim) >= de) || (l.dia != null && l.dia >= de && l.dia <= ate);
}

export type Filtros = {
  busca: string;
  veiculoId: string;
  status: StatusExibido | '';
  prioridade: PrioridadeId | '';
  categoria: CategoriaId | '';
  programada: 'todas' | 'programadas' | 'nao_programadas';
};
export const SEM_FILTROS: Filtros = { busca: '', veiculoId: '', status: '', prioridade: '', categoria: '', programada: 'todas' };

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');

export function filtrar(linhas: readonly Linha[], f: Filtros): Linha[] {
  const termo = semAcento(f.busca.trim());
  return linhas.filter((l) => (!f.veiculoId || l.veiculo?.id === f.veiculoId)
    && (!f.status || l.status === f.status)
    && (!f.prioridade || l.prioridade === f.prioridade)
    && (!f.categoria || l.categoria === f.categoria)
    && (f.programada === 'todas' || l.programada === (f.programada === 'programadas'))
    && (!termo || semAcento([l.codigo, l.nome, l.veiculo?.identificador ?? '', l.veiculo?.nome ?? '', ...l.mecanicos].join(' ')).includes(termo)));
}

/**
 * A Lista (2026-12-17, Lista e Em aberto juntas, pedido do responsável): sem "Feitos", só as abertas, de qualquer época
 * ou, com `mes`, as que existiram no mês; com "Feitos", o mês é obrigatório e entram as abertas e as feitas do mês
 * (para não trazer muitos feitos de uma vez).
 */
export function linhasDaLista(todas: readonly Linha[], opcoes: { feitos: boolean; mes: Mes | null }, hoje: Dia): Linha[] {
  if (opcoes.feitos && opcoes.mes) return todas.filter((l) => tocaMes(l, opcoes.mes!, hoje));
  return todas.filter((l) => l.aberta && (!opcoes.mes || tocaMes(l, opcoes.mes, hoje)));
}

/** Dias desde que a linha existe (0 = hoje). */
export function diasAberta(l: Linha, hoje: Dia): number {
  const ms = (d: Dia) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.max(0, Math.round((ms(hoje) - ms(l.desde)) / 86_400_000));
}

export type ColunaOrdem = 'codigo' | 'tarefa' | 'status' | 'prioridade' | 'mecanico' | 'data' | 'abertaHa' | 'feitaEm';
/** Ordem escolhida no cabeçalho; null = a padrão. */
export type Ordem = { coluna: ColunaOrdem; direcao: 'asc' | 'desc' } | null;

/** Clique no cabeçalho, como no Cronograma de Obras: crescente, decrescente e de volta à padrão. */
export const proximaOrdem = (atual: Ordem, coluna: ColunaOrdem): Ordem => (
  !atual || atual.coluna !== coluna ? { coluna, direcao: 'asc' } : atual.direcao === 'asc' ? { coluna, direcao: 'desc' } : null);

/**
 * Ordem padrão (a do antigo "Em aberto"): as abertas da prioridade mais alta à sem prioridade e, na mesma, a mais antiga
 * primeiro; depois as feitas, da concluída mais recente à mais antiga.
 */
function comparaPadrao(a: Linha, b: Linha): number {
  if (a.aberta !== b.aberta) return a.aberta ? -1 : 1;
  if (!a.aberta) return (b.concluidaEm ?? '').localeCompare(a.concluidaEm ?? '') || a.nome.localeCompare(b.nome, 'pt-BR');
  return pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade) || a.desde.localeCompare(b.desde) || a.nome.localeCompare(b.nome, 'pt-BR');
}

function valorDe(l: Linha, coluna: ColunaOrdem, hoje: Dia): string | number | null {
  switch (coluna) {
    // Pelo mês e depois pela ordem no mês (MEC-012701 vem depois de MEC-122601).
    case 'codigo': return l.tarefa?.codigo ? `${l.tarefa.codigo.mes}-${String(l.tarefa.codigo.numero).padStart(4, '0')}` : null;
    case 'tarefa': return semAcento(l.nome);
    case 'status': return STATUS_EXIBIDOS.indexOf(l.status);
    case 'prioridade': return l.prioridade ? pesoPrioridade(l.prioridade) : null;
    case 'mecanico': return l.mecanicos.length ? semAcento(l.mecanicos.join(', ')) : null;
    case 'data': return l.dia;
    case 'abertaHa': return l.aberta ? diasAberta(l, hoje) : null;
    case 'feitaEm': return l.concluidaEm;
  }
}

/** Ordena pela coluna escolhida (vazios sempre no fim; empate pela ordem padrão) ou pela padrão. */
export function ordenarLinhas(linhas: readonly Linha[], ordem: Ordem, hoje: Dia): Linha[] {
  if (!ordem) return [...linhas].sort(comparaPadrao);
  const sinal = ordem.direcao === 'asc' ? 1 : -1;
  return [...linhas].sort((a, b) => {
    const va = valorDe(a, ordem.coluna, hoje);
    const vb = valorDe(b, ordem.coluna, hoje);
    if (va == null || vb == null) return va == null && vb == null ? comparaPadrao(a, b) : va == null ? 1 : -1;
    const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true });
    return c * sinal || comparaPadrao(a, b);
  });
}

export type Grupo = { chave: string; rotulo: string; detalhe: string; abertas: number; feitasNoMes: number; total: number };

function agrupar(linhas: readonly Linha[], mes: Mes, chave: (l: Linha) => { chave: string; rotulo: string; detalhe: string }): Grupo[] {
  const { de, ate } = limitesDoMes(mes);
  const grupos = new Map<string, Grupo>();
  for (const l of linhas) {
    const k = chave(l);
    const g = grupos.get(k.chave) ?? { ...k, abertas: 0, feitasNoMes: 0, total: 0 };
    grupos.set(k.chave, g);
    g.total += 1;
    if (l.aberta) g.abertas += 1;
    if (l.concluidaEm && l.concluidaEm >= de && l.concluidaEm <= ate) g.feitasNoMes += 1;
  }
  return [...grupos.values()];
}

/** Por veículo: mais abertas primeiro; empate pelo identificador. Sem veículo fica por último. */
export function porVeiculo(linhas: readonly Linha[], mes: Mes): Grupo[] {
  return agrupar(linhas, mes, (l) => (l.veiculo
    ? { chave: l.veiculo.id, rotulo: l.veiculo.identificador, detalhe: l.veiculo.nome }
    : { chave: '', rotulo: 'Sem veículo', detalhe: '' }))
    .sort((a, b) => Number(a.chave === '') - Number(b.chave === '') || b.abertas - a.abertas || a.rotulo.localeCompare(b.rotulo, 'pt-BR', { numeric: true }));
}

/** Por status: na ordem dos status (Em manutenção primeiro). */
export function porStatus(linhas: readonly Linha[], mes: Mes): Grupo[] {
  return agrupar(linhas, mes, (l) => ({ chave: l.status, rotulo: statusInfo(l.status).rotulo, detalhe: '' }))
    .sort((a, b) => STATUS_EXIBIDOS.indexOf(a.chave as StatusExibido) - STATUS_EXIBIDOS.indexOf(b.chave as StatusExibido));
}

/** Calendário: as linhas com dia no mês, por dia, da prioridade mais alta à mais baixa. */
export function porDia(linhas: readonly Linha[], mes: Mes): Map<Dia, Linha[]> {
  const { de, ate } = limitesDoMes(mes);
  const dias = new Map<Dia, Linha[]>();
  for (const l of linhas) {
    if (!l.dia || l.dia < de || l.dia > ate) continue;
    dias.set(l.dia, [...(dias.get(l.dia) ?? []), l]);
  }
  for (const lista of dias.values()) lista.sort((a, b) => pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return dias;
}

/** "IVK1A23 · baixar câmbio", o texto da pílula. */
export const tituloCurto = (l: Linha) => (l.veiculo ? `${l.veiculo.identificador} · ${l.nome}` : l.nome);
export const tituloCategoria = (c: CategoriaId | null) => (c ? tituloDe(CATEGORIAS, c) ?? '' : '');

// ---------------------------------------------------------------- travas (2026-12-21)

/**
 * Pedido do responsável (2026-12-21): a tarefa feita não muda mais nenhum campo nem é excluída; a começada (ligada a uma
 * manutenção ainda aberta) não troca o veículo. Também vale para a que o app já fechou e o banco ainda diz aberta.
 */
export const tarefaTravada = (l: Pick<Linha, 'status'>) => l.status === 'feito';
export const veiculoTravado = (t: Pick<Tarefa, 'manutencaoId'> | null) => Boolean(t?.manutencaoId);

// ---------------------------------------------------------------- Análise Rápida (2026-12-21)

export type Contagem<K extends string> = { chave: K | 'sem'; rotulo: string; total: number; cor: string };

export type Analise = {
  total: number;
  abertas: number;
  feitas: number;
  /** Fábrica, Terceirizado e Não informado (da tarefa; a manutenção sem tarefa não tem). */
  local: Contagem<LocalId>[];
  /** Preventiva, Corretiva e Sem tipo (da manutenção do app; a tarefa ainda não começada não tem). */
  tipo: Contagem<RevisaoTipo>[];
};

const SEM_COR = '#B8C1CB';

/** As manutenções do mês (as linhas que tocam o mês, as mesmas da Lista com Feitos), contadas para os gráficos. */
export function analiseDoMes(linhas: readonly Linha[], mes: Mes, hoje: Dia): Analise {
  const doMes = linhas.filter((l) => tocaMes(l, mes, hoje));
  const conta = <K extends string>(chave: (l: Linha) => K | null, itens: { chave: K; rotulo: string; cor: string }[], semRotulo: string): Contagem<K>[] => [
    ...itens.map((i) => ({ ...i, total: doMes.filter((l) => chave(l) === i.chave).length })),
    { chave: 'sem' as const, rotulo: semRotulo, cor: SEM_COR, total: doMes.filter((l) => chave(l) == null).length },
  ];
  return {
    total: doMes.length,
    abertas: doMes.filter((l) => l.aberta).length,
    feitas: doMes.filter((l) => !l.aberta).length,
    local: conta((l) => l.local, [
      { chave: 'fabrica', rotulo: LOCAIS.fabrica, cor: '#2F6B98' },
      { chave: 'terceirizado', rotulo: LOCAIS.terceirizado, cor: '#E07A3C' },
    ], 'Não informado'),
    tipo: conta((l) => l.tipo, [
      { chave: 'preventiva', rotulo: 'Preventiva', cor: '#2E9D6F' },
      { chave: 'corretiva', rotulo: 'Corretiva', cor: '#D64550' },
    ], 'Sem tipo'),
  };
}

// ---------------------------------------------------------------- /motorista/manutencao

/** As programadas que o mecânico pode começar: abertas, sem manutenção e com veículo; a mais urgente primeiro. */
export function programadasParaComecar(tarefas: readonly Tarefa[]): Tarefa[] {
  return tarefas.filter((t) => t.status !== 'feito' && !t.manutencaoId && t.veiculo)
    .sort((a, b) => pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade)
      || (a.data ?? '9999').localeCompare(b.data ?? '9999')
      || (a.criadoEm?.getTime() ?? 0) - (b.criadoEm?.getTime() ?? 0));
}
