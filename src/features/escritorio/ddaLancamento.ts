// Escritório › DDA › Lançar no ERP (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/escritorio-dda.md#lançamento): regras da tela sem
// React nem Firebase. A tela pede, o robô simula na tela do Elevor, a pessoa confere e aprova, o robô grava. Quem confere tudo é a
// Function escritorioDdaLancar: aqui só se monta o formulário e se mostra o andamento.
import type { LinhaDda } from './ddaDominio';

export type Caminho = 'titulo' | 'nota' | 'nota_existe' | 'sem_cadastro';
export type Opcao = { codigo: string; nome: string };
/** A NF-e do boleto que ainda não está no ERP. `impedimento` diz o que falta para dar entrada; vazio, dá para pedir. */
export type EntradaDaNota = {
  id: string; numero: string; emissao: string | null; valor: number | null; natureza: string | null; impedimento: string;
  itens: { descricao: string; quantidade: number; unidade: string; valor: number; produto: string | null }[]; parcelas: { vencimento: string; valor: number }[];
};
export type SugestaoLancamento = {
  id: string; caminho: Caminho; nota: { numero: string; onde: 'fiscal' | 'erp' } | null; entrada?: EntradaDaNota | null; emissao: string | null;
  fornecedor: Opcao | null; modelo: { titulo: string; conta: string | null; historico: string } | null;
  /** A nota de serviço deste boleto, do fornecedor que a equipe lança como título avulso. */
  notaServico?: { numero: string } | null;
};
export type Lancador = {
  versao: 1; geradoEm: string; planos: { conta: string; nome: string }[]; centros: (Opcao & { subcentros: Opcao[] })[]; naturezas?: Opcao[]; boletos: SugestaoLancamento[];
};

export type StatusLancamento = 'pedido' | 'simulando' | 'simulado' | 'aprovado' | 'gravando' | 'gravado' | 'erro' | 'incerto' | 'cancelado';
export const STATUS: Record<StatusLancamento, { rotulo: string; cor: 'default' | 'info' | 'warning' | 'success' | 'error' }> = {
  pedido: { rotulo: 'Na fila para simular', cor: 'info' }, simulando: { rotulo: 'Simulando', cor: 'info' }, simulado: { rotulo: 'Conferir a simulação', cor: 'warning' },
  aprovado: { rotulo: 'Aprovado, na fila', cor: 'info' }, gravando: { rotulo: 'Gravando no ERP', cor: 'info' }, gravado: { rotulo: 'Lançado no ERP', cor: 'success' },
  erro: { rotulo: 'Não lançado', cor: 'error' }, incerto: { rotulo: 'Conferir no ERP', cor: 'error' }, cancelado: { rotulo: 'Cancelado', cor: 'default' },
};

export type DadosLancamento = {
  numero: string; sequencia: number; tipoDocumento: 'DEP' | 'COM'; emissao: string; plano: { conta: string; nome: string }; centro: Opcao; subcentro: Opcao | null; historico: string;
};
export type DadosNota = { nota: { id: string; numero: string }; parcelas: { vencimento: string; valor: number }[]; natureza: Opcao; centro: Opcao; subcentro: Opcao | null; dataEntrada: string };
export type LancamentoErp = {
  id: string; tipo: 'titulo' | 'nota'; status: StatusLancamento; versao: number; dados: DadosLancamento | DadosNota; simulacao: { lido: Record<string, string>; avisos: string[] } | null;
  titulo: string | null; mensagem: string; pedidoPor: string; aprovadoPor: string;
};
export type TipoLancamento = LancamentoErp['tipo'];
/** `tipos`: o que o robô grava de verdade; o resto ele só simula. */
export type RoboLancador = { tipos: TipoLancamento[]; vistoEm: Date | null };
/** Sem `tipos` no documento (o robô ainda não passou depois de eles existirem), vale só o título, como na Function. */
export const roboDoDocumento = (d: Record<string, unknown>, vistoEm: Date | null): RoboLancador => ({
  tipos: d.grava !== true ? [] : Array.isArray(d.tipos) ? d.tipos as TipoLancamento[] : ['titulo'], vistoEm,
});
export const roboGrava = (r: RoboLancador | null, tipo: TipoLancamento) => Boolean(r?.tipos.includes(tipo));

const nomeDe = (v: unknown) => String((v as { nome?: string } | null)?.nome ?? '');
export const lancamentoDoDocumento = (id: string, d: Record<string, unknown>): LancamentoErp => ({
  id, tipo: d.tipo === 'nota' ? 'nota' : 'titulo', status: String(d.status) in STATUS ? d.status as StatusLancamento : 'erro', versao: Number(d.versao ?? 0), dados: d.dados as LancamentoErp['dados'],
  simulacao: (d.simulacao as LancamentoErp['simulacao']) ?? null, titulo: typeof d.titulo === 'string' ? d.titulo : null, mensagem: String(d.mensagem ?? ''),
  pedidoPor: nomeDe(d.pedidoPor), aprovadoPor: nomeDe(d.aprovadoPor),
});

/** Por onde o boleto deve entrar no ERP, em uma frase. */
export function textoDoCaminho(s: SugestaoLancamento): string {
  if (s.caminho === 'nota_existe') {
    if (s.nota?.onde === 'erp') return `A nota ${s.nota.numero} já está no ERP, sem este título`;
    if (s.entrada?.impedimento) return `Nota ${s.entrada.numero}, ainda sem entrada: ${s.entrada.impedimento}`;
    return `Existe a nota ${s.nota?.numero ?? ''} no fiscal: ${s.entrada ? 'pronta para dar entrada' : 'o certo é dar entrada nela'}`;
  }
  if (s.caminho === 'nota') return 'Fornecedor que costuma entrar por nota';
  if (s.caminho === 'titulo') return `Fornecedor que já entrou como título avulso${s.notaServico ? `. Há a nota de serviço ${s.notaServico.numero}` : ''}`;
  return 'Fornecedor sem cadastro no ERP';
}
/** Dá para pedir o título avulso daqui? Com nota existente ou sem cadastro, não; boleto sem valor também não. */
export const podeLancar = (b: LinhaDda, s: SugestaoLancamento | undefined) => b.erp?.situacao === 'sem_titulo' && b.valor > 0 && (s?.caminho === 'titulo' || s?.caminho === 'nota');

/** Dá para pedir a entrada da nota daqui? Só com a NF-e no fiscal, fora do ERP e sem impedimento. */
export const podeDarEntrada = (b: LinhaDda, s: SugestaoLancamento | undefined) => b.erp?.situacao === 'sem_titulo' && Boolean(s?.entrada && !s.entrada.impedimento && s.fornecedor);

export type FormLancamento = {
  numero: string; sequencia: string; tipoDocumento: 'DEP' | 'COM'; emissao: string; plano: string; centro: string; subcentro: string; historico: string; semNota: boolean;
};

const numeroLimpo = (n: string) => n.replace(/[^0-9A-Za-z./-]/g, '').replace(/^[^0-9A-Za-z]+/, '').slice(0, 20);

/** O formulário: o que já foi pedido antes; senão, a sugestão do robô. O centro de custo nunca é sugerido: quem escolhe é a pessoa. */
export function formInicial(b: LinhaDda, s: SugestaoLancamento, l: LancamentoErp | undefined, lancador: Lancador): FormLancamento {
  if (l?.dados && l.tipo === 'titulo') {
    const d = l.dados as DadosLancamento;
    return { numero: d.numero, sequencia: String(d.sequencia), tipoDocumento: d.tipoDocumento, emissao: d.emissao, plano: d.plano.conta, centro: d.centro.codigo, subcentro: d.subcentro?.codigo ?? '', historico: d.historico, semNota: false };
  }
  const conta = s.modelo?.conta ?? '';
  return {
    numero: numeroLimpo(b.numero), sequencia: '1', tipoDocumento: 'DEP', emissao: s.emissao && s.emissao <= b.vencimento ? s.emissao : '',
    plano: lancador.planos.some((p) => p.conta === conta) ? conta : '', centro: '', subcentro: '', historico: '', semNota: false,
  };
}

function problemaDoCentro(f: { centro: string; subcentro: string }, lancador: Lancador): string {
  const centro = lancador.centros.find((c) => c.codigo === f.centro);
  if (!centro) return 'Escolha o centro de custo.';
  return centro.subcentros.length && !f.subcentro ? `O centro ${centro.nome} pede a obra, a placa ou a máquina.` : '';
}

/** O que a pessoa confirma antes de pedir o título avulso. A nota de serviço não impede; a de mercadoria tem de entrar como nota. */
export const textoSemNota = (s: SugestaoLancamento) => (s.notaServico
  ? `Conferi: a nota de serviço ${s.notaServico.numero} ainda não está no ERP, e não há nota de mercadoria (NF-e) para este boleto`
  : 'Conferi: não há nota fiscal de mercadoria (NF-e) para este boleto');

/** O primeiro problema do formulário, ou ''. A Function confere de novo. */
export function problemaDoForm(f: FormLancamento, b: LinhaDda, lancador: Lancador): string {
  if (!/^[0-9A-Za-z][0-9A-Za-z./-]{0,19}$/.test(f.numero.trim())) return 'Informe o número do documento (até 20 letras e números).';
  if (!/^[1-9]\d{0,2}$/.test(f.sequencia)) return 'A parcela é um número de 1 a 999.';
  if (!f.emissao) return 'Informe a data de emissão.';
  if (f.emissao > b.vencimento) return 'A emissão não pode ser depois do vencimento.';
  if (!f.plano) return 'Escolha o plano de contas.';
  const centro = problemaDoCentro(f, lancador);
  if (centro) return centro;
  if (f.historico.trim().length < 3) return 'Escreva o histórico.';
  if (!f.semNota) return 'Confirme que não há nota fiscal de mercadoria (NF-e) para este boleto.';
  return '';
}

export const pedidoDoForm = (f: FormLancamento) => ({
  numero: f.numero.trim(), sequencia: Number(f.sequencia), tipoDocumento: f.tipoDocumento, emissao: f.emissao, plano: f.plano, centro: f.centro,
  subcentro: f.subcentro || null, historico: f.historico.trim(), semNota: f.semNota,
});

export type FormNota = { natureza: string; centro: string; subcentro: string; dataEntrada: string; cargaChegou: boolean };

/** O pedido de entrada da nota: a natureza usual do fornecedor vem sugerida; o centro e o dia da chegada são da pessoa. */
export function formNotaInicial(s: SugestaoLancamento, l: LancamentoErp | undefined, lancador: Lancador): FormNota {
  const d = l?.tipo === 'nota' ? l.dados as DadosNota : null;
  const natureza = d?.natureza.codigo ?? s.entrada?.natureza ?? '';
  return {
    natureza: lancador.naturezas?.some((n) => n.codigo === natureza) ? natureza : '', centro: d?.centro.codigo ?? '', subcentro: d?.subcentro?.codigo ?? '', dataEntrada: d?.dataEntrada ?? '', cargaChegou: false,
  };
}

export function problemaDaNota(f: FormNota, s: SugestaoLancamento, lancador: Lancador, hoje: string): string {
  if (!f.natureza) return 'Escolha a natureza da operação.';
  const centro = problemaDoCentro(f, lancador);
  if (centro) return centro;
  if (!f.dataEntrada) return 'Informe o dia em que a mercadoria chegou.';
  if (f.dataEntrada > hoje) return 'A data de entrada não pode ser depois de hoje.';
  if (s.entrada?.emissao && f.dataEntrada < s.entrada.emissao) return 'A data de entrada não pode ser antes da emissão da nota.';
  return f.cargaChegou ? '' : 'Confirme que a mercadoria chegou e foi conferida.';
}

export const pedidoDaNota = (f: FormNota, s: SugestaoLancamento) => ({
  nota: s.entrada?.id ?? '', natureza: f.natureza, centro: f.centro, subcentro: f.subcentro || null, dataEntrada: f.dataEntrada, cargaChegou: f.cargaChegou,
});

/** O robô passa de 5 em 5 minutos no horário dele; mais de 30 sem aparecer, a tela avisa. */
export const roboSumido = (r: RoboLancador | null, agora = Date.now()) => !r?.vistoEm || agora - r.vistoEm.getTime() > 30 * 60_000;

const ROTULOS_LIDO: Record<string, string> = {
  empresa: 'Empresa', fornecedor: 'Fornecedor (código)', nome: 'Fornecedor', numero: 'Número', sequencia: 'Parcela', tipo: 'Tipo de documento', situacao: 'Situação', emissao: 'Emissão', entrada: 'Entrada',
  vencimento: 'Vencimento', programacao: 'Programação', valor: 'Valor', natureza: 'Natureza', plano: 'Plano de contas', centro: 'Centro de custo', historico: 'Histórico', itens: 'Itens', parcelas: 'Parcelas',
};
/** O que o robô leu de volta na tela do ERP, na ordem de conferir. */
export const linhasLidas = (lido: Record<string, string>): [string, string][] =>
  Object.keys(ROTULOS_LIDO).filter((k) => lido[k]).map((k) => [ROTULOS_LIDO[k], lido[k]]);
