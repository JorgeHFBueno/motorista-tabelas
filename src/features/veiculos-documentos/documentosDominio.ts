// Documentos do veículo (2026-12-04): IPVA, tacógrafo e AET de cada veículo, abertos pelo botão "Documentos" do detalhe
// do veículo (/mecanica/veiculos/:id). Contrato: The Manuscript, 01_FIRESTORE/COLECOES/veiculos-documentos.md.
// Regras puras (sem Firebase), para os testes. Outros tipos (licenciamento, seguro...) entram na lista TIPOS.

export type PessoaRef = { uid: string; nome: string };
export type TipoDocumento = 'ipva' | 'tacografo' | 'aet';
export type Esfera = 'federal' | 'estadual';

export const TIPOS: readonly { chave: TipoDocumento; rotulo: string }[] = [
  { chave: 'ipva', rotulo: 'IPVA' },
  { chave: 'tacografo', rotulo: 'Tacógrafo' },
  { chave: 'aet', rotulo: 'AET (Autorização Especial de Trânsito)' },
];

export const ESFERAS: readonly { chave: Esfera; rotulo: string }[] = [
  { chave: 'federal', rotulo: 'Federal' },
  { chave: 'estadual', rotulo: 'Estadual' },
];

export type DocumentoVeiculo = {
  id: string;
  veiculoId: string;
  tipo: TipoDocumento;
  /** AAAA-MM-DD, ou '' sem data. */
  vencimento: string;
  /** Aviso "A confirmar data": não se sabe se a data é a certa (ex.: tacógrafo, vencimento ou última aferição). */
  dataAConfirmar: boolean;
  /** IPVA: o exercício. */
  ano: number | null;
  /** IPVA: valor em centavos. */
  valorCentavos: number | null;
  /** IPVA: AAAA-MM-DD do pagamento, ou ''. */
  dataPagamento: string;
  /** AET: federal ou estadual. */
  esfera: Esfera | null;
  /** AET: o implemento do conjunto (placa ou descrição). */
  implemento: string;
  /** AET pedida e ainda não aprovada. */
  aguardandoAprovacao: boolean;
  observacao: string;
  criadoPor: PessoaRef | null;
  atualizadoPor: PessoaRef | null;
};

export type DocumentoForm = {
  tipo: TipoDocumento;
  vencimento: string;
  dataAConfirmar: boolean;
  ano: string;
  valor: string;
  dataPagamento: string;
  esfera: Esfera | '';
  implemento: string;
  aguardandoAprovacao: boolean;
  observacao: string;
};

/** Os campos de um documento como vão para o Firestore (sem id, veículo e assinaturas). */
export type CamposDocumento = Omit<DocumentoVeiculo, 'id' | 'veiculoId' | 'criadoPor' | 'atualizadoPor'>;

export const LIMITES = { implemento: 60, observacao: 1000, anoMin: 1990, anoMax: 2100 } as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const dataOuVazia = (v: unknown) => (DATA.test(texto(v)) ? texto(v) : '');
const inteiro = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : null);
const pessoa = (v: unknown): PessoaRef | null => {
  const p = v as Partial<PessoaRef> | null;
  return p && typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};
const ehTipo = (v: unknown): v is TipoDocumento => TIPOS.some((t) => t.chave === v);
const ehEsfera = (v: unknown): v is Esfera => ESFERAS.some((e) => e.chave === v);

/** Hoje em AAAA-MM-DD, no fuso de quem usa a tela. */
export function hojeIso(agora = new Date()): string {
  const d = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 10);
}

/** Documento lido do Firestore; tipo desconhecido (de uma versão mais nova) volta null e não aparece. */
export function documentoDoFirestore(id: string, d: Record<string, unknown>): DocumentoVeiculo | null {
  if (!ehTipo(d.tipo)) return null;
  return {
    id,
    veiculoId: texto(d.veiculoId),
    tipo: d.tipo,
    vencimento: dataOuVazia(d.vencimento),
    dataAConfirmar: d.dataAConfirmar === true,
    ano: inteiro(d.ano),
    valorCentavos: inteiro(d.valorCentavos),
    dataPagamento: dataOuVazia(d.dataPagamento),
    esfera: ehEsfera(d.esfera) ? d.esfera : null,
    implemento: texto(d.implemento),
    aguardandoAprovacao: d.aguardandoAprovacao === true,
    observacao: texto(d.observacao),
    criadoPor: pessoa(d.criadoPor),
    atualizadoPor: pessoa(d.atualizadoPor),
  };
}

/** Formulário novo do tipo. O tacógrafo nasce com "A confirmar data" (decisão do responsável, 2026-12-04). */
export const formVazio = (tipo: TipoDocumento, agora = new Date()): DocumentoForm => ({
  tipo,
  vencimento: '',
  dataAConfirmar: tipo === 'tacografo',
  ano: tipo === 'ipva' ? String(agora.getFullYear()) : '',
  valor: '',
  dataPagamento: '',
  esfera: '',
  implemento: '',
  aguardandoAprovacao: false,
  observacao: '',
});

export const documentoParaForm = (d: DocumentoVeiculo): DocumentoForm => ({
  tipo: d.tipo,
  vencimento: d.vencimento,
  dataAConfirmar: d.dataAConfirmar,
  ano: d.ano === null ? '' : String(d.ano),
  valor: d.valorCentavos === null ? '' : centavosParaTexto(d.valorCentavos),
  dataPagamento: d.dataPagamento,
  esfera: d.esfera ?? '',
  implemento: d.implemento,
  aguardandoAprovacao: d.aguardandoAprovacao,
  observacao: d.observacao,
});

/** "1.234,56", "1234,5", "1234.56" ou "1.234" (milhar) → centavos; vazio → null; inválido → NaN. */
export function valorParaCentavos(valor: string): number | null {
  const v = valor.trim().replace(/^R\$\s*/i, '');
  if (!v) return null;
  let normal: string;
  if (v.includes(',')) normal = v.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) normal = v.replace(/\./g, '');
  else normal = v;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return Number.NaN;
  return Math.round(Number(normal) * 100);
}

/** Centavos → "1234,56" (para editar). */
export const centavosParaTexto = (c: number) => (c / 100).toFixed(2).replace('.', ',');

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const moedaBr = (c: number) => moeda.format(c / 100);

/** AAAA-MM-DD → dd/mm/aaaa. */
export const dataBr = (iso: string) => (DATA.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

const dataValida = (v: string) => DATA.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

/** Os campos como vão para o documento: só os do tipo; os outros ficam vazios (null, '' ou false). */
export function camposDoForm(f: DocumentoForm): CamposDocumento {
  const ipva = f.tipo === 'ipva';
  const aet = f.tipo === 'aet';
  const centavos = ipva ? valorParaCentavos(f.valor) : null;
  return {
    tipo: f.tipo,
    vencimento: f.vencimento,
    dataAConfirmar: f.dataAConfirmar,
    ano: ipva && /^\d{4}$/.test(f.ano.trim()) ? Number(f.ano.trim()) : null,
    valorCentavos: centavos !== null && Number.isFinite(centavos) ? centavos : null,
    dataPagamento: ipva ? f.dataPagamento : '',
    esfera: aet && f.esfera ? f.esfera : null,
    implemento: aet ? f.implemento.trim().replace(/\s+/g, ' ') : '',
    aguardandoAprovacao: aet && f.aguardandoAprovacao,
    observacao: f.observacao.trim(),
  };
}

/** O problema do formulário, ou null se pode gravar. */
export function validarDocumento(f: DocumentoForm): string | null {
  if (!ehTipo(f.tipo)) return 'Escolha o tipo do documento.';
  if (f.vencimento && !dataValida(f.vencimento)) return 'Data de vencimento inválida.';
  if (f.tipo === 'ipva') {
    const ano = Number(f.ano.trim());
    if (!/^\d{4}$/.test(f.ano.trim()) || ano < LIMITES.anoMin || ano > LIMITES.anoMax) return 'Informe o ano do IPVA (ex.: 2026).';
    if (Number.isNaN(valorParaCentavos(f.valor))) return 'Valor inválido. Use, por exemplo, 1.234,56.';
    if (f.dataPagamento && !dataValida(f.dataPagamento)) return 'Data de pagamento inválida.';
  }
  if (f.tipo === 'tacografo' && !f.vencimento) return 'Informe a data de vencimento do tacógrafo.';
  if (f.tipo === 'aet') {
    if (!ehEsfera(f.esfera)) return 'Escolha se a AET é federal ou estadual.';
    if (!f.vencimento && !f.aguardandoAprovacao) return 'Informe o vencimento da AET ou marque "Aguardando aprovação".';
    if (f.implemento.trim().length > LIMITES.implemento) return `O implemento tem no máximo ${LIMITES.implemento} caracteres.`;
  }
  if (f.observacao.trim().length > LIMITES.observacao) return `A observação tem no máximo ${LIMITES.observacao} caracteres.`;
  return null;
}

export type Situacao = {
  chave: 'vencido' | 'vence' | 'em-dia' | 'sem-data' | 'pago' | 'aguardando';
  rotulo: string;
  cor: 'error' | 'warning' | 'success' | 'default' | 'info';
};

/** Dias para avisar antes do vencimento. */
export const DIAS_AVISO = 30;

const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

/** A situação do documento hoje: IPVA pago, AET aguardando, vencido, vence em até 30 dias, em dia ou sem data. */
export function situacaoDocumento(d: Pick<DocumentoVeiculo, 'tipo' | 'vencimento' | 'dataPagamento' | 'aguardandoAprovacao'>, hoje = hojeIso()): Situacao {
  if (d.tipo === 'ipva' && d.dataPagamento) return { chave: 'pago', rotulo: 'Pago', cor: 'success' };
  if (d.tipo === 'aet' && d.aguardandoAprovacao) return { chave: 'aguardando', rotulo: 'Aguardando aprovação', cor: 'info' };
  if (!d.vencimento) return { chave: 'sem-data', rotulo: 'Sem data', cor: 'default' };
  const dias = diasEntre(hoje, d.vencimento);
  if (dias < 0) return { chave: 'vencido', rotulo: 'Vencido', cor: 'error' };
  if (dias <= DIAS_AVISO) return { chave: 'vence', rotulo: dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`, cor: 'warning' };
  return { chave: 'em-dia', rotulo: 'Em dia', cor: 'success' };
}

/** O nome do documento na lista: "IPVA 2026", "Tacógrafo", "AET Federal · IRI2453". */
export function tituloDocumento(d: Pick<DocumentoVeiculo, 'tipo' | 'ano' | 'esfera' | 'implemento'>): string {
  if (d.tipo === 'ipva') return d.ano ? `IPVA ${d.ano}` : 'IPVA';
  if (d.tipo === 'tacografo') return 'Tacógrafo';
  const esfera = ESFERAS.find((e) => e.chave === d.esfera)?.rotulo;
  return ['AET', esfera].filter(Boolean).join(' ') + (d.implemento ? ` · ${d.implemento}` : '');
}

/** Na ordem dos TIPOS; dentro do tipo, o IPVA pelo ano e os outros pelo vencimento, os mais novos primeiro. */
export function ordenarDocumentos(lista: readonly DocumentoVeiculo[]): DocumentoVeiculo[] {
  const ordem = (t: TipoDocumento) => TIPOS.findIndex((x) => x.chave === t);
  return [...lista].sort((a, b) => ordem(a.tipo) - ordem(b.tipo)
    || (b.ano ?? 0) - (a.ano ?? 0)
    || b.vencimento.localeCompare(a.vencimento)
    || a.id.localeCompare(b.id));
}
