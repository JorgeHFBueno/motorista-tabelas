// Escritório › Controle (2026-12-14): os gastos da estadia dos mestres nas obras — aluguel, água, luz, telefone e
// alimentação —, cada um com obra (obras-v2) e mestre (lista do CronoObra), valor, vencimento e se já foi pago.
// Nada é obrigatório (decisão do responsável). Ao criar, o lançamento pode se repetir por mês ou por semana, de 0 a 60
// vezes: cada repetição vira um lançamento próprio, ligado aos outros pela série.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/escritorio-controle.md. Regras puras (sem Firebase), para os testes.
import { parsePtBrNumber } from '../../utils/bombasDomain';

export type PessoaRef = { uid: string; nome: string };

/** Os tipos, na ordem da tela, com a cor da pílula (sem roxo). '' = sem tipo. */
export const TIPOS = {
  aluguel: { rotulo: 'Aluguel', cor: '#2F6B98' },
  agua: { rotulo: 'Água', cor: '#2A9DB5' },
  luz: { rotulo: 'Luz', cor: '#E7B416' },
  telefone: { rotulo: 'Telefone', cor: '#2E9D6F' },
  alimentacao: { rotulo: 'Alimentação', cor: '#E07A3C' },
  outro: { rotulo: 'Outro', cor: '#7A8793' },
} as const;
export type Tipo = keyof typeof TIPOS;
export const SEM_TIPO = { rotulo: 'Sem tipo', cor: '#9AA5B1' } as const;
export const tipoInfo = (t: Tipo | '') => (t ? TIPOS[t] : SEM_TIPO);

/** Onde foi pago (2026-12-16): pelo caixa ou pelo banco. '' = não informado (ou a pagar). */
export const PAGO_NO = { caixa: 'Caixa', banco: 'Banco' } as const;
export type PagoNo = keyof typeof PAGO_NO;

export type Lancamento = {
  id: string;
  tipo: Tipo | '';
  /** ID em obras-v2 ('' = sem obra) e o nome na hora de gravar (a obra pode sair da lista quando finaliza). */
  obraId: string;
  obraNome: string;
  /** ID em monday-mestres ('' = sem mestre) e o nome na hora de gravar. */
  mestreId: string;
  mestreNome: string;
  descricao: string;
  /** Em reais; null = não informado. */
  valor: number | null;
  /** AAAA-MM-DD ou ''. */
  vencimento: string;
  /** AAAA-MM-DD de quando foi pago; '' = a pagar. */
  pagoEm: string;
  /** Pago no caixa ou no banco; '' = não informado (sempre '' quando a pagar). */
  pagoNo: PagoNo | '';
  /** '' = lançamento único; senão, o ID do primeiro lançamento da série, e a posição nela (0 = o primeiro). */
  serieId: string;
  serieOrdem: number;
  criadoPor: PessoaRef | null;
  atualizadoPor: PessoaRef | null;
};

export type Repetir = 'mes' | 'semana';

export type LancamentoForm = {
  tipo: Tipo | '';
  obraId: string;
  obraNome: string;
  mestreId: string;
  mestreNome: string;
  descricao: string;
  /** Como a pessoa digita ("1.500,00"). */
  valor: string;
  vencimento: string;
  pagoEm: string;
  pagoNo: PagoNo | '';
  repetir: Repetir;
  /** Quantas vezes se repete depois do primeiro (0 = único). Só ao criar. */
  vezes: number;
};

export const LIMITES = { descricao: 500, nome: 200, id: 100, vezes: 60 } as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const data = (v: unknown) => (DATA.test(texto(v)) ? texto(v) : '');
const pessoa = (v: unknown): PessoaRef | null => {
  const p = v as Partial<PessoaRef> | null;
  return p && typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};

/** Hoje em AAAA-MM-DD, no fuso de quem usa a tela. */
export function hojeIso(agora = new Date()): string {
  const d = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 10);
}

export const formVazio = (vencimento = ''): LancamentoForm => ({
  tipo: '', obraId: '', obraNome: '', mestreId: '', mestreNome: '', descricao: '', valor: '', vencimento, pagoEm: '', pagoNo: '', repetir: 'mes', vezes: 0,
});

const valorParaCampo = (v: number | null) => (v == null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export const lancamentoParaForm = (l: Lancamento): LancamentoForm => ({
  tipo: l.tipo, obraId: l.obraId, obraNome: l.obraNome, mestreId: l.mestreId, mestreNome: l.mestreNome, descricao: l.descricao,
  valor: valorParaCampo(l.valor), vencimento: l.vencimento, pagoEm: l.pagoEm, pagoNo: l.pagoNo, repetir: 'mes', vezes: 0,
});

export function lancamentoDoDocumento(id: string, d: Record<string, unknown>): Lancamento {
  const ordem = d.serieOrdem;
  return {
    id,
    tipo: Object.keys(TIPOS).includes(texto(d.tipo)) ? d.tipo as Tipo : '',
    obraId: texto(d.obraId), obraNome: texto(d.obraNome),
    mestreId: texto(d.mestreId), mestreNome: texto(d.mestreNome),
    descricao: texto(d.descricao),
    valor: typeof d.valor === 'number' && Number.isFinite(d.valor) ? d.valor : null,
    vencimento: data(d.vencimento),
    pagoEm: data(d.pagoEm),
    pagoNo: data(d.pagoEm) && Object.keys(PAGO_NO).includes(texto(d.pagoNo)) ? d.pagoNo as PagoNo : '',
    serieId: texto(d.serieId),
    serieOrdem: typeof ordem === 'number' && Number.isInteger(ordem) && ordem >= 0 ? ordem : 0,
    criadoPor: pessoa(d.criadoPor),
    atualizadoPor: pessoa(d.atualizadoPor),
  };
}

/** Valor digitado → reais (null = vazio); NaN = inválido. */
export function valorDoCampo(v: string): number | null {
  if (!v.trim()) return null;
  const n = parsePtBrNumber(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : Number.NaN;
}

/** O que impede gravar ('' = pode). Nada é obrigatório; só o que foi digitado precisa fazer sentido. */
export function validarLancamento(f: LancamentoForm): string {
  if (Number.isNaN(valorDoCampo(f.valor))) return 'Valor inválido. Use, por exemplo, 1.500,00.';
  if (f.vencimento && !DATA.test(f.vencimento)) return 'Vencimento inválido.';
  if (f.pagoEm && !DATA.test(f.pagoEm)) return 'Data de pagamento inválida.';
  if (!Number.isInteger(f.vezes) || f.vezes < 0 || f.vezes > LIMITES.vezes) return `Repetir de 0 a ${LIMITES.vezes} vezes.`;
  if (f.vezes > 0 && !f.vencimento) return 'Para repetir, informe o vencimento do primeiro.';
  return '';
}

/** Os campos gravados a partir do formulário (sem a série nem as assinaturas). */
export function camposDoForm(f: LancamentoForm) {
  return {
    tipo: f.tipo,
    obraId: f.obraId.slice(0, LIMITES.id), obraNome: f.obraId ? f.obraNome.slice(0, LIMITES.nome) : '',
    mestreId: f.mestreId.slice(0, LIMITES.id), mestreNome: f.mestreId ? f.mestreNome.slice(0, LIMITES.nome) : '',
    descricao: f.descricao.trim().slice(0, LIMITES.descricao),
    valor: valorDoCampo(f.valor),
    vencimento: f.vencimento,
    pagoEm: f.pagoEm,
    pagoNo: f.pagoEm ? f.pagoNo : '',
  };
}

const partes = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const diasNoMes = (a: number, m: number) => new Date(a, m, 0).getDate();

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(dia: string, n: number): string {
  const [a, m, d] = partes(dia);
  const r = new Date(a, m - 1, d + n);
  return iso(r.getFullYear(), r.getMonth() + 1, r.getDate());
}

/** Soma meses mantendo o dia; sem esse dia no mês, o último (31/01 + 1 → 28/02; + 2 → 31/03). */
export function somarMeses(dia: string, n: number): string {
  const [a, m, d] = partes(dia);
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return iso(ano, mes, Math.min(d, diasNoMes(ano, mes)));
}

/** Os vencimentos da série: o primeiro e mais `vezes` repetições, por mês ou por semana. */
export function vencimentosDaSerie(primeiro: string, repetir: Repetir, vezes: number): string[] {
  if (!primeiro) return [''];
  return Array.from({ length: vezes + 1 }, (_, i) => (repetir === 'mes' ? somarMeses(primeiro, i) : somarDias(primeiro, i * 7)));
}

/** "Este e os seguintes" da série (ou só ele, se for único). */
export function esteEOsSeguintes(lista: readonly Lancamento[], l: Lancamento): Lancamento[] {
  if (!l.serieId) return [l];
  return lista.filter((x) => x.serieId === l.serieId && x.serieOrdem >= l.serieOrdem);
}

// ---------------------------------------------------------------- situação e ordem

export type Situacao = 'pago' | 'vencido' | 'aPagar';
export const SITUACOES: Record<Situacao, string> = { aPagar: 'A pagar', vencido: 'Vencido', pago: 'Pago' };

export function situacao(l: Lancamento, hoje: string): Situacao {
  if (l.pagoEm) return 'pago';
  return l.vencimento && l.vencimento < hoje ? 'vencido' : 'aPagar';
}

/** Por vencimento (sem data no fim), depois tipo e obra. */
export function ordenar(lista: readonly Lancamento[]): Lancamento[] {
  return [...lista].sort((a, b) => (a.vencimento || '9999').localeCompare(b.vencimento || '9999')
    || Object.keys(TIPOS).indexOf(a.tipo) - Object.keys(TIPOS).indexOf(b.tipo)
    || a.obraNome.localeCompare(b.obraNome, 'pt-BR'));
}

/** A obra curta: a sigla, quando o nome gravado é "SIGLA — Nome" (o rótulo das obras na tela). */
export const obraCurta = (nome: string) => nome.split(' — ')[0];

/** O texto da pílula: a descrição ou o tipo, e a obra curta. */
export function titulo(l: Lancamento): string {
  const base = l.descricao || tipoInfo(l.tipo).rotulo;
  return l.obraNome && !l.descricao ? `${base} · ${obraCurta(l.obraNome)}` : base;
}

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBr = (v: string) => (v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '—');

// ---------------------------------------------------------------- calendário

export type FiltroPago = 'todos' | PagoNo;

/** O dia no painel ao lado do calendário: todos os lançamentos (pagos ou não) ou só os pagos no caixa / no banco, e a soma. */
export function doDiaFiltrado(itens: readonly Lancamento[], filtro: FiltroPago): { itens: Lancamento[]; total: number } {
  const vistos = filtro === 'todos' ? [...itens] : itens.filter((l) => l.pagoEm && l.pagoNo === filtro);
  return { itens: vistos, total: vistos.reduce((s, l) => s + (l.valor ?? 0), 0) };
}

/** Os 42 dias (6 semanas, de segunda a domingo) que mostram o mês AAAA-MM. */
export function diasDoMes(mes: string): string[] {
  const [a, m] = mes.split('-').map(Number);
  const primeiro = new Date(a, m - 1, 1);
  const recuo = (primeiro.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => somarDias(iso(a, m, 1), i - recuo));
}

export function somarMesesAoMes(mes: string, n: number): string {
  return somarMeses(`${mes}-01`, n).slice(0, 7);
}

export function porDia(lista: readonly Lancamento[]): Map<string, Lancamento[]> {
  const mapa = new Map<string, Lancamento[]>();
  for (const l of ordenar(lista)) {
    if (!l.vencimento) continue;
    mapa.set(l.vencimento, [...(mapa.get(l.vencimento) ?? []), l]);
  }
  return mapa;
}

// ---------------------------------------------------------------- período, filtros e agrupamentos

/** Mês AAAA-MM, ano AAAA ou tudo. Sem vencimento, só entra em "tudo". */
export type Periodo = { tipo: 'mes'; mes: string } | { tipo: 'ano'; ano: string } | { tipo: 'tudo' };

export function noPeriodo(l: Lancamento, p: Periodo): boolean {
  if (p.tipo === 'tudo') return true;
  if (!l.vencimento) return false;
  return p.tipo === 'mes' ? l.vencimento.startsWith(`${p.mes}-`) : l.vencimento.startsWith(`${p.ano}-`);
}

export function rotuloPeriodo(p: Periodo): string {
  if (p.tipo === 'tudo') return 'Tudo';
  if (p.tipo === 'ano') return p.ano;
  const [a, m] = p.mes.split('-').map(Number);
  const nome = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

export function moverPeriodo(p: Periodo, n: number): Periodo {
  if (p.tipo === 'mes') return { tipo: 'mes', mes: somarMesesAoMes(p.mes, n) };
  if (p.tipo === 'ano') return { tipo: 'ano', ano: String(Number(p.ano) + n) };
  return p;
}

export type Filtros = { busca: string; tipo: Tipo | '' | 'todos'; obraId: string | null; mestreId: string | null; situacao: Situacao | '' };
export const SEM_FILTROS: Filtros = { busca: '', tipo: 'todos', obraId: null, mestreId: null, situacao: '' };

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** obraId/mestreId: null = todas; '' = os sem obra/mestre. */
export function filtrar(lista: readonly Lancamento[], f: Filtros, hoje: string): Lancamento[] {
  const termo = semAcento(f.busca.trim());
  return lista.filter((l) => (f.tipo === 'todos' || l.tipo === f.tipo)
    && (f.obraId == null || l.obraId === f.obraId)
    && (f.mestreId == null || l.mestreId === f.mestreId)
    && (!f.situacao || situacao(l, hoje) === f.situacao)
    && (!termo || semAcento([l.descricao, l.obraNome, l.mestreNome, tipoInfo(l.tipo).rotulo].join(' ')).includes(termo)));
}

export type Grupo = {
  chave: string;
  rotulo: string;
  quantidade: number;
  total: number;
  pago: number;
  aPagar: number;
  vencido: number;
  /** Total por tipo ('' = sem tipo). */
  porTipo: Partial<Record<Tipo | '', number>>;
};

/** Soma por obra, mestre ou tipo; do maior total para o menor, com os "sem" no fim. */
export function agrupar(lista: readonly Lancamento[], por: 'obra' | 'mestre' | 'tipo', hoje: string): Grupo[] {
  const grupos = new Map<string, Grupo>();
  for (const l of lista) {
    const chave = por === 'obra' ? l.obraId : por === 'mestre' ? l.mestreId : l.tipo;
    const rotulo = por === 'obra' ? (l.obraNome || 'Sem obra') : por === 'mestre' ? (l.mestreNome || 'Sem mestre') : tipoInfo(l.tipo).rotulo;
    const g = grupos.get(chave) ?? { chave, rotulo, quantidade: 0, total: 0, pago: 0, aPagar: 0, vencido: 0, porTipo: {} };
    const v = l.valor ?? 0;
    const s = situacao(l, hoje);
    g.quantidade += 1;
    g.total += v;
    if (s === 'pago') g.pago += v; else g.aPagar += v;
    if (s === 'vencido') g.vencido += v;
    g.porTipo[l.tipo] = (g.porTipo[l.tipo] ?? 0) + v;
    grupos.set(chave, g);
  }
  return [...grupos.values()].sort((a, b) => Number(!a.chave) - Number(!b.chave) || b.total - a.total || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}

/** Perto de vencer: os vencidos e os a pagar que vencem até `dias` dias a partir de hoje. */
export function pertoDeVencer(lista: readonly Lancamento[], hoje: string, dias: number): { vencidos: Lancamento[]; proximos: Lancamento[] } {
  const limite = somarDias(hoje, dias);
  const abertos = ordenar(lista.filter((l) => !l.pagoEm && l.vencimento));
  return {
    vencidos: abertos.filter((l) => l.vencimento < hoje),
    proximos: abertos.filter((l) => l.vencimento >= hoje && l.vencimento <= limite),
  };
}

/** Faltam N dias / vence hoje / venceu há N dias. */
export function prazo(vencimento: string, hoje: string): string {
  const [a1, m1, d1] = partes(hoje);
  const [a2, m2, d2] = partes(vencimento);
  const n = Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
  if (n === 0) return 'vence hoje';
  if (n === 1) return 'vence amanhã';
  if (n > 0) return `vence em ${n} dias`;
  return n === -1 ? 'venceu ontem' : `venceu há ${-n} dias`;
}
