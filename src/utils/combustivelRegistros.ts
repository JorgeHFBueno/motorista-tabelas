import { AJUSTE_MOTIVO } from './combustivelLancamento';
import type { Registro } from '../types';

// Consulta de /logistica/combustivel/registros: cada documento de 03-combustivel já normalizado vira uma linha da
// tela, e a busca, o período e o tipo filtram essas linhas (The Manuscript, 03_APLICACAO_WEB/03_COMBUSTIVEL.md).

export type TipoMovimento = 'saida' | 'entrada' | 'ajuste' | 'fora';
export type TipoFiltro = 'todos' | TipoMovimento;
export type Periodo = 'hoje' | '7d' | '30d' | 'mes' | 'mesPassado' | 'ano' | 'tudo' | 'personalizado';

export interface Movimento {
  id: string;
  data: Date | null;
  tipo: TipoMovimento;
  /** Placa, máquina ou "Entrada de diesel". */
  item: string;
  itemTipo: 'veiculo' | 'maquina' | null;
  galao: boolean;
  /** Litros × 10. */
  litros: number | null;
  arla: number | null;
  montanteAntes: number | null;
  montanteFinal: number | null;
  estoqueAntes: number | null;
  estoqueFinal: number | null;
  km: number | null;
  horimetro: number | null;
  semOdometro: boolean;
  operador: string;
  frentista: string;
  autor: string;
  obra: string;
  local: string;
  motivo: string;
  observacao: string;
  /** Centavos. */
  valor: number | null;
  lote: string;
  /** Centavos por litro. */
  precoLitro: number | null;
  /** Texto sem acento e em minúsculas, para a busca. */
  busca: string;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const txt = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
export const normalizarBusca = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });

export function dataDe(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const r = raw as { toDate?: () => Date; seconds?: number; nanoseconds?: number; _seconds?: number; _nanoseconds?: number };
  if (typeof r.toDate === 'function') return r.toDate();
  if (r.seconds != null) return new Date(r.seconds * 1e3 + (r.nanoseconds ?? 0) / 1e6);
  if (r._seconds != null) return new Date(r._seconds * 1e3 + (r._nanoseconds ?? 0) / 1e6);
  const d = new Date(raw as string);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function movimentoDe(registro: Registro): Movimento {
  const r = registro as Registro & Record<string, unknown>;
  const data = dataDe(r.data);
  const entrada = r.schema === 'entrada-v2';
  const tipo: TipoMovimento = r.foraDoContrato ? 'fora' : entrada ? 'entrada' : r.motivo === AJUSTE_MOTIVO ? 'ajuste' : 'saida';
  const origem = (r.origemPreco ?? {}) as { lote?: unknown; precoLitro?: unknown };
  // O ajuste automático do app grava "ERRO" nas pessoas: ninguém sabe quem abasteceu.
  const pessoa = (v: unknown) => (tipo === 'ajuste' && txt(v) === 'ERRO' ? '' : txt(v));
  const m: Omit<Movimento, 'busca'> = {
    id: r.id,
    data,
    tipo,
    item: entrada ? 'Entrada de diesel' : txt(r.identificadorSnapshot),
    itemTipo: r.itemFrotaTipo ?? null,
    galao: r.modalidadeAbastecimento === 'galao',
    litros: entrada ? num(r.litrosComprados) : num(r.quantidadeAbastecida),
    arla: num(r.arla),
    montanteAntes: entrada ? num(r.montanteSnapshot) : num(r.montanteAntes),
    montanteFinal: entrada ? num(r.montanteSnapshot) : num(r.montanteAposMovimento),
    estoqueAntes: num(r.estoqueAntes),
    estoqueFinal: num(r.estoqueAposMovimento),
    km: r.itemFrotaTipo === 'veiculo' ? num(r.km) : null,
    horimetro: r.itemFrotaTipo === 'maquina' ? num(r.horimetro) : null,
    semOdometro: r.semKm === 'Sem Odometro',
    operador: pessoa(r.paraQuem),
    frentista: entrada ? '' : pessoa(r.frentista),
    autor: entrada ? txt(r.responsavel) : pessoa(r.autorLancamento),
    obra: txt(r.obra),
    local: txt(r.local),
    motivo: tipo === 'fora' ? 'Fora do contrato V2' : txt(r.motivo),
    observacao: txt(r.observacao),
    valor: entrada ? num(r.preco) : num(r.valorAbastecimento),
    lote: entrada ? txt(r.lote) : txt(origem.lote),
    precoLitro: entrada ? num(r.precoLitro) : num(origem.precoLitro),
  };
  const busca = normalizarBusca([
    m.item, m.operador, m.frentista, m.autor, m.obra, m.local, m.motivo, m.observacao, m.lote, m.id,
    data ? dataCurta.format(data) : '', m.km != null ? String(m.km) : '',
  ].join(' '));
  return { ...m, busca };
}

/** Intervalo [inicio, fim) do período; nulo nas pontas abertas. `de`/`ate` são AAAA-MM-DD (o dia `ate` entra inteiro). */
export function intervaloPeriodo(periodo: Periodo, agora: Date, de = '', ate = ''): { inicio: Date | null; fim: Date | null } {
  const dia = (y: number, m: number, d: number) => new Date(y, m, d);
  const y = agora.getFullYear(); const mo = agora.getMonth(); const d = agora.getDate();
  switch (periodo) {
    case 'hoje': return { inicio: dia(y, mo, d), fim: null };
    case '7d': return { inicio: dia(y, mo, d - 6), fim: null };
    case '30d': return { inicio: dia(y, mo, d - 29), fim: null };
    case 'mes': return { inicio: dia(y, mo, 1), fim: null };
    case 'mesPassado': return { inicio: dia(y, mo - 1, 1), fim: dia(y, mo, 1) };
    case 'ano': return { inicio: dia(y, 0, 1), fim: null };
    case 'personalizado': {
      const p = (s: string) => { const [a, b, c] = s.split('-').map(Number); return a && b && c ? dia(a, b - 1, c) : null; };
      const fim = p(ate);
      return { inicio: p(de), fim: fim ? dia(fim.getFullYear(), fim.getMonth(), fim.getDate() + 1) : null };
    }
    default: return { inicio: null, fim: null };
  }
}

export interface Filtros { busca: string; periodo: Periodo; de: string; ate: string; tipo: TipoFiltro }

/** Período e busca; o tipo fica à parte para o resumo contar todos os tipos do recorte. */
export function filtrarPeriodoEBusca(lista: Movimento[], f: Filtros, agora: Date) {
  const { inicio, fim } = intervaloPeriodo(f.periodo, agora, f.de, f.ate);
  const termos = normalizarBusca(f.busca).split(' ').filter(Boolean);
  return lista.filter((m) => {
    if ((inicio || fim) && !m.data) return false;
    if (inicio && m.data && m.data < inicio) return false;
    if (fim && m.data && m.data >= fim) return false;
    return termos.every((t) => m.busca.includes(t));
  });
}

export function filtrarTipo(lista: Movimento[], tipo: TipoFiltro) {
  return tipo === 'todos' ? lista : lista.filter((m) => m.tipo === tipo);
}

export type Resumo = Record<TipoMovimento, { quantidade: number; litros: number; valor: number }>;

export function resumir(lista: Movimento[]): Resumo {
  const vazio = () => ({ quantidade: 0, litros: 0, valor: 0 });
  const resumo: Resumo = { saida: vazio(), entrada: vazio(), ajuste: vazio(), fora: vazio() };
  for (const m of lista) {
    const r = resumo[m.tipo];
    r.quantidade += 1; r.litros += m.litros ?? 0; r.valor += m.valor ?? 0;
  }
  return resumo;
}

/** Data do formulário de substituição: o minuto do ajuste, ou o anterior se o ajuste caiu no segundo zero (tem de ficar antes dele). */
export function dataAntesDoAjuste(data: Date) {
  const minuto = new Date(data); minuto.setSeconds(0, 0);
  if (minuto.getTime() === data.getTime()) minuto.setMinutes(minuto.getMinutes() - 1);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${minuto.getFullYear()}-${p(minuto.getMonth() + 1)}-${p(minuto.getDate())}T${p(minuto.getHours())}:${p(minuto.getMinutes())}`;
}

export function urlSubstituirAjustes(ids: string[], primeiro: Date) {
  return `/logistica/combustivel/registros/novo?ajustes=${ids.join(',')}&data=${dataAntesDoAjuste(primeiro)}`;
}
