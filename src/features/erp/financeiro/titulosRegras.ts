// Títulos do ERP com dados reais (Módulo 2 — Financeiro, parte 1, 2026-12-10): as regras puras das telas de /erp/titulos (consulta e
// ficha), sem Firebase, para os testes. O título vive em erp-titulos/{codigo} e é gravado pelas Functions erpTituloGravar,
// erpTituloCancelar e erpTituloExcluir (functions/erpTitulos.ts, que confere de novo). The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md
// ("Projeto do banco do Financeiro") e 01_FIRESTORE/COLECOES/erp-financeiro.md.

export type Item = Record<string, string>;
export type RateioTitulo = { plano: string; centro: string; subcentro: string; valor: number };
export type BaixaTitulo = { recibo: string; data: string; conta: string; valor: number; juros: number; multa: number; desconto: number };
export type SituacaoFinanceira = 'aberto' | 'parcial' | 'baixado' | 'cancelado';
export type TituloErp = {
  codigo: string; tipo: 'P' | 'R'; empresa: string; pessoa: string; nomePessoa: string; numero: string; sequencia: number; parcelas: number; grupo: string;
  tipoDocumento: string; situacao: string; emissao: string; vencimento: string; programacao: string; valor: number; historico: string;
  linhaDigitavel: string; banco: string; meio: string; condicao: string; descontoPontualidade: number; multa: number; juros: number; competencia: string;
  referencia: { tipo: string; numero: string }; rateio: RateioTitulo[]; baixas: BaixaTitulo[]; saldo: number; situacaoFinanceira: SituacaoFinanceira;
  cancelamento: { motivo: string; quando: string; uid: string } | null; importadoEm?: unknown;
};
/** Uma linha da consulta: o que a lista dos abertos guarda (e o que se tira do título inteiro, na consulta por período). */
export type LinhaTitulo = {
  codigo: string; tipo: 'P' | 'R'; empresa: string; pessoa: string; nomePessoa: string; numero: string; sequencia: number; parcelas: number;
  tipoDocumento: string; situacao: string; emissao: string; vencimento: string; programacao: string; valor: number; saldo: number; banco: string;
  planos: string[]; centros: string[]; historico: string; situacaoFinanceira: SituacaoFinanceira;
};

export const AVISO_TITULOS_REAL = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for gravado aqui é teste e será substituído na puxada real.';

export const linhaDoTitulo = (t: TituloErp, tipo?: 'P' | 'R'): LinhaTitulo => ({
  codigo: t.codigo, tipo: tipo ?? t.tipo, empresa: t.empresa, pessoa: t.pessoa, nomePessoa: t.nomePessoa, numero: t.numero, sequencia: t.sequencia,
  parcelas: t.parcelas, tipoDocumento: t.tipoDocumento, situacao: t.situacao, emissao: t.emissao, vencimento: t.vencimento, programacao: t.programacao,
  valor: t.valor, saldo: t.saldo, banco: t.banco, planos: [...new Set(t.rateio.map((l) => l.plano))], centros: [...new Set(t.rateio.map((l) => l.centro).filter(Boolean))],
  historico: t.historico, situacaoFinanceira: t.situacaoFinanceira,
});

// ---------------- números e datas

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
/** "1.234,56" ou "1234.56" → 1234.56; vazio ou inválido → NaN. */
export function lerValor(t: string): number {
  const s = t.trim();
  if (!s) return NaN;
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
}
export const valorCampo = (v: number) => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
const maisDias = (dia: string, dias: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

/** Os dias de cada parcela pela condição (a mesma regra da Function): a lista ('7/15/21') ou o intervalo vezes a parcela. */
export function diasDaCondicao(condicao: Item | undefined): number[] | null {
  if (!condicao) return null;
  const n = Number(condicao.parcelas);
  if (!Number.isInteger(n) || n < 1 || !/^\d+(\/\d+)*$/.test(condicao.intervalo ?? '')) return null;
  const dias = condicao.intervalo.split('/').map(Number);
  if (dias.length === 1) return Array.from({ length: n }, (_, k) => dias[0] * (k + 1));
  return dias.length === n ? dias : null;
}
/** As parcelas que a Function vai gravar (prévia na ficha): valores iguais, a última com a diferença dos centavos. */
export function parcelasPrevistas(condicao: Item | undefined, valor: number, emissao: string): Array<{ vencimento: string; valor: number }> {
  const dias = diasDaCondicao(condicao);
  if (!dias || !(valor > 0) || !emissao) return [];
  const base = Math.floor((valor / dias.length) * 100) / 100;
  return dias.map((d, k) => ({ vencimento: maisDias(emissao, d), valor: k === dias.length - 1 ? r2(valor - base * (dias.length - 1)) : base }));
}

export const vencido = (l: Pick<LinhaTitulo, 'saldo' | 'programacao' | 'vencimento' | 'situacaoFinanceira'>, hoje: string) =>
  (l.situacaoFinanceira === 'aberto' || l.situacaoFinanceira === 'parcial') && l.saldo > 0 && (l.programacao || l.vencimento) < hoje;

// ---------------- consulta

export type FiltroTitulos = {
  tipo: '' | 'P' | 'R'; abertos: '0' | '1'; empresa: string; pessoa: string; qualquer: string; numero: string; valorDe: string; valorAte: string;
  de: string; ate: string; periodo: 'emissao' | 'vencimento' | 'programacao'; banco: string; situacao: string; plano: string; centro: string; tipoDocumento: string;
};
export const FILTRO_TITULOS: FiltroTitulos = {
  tipo: 'P', abertos: '1', empresa: '', pessoa: '', qualquer: '', numero: '', valorDe: '', valorAte: '', de: '', ate: '', periodo: 'vencimento',
  banco: '', situacao: '', plano: '', centro: '', tipoDocumento: '',
};

/**
 * O que a consulta "Geral" pede ao banco: por período (emissão ou vencimento; a programação usa o vencimento) ou por pessoa. Sem
 * período nem pessoa, não busca (a mensagem diz o que falta).
 */
export function buscaGeral(f: FiltroTitulos): { campo: 'emissao' | 'vencimento' | 'pessoa'; de: string; ate: string; pessoa: string } | string {
  if (f.de && f.ate && f.de > f.ate) return 'O período começa depois de terminar.';
  if (f.de || f.ate) return { campo: f.periodo === 'emissao' ? 'emissao' : 'vencimento', de: f.de || '2000-01-01', ate: f.ate || '2100-12-31', pessoa: '' };
  if (f.pessoa) return { campo: 'pessoa', de: '', ate: '', pessoa: f.pessoa };
  return 'Na consulta Geral, informe o período (Mais Opções) ou o cliente.';
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Os filtros da consulta sobre as linhas (vindas da lista dos abertos ou da busca no banco), na ordem do vencimento. */
export function filtrarTitulos(linhas: LinhaTitulo[], f: FiltroTitulos): LinhaTitulo[] {
  const de = lerValor(f.valorDe);
  const ate = lerValor(f.valorAte);
  const q = semAcento(f.qualquer.trim());
  const dataDe = (l: LinhaTitulo) => (f.periodo === 'emissao' ? l.emissao : f.periodo === 'programacao' ? l.programacao || l.vencimento : l.vencimento);
  return linhas.filter((l) => (!f.tipo || l.tipo === f.tipo)
    && (f.abertos !== '1' || l.situacaoFinanceira === 'aberto' || l.situacaoFinanceira === 'parcial')
    && (!f.empresa || l.empresa === f.empresa) && (!f.pessoa || l.pessoa === f.pessoa)
    && (!f.numero.trim() || l.numero === f.numero.trim().toUpperCase())
    && (!q || semAcento(l.numero).includes(q) || semAcento(l.historico).includes(q) || semAcento(l.nomePessoa).includes(q) || String(l.valor) === q.replace(/\./g, '').replace(',', '.'))
    && (Number.isNaN(de) || l.valor >= de) && (Number.isNaN(ate) || l.valor <= ate)
    && (!f.de || dataDe(l) >= f.de) && (!f.ate || dataDe(l) <= f.ate)
    && (!f.banco || l.banco === f.banco) && (!f.situacao || l.situacao === f.situacao) && (!f.tipoDocumento || l.tipoDocumento === f.tipoDocumento)
    && (!f.plano || l.planos.includes(f.plano)) && (!f.centro || l.centros.includes(f.centro)))
    .sort((a, b) => (a.programacao || a.vencimento).localeCompare(b.programacao || b.vencimento) || Number(a.codigo) - Number(b.codigo));
}

// ---------------- ficha

export type LinhaRateio = { plano: string; centro: string; subcentro: string; valor: string };
export type FormTitulo = {
  tipo: 'P' | 'R'; empresa: string; linhaDigitavel: string; pessoa: string; numero: string; tipoDocumento: string; situacao: string; emissao: string;
  vencimento: string; programacao: string; valor: string; historico: string; banco: string; condicao: string; meio: string; referenciarTipo: string;
  referenciarNumero: string; descontoPontualidade: string; multa: string; juros: string; competencia: string;
};
export const FORM_VAZIO = (hoje: string): FormTitulo => ({
  tipo: 'P', empresa: '', linhaDigitavel: '', pessoa: '', numero: '', tipoDocumento: '', situacao: '', emissao: hoje, vencimento: '', programacao: '',
  valor: '', historico: '', banco: '', condicao: '', meio: '', referenciarTipo: 'NF', referenciarNumero: '', descontoPontualidade: '', multa: '', juros: '', competencia: '',
});

export const formDoTitulo = (t: TituloErp): { f: FormTitulo; rateio: LinhaRateio[] } => ({
  f: {
    tipo: t.tipo, empresa: t.empresa, linhaDigitavel: t.linhaDigitavel, pessoa: t.pessoa, numero: t.numero, tipoDocumento: t.tipoDocumento, situacao: t.situacao,
    emissao: t.emissao, vencimento: t.vencimento, programacao: t.programacao, valor: valorCampo(t.valor), historico: t.historico, banco: t.banco, condicao: '',
    meio: t.meio, referenciarTipo: t.referencia?.tipo || 'NF', referenciarNumero: t.referencia?.numero ?? '', descontoPontualidade: valorCampo(t.descontoPontualidade),
    multa: valorCampo(t.multa), juros: valorCampo(t.juros), competencia: t.competencia,
  },
  rateio: t.rateio.map((l) => ({ ...l, valor: valorCampo(l.valor) })),
});

/** O título que vai para a Function (números com ponto), ou a mensagem do primeiro problema que a tela já vê. */
export function tituloDaFicha(f: FormTitulo, rateio: LinhaRateio[], novo: boolean): Record<string, unknown> | string {
  const valor = lerValor(f.valor);
  if (!f.empresa) return 'Escolha a empresa.';
  if (!f.pessoa) return 'Escolha o cliente/fornecedor.';
  if (!f.numero.trim()) return 'Informe o número do título.';
  if (!(valor > 0)) return 'Informe o valor do documento.';
  if (!f.vencimento && !(novo && f.condicao)) return 'Informe o vencimento ou a condição de pagamento.';
  const linhas = rateio.map((l) => ({ plano: l.plano, centro: l.centro, subcentro: l.subcentro, valor: lerValor(l.valor) }));
  if (!linhas.length || !linhas[0].plano) return 'Escolha o plano de contas.';
  if (linhas.some((l) => !(l.valor > 0))) return 'Informe o valor de cada linha dos centros de custo.';
  if (Math.abs(r2(linhas.reduce((s, l) => s + l.valor, 0)) - r2(valor)) > 0.005) return 'Os centros de custo não somam o valor do documento.';
  const n = (t: string) => { const v = lerValor(t); return Number.isNaN(v) ? 0 : v; };
  return {
    tipo: f.tipo, empresa: f.empresa, pessoa: f.pessoa, numero: f.numero.trim(), tipoDocumento: f.tipoDocumento, situacao: f.situacao, emissao: f.emissao,
    vencimento: novo && f.condicao ? '' : f.vencimento, programacao: f.programacao, valor: r2(valor), historico: f.historico.trim(), linhaDigitavel: f.linhaDigitavel,
    banco: f.banco, meio: f.meio, condicao: novo ? f.condicao : '', descontoPontualidade: n(f.descontoPontualidade), multa: n(f.multa), juros: n(f.juros),
    competencia: f.competencia, referencia: { tipo: f.referenciarNumero.trim() ? f.referenciarTipo : '', numero: f.referenciarNumero.trim() },
    rateio: linhas.map((l) => ({ ...l, valor: r2(l.valor) })),
  };
}

/** "código - descrição" para as opções dos catálogos. */
export const opcao = (i: Item | undefined, campo = 'descricao') => (i ? `${i.codigo} - ${i[campo] ?? ''}` : '');
