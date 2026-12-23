// Escritório › DDA (2026-12-21; The Manuscript, 03_APLICACAO_WEB/25_ESCRITORIO.md#escritoriodda): o retrato que o robô do
// Financeiro envia pela escritorioApi (versão 1, conferida na Function antes de gravar). Regras da tela sem React nem Firebase,
// para serem testadas. Os boletos em aberto de cada empresa são a lista completa do dia do arquivo; "saiu" são os que estavam no
// arquivo anterior e não estão no atual (pagos ou baixados). Nunca há código de barras nem linha digitável.
import { hojeIso } from './controleDominio';
import type { Lancador } from './ddaLancamento';

export type PessoaDda = { nome: string; documento: string };
export type BoletoDda = { id: string; fornecedor: PessoaDda; sacador: PessoaDda | null; valor: number; vencimento: string; numero: string };
export type EmpresaDda = { nome: string; convenio: string; arquivo: string; dia: string; anterior: string | null; boletos: BoletoDda[]; saiu: BoletoDda[] };
export type RetratoDda = { versao: 1; geradoEm: string; enviadoEm: string; empresas: EmpresaDda[]; conferencia?: ConferenciaErp | null; pessoas?: { uid: string; nome: string }[]; lancador?: Lancador | null };

// Conferência com o ERP (2026-12-23): o robô cruza os boletos com os títulos a pagar e os títulos com o extrato do dia.
export type SituacaoBoleto = 'certo' | 'vencimento_diferente' | 'valor_diferente' | 'outro_cnpj' | 'outra_empresa' | 'ja_baixado' | 'sem_titulo';
export type SituacaoTitulo = 'nao_pago' | 'pago_sem_baixa' | 'pago_hoje' | 'agendado' | 'a_vencer';
export type TituloErp = { codigo: string; numero: string; valor: number; vencimento: string };
export type TituloConferido = TituloErp & { fornecedor: string; situacao: SituacaoTitulo; banco: string | null; debitoEm: string | null };
type Contagem = { quantidade: number; valor: number };
/** Título em aberto no ERP que nasceu de uma nota cancelada. `fonte`: a lista do SIEG ou o aviso do fornecedor (nota que o SIEG não tem). */
export type TituloDeCancelada = { codigo: string; fornecedor: string; valor: number; vencimento: string; nota: string; emissao: string; fonte: 'sieg' | 'aviso' };
export type ConferenciaErp = {
  /** Quando a lista de notas canceladas do SIEG foi atualizada; null = não abriu. */
  canceladasEm?: string | null; versao: 1; geradoEm: string; extrato: { dia: string; lidoEm: string; contas: number } | null;
  empresas: { nome: string; dia: string; boletos: { id: string; situacao: SituacaoBoleto; titulo: TituloErp | null }[]; titulos: TituloConferido[]; canceladas?: TituloDeCancelada[]; vencidosAntigos: Contagem; debitosSemTitulo: Contagem }[];
};

/** Rótulo e o que fazer, na ordem em que a aba mostra ("certo" não aparece como pendência). */
export const SITUACOES_BOLETO: Record<Exclude<SituacaoBoleto, 'certo'>, { rotulo: string; dica: string }> = {
  sem_titulo: { rotulo: 'Sem título no ERP', dica: 'Falta lançar, a nota ainda não chegou ou a cobrança não é nossa. Confira antes de pagar.' },
  valor_diferente: { rotulo: 'Valor diferente no ERP', dica: 'Veja se há retenção, desconto ou erro de digitação no título.' },
  vencimento_diferente: { rotulo: 'Vencimento diferente no ERP', dica: 'Vale a data do boleto.' },
  outra_empresa: { rotulo: 'Título em outra empresa', dica: 'O boleto é de uma empresa e o título está em outra do grupo.' },
  outro_cnpj: { rotulo: 'Título com outro CNPJ', dica: 'Mesmo valor e data próxima, mas outro CNPJ: pode ser financeira ou coincidência. Confirme.' },
  ja_baixado: { rotulo: 'Já baixado no ERP', dica: 'O título consta pago, mas o boleto continua em aberto no DDA.' },
};
export const SITUACOES_TITULO: Record<SituacaoTitulo, string> = {
  nao_pago: 'Vencido ou vence no dia, sem débito no extrato', pago_sem_baixa: 'Pago no banco, sem baixa no ERP',
  a_vencer: 'Vence em até 3 dias, sem agendamento', agendado: 'Agendado no banco', pago_hoje: 'Pago no dia do extrato',
};

/** Boleto com a empresa, para as listas que juntam as empresas. */
export type LinhaDda = BoletoDda & { empresa: string; erp?: { situacao: SituacaoBoleto; titulo: TituloErp | null; notaCancelada?: string } };

export type FiltrosDda = { empresa: string; busca: string };
export const SEM_FILTROS_DDA: FiltrosDda = { empresa: '', busca: '' };

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** CNPJ com a pontuação; "CPF oculto" fica como está. */
export function documentoBr(doc: string): string {
  if (!/^[0-9A-Z]{14}$/.test(doc)) return doc;
  return `${doc.slice(0, 2)}.${doc.slice(2, 5)}.${doc.slice(5, 8)}/${doc.slice(8, 12)}-${doc.slice(12)}`;
}

/** Quem cobra, para mostrar: o sacador (quem vendeu, quando a cobrança é de outra empresa) entre parênteses. */
export const quemCobra = (b: BoletoDda) => (b.sacador && b.sacador.nome !== b.fornecedor.nome ? `${b.fornecedor.nome} (${b.sacador.nome})` : b.fornecedor.nome);

export function linhas(r: RetratoDda, lista: 'boletos' | 'saiu', filtros: FiltrosDda): LinhaDda[] {
  const busca = semAcento(filtros.busca.trim());
  const soDigitos = filtros.busca.replace(/\D/g, '');
  return r.empresas
    .filter((e) => !filtros.empresa || e.nome === filtros.empresa)
    .flatMap((e) => {
      // Só vale a conferência feita sobre o mesmo arquivo do DDA; os que saíram da lista não são conferidos.
      const c = lista === 'boletos' ? r.conferencia?.empresas.find((x) => x.nome === e.nome && x.dia === e.dia) : undefined;
      const canceladas = new Map(r.conferencia?.empresas.flatMap((x) => x.canceladas ?? []).map((t) => [t.codigo, t.nota]));
      const porId = new Map(c?.boletos.map((b) => {
        const nota = b.titulo ? canceladas.get(b.titulo.codigo) : undefined;
        return [b.id, { situacao: b.situacao, titulo: b.titulo, ...(nota ? { notaCancelada: nota } : {}) }];
      }));
      return e[lista].map((b): LinhaDda => ({ ...b, empresa: e.nome, ...(porId.has(b.id) ? { erp: porId.get(b.id) } : {}) }));
    })
    .filter((b) => !busca
      || semAcento(`${b.fornecedor.nome} ${b.sacador?.nome ?? ''} ${b.numero}`).includes(busca)
      || (soDigitos.length >= 3 && `${b.fornecedor.documento} ${b.sacador?.documento ?? ''}`.includes(soDigitos)))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor || a.fornecedor.nome.localeCompare(b.fornecedor.nome, 'pt-BR'));
}

/** Boleto com valor zero: sem valor fixo no DDA (o valor só aparece na hora de pagar). */
export const valorDoBoleto = (v: number, reais: (n: number) => string) => (v > 0 ? reais(v) : 'sem valor no DDA');

export const somar = (xs: readonly { valor: number }[]) => Math.round(xs.reduce((s, b) => s + b.valor, 0) * 100) / 100;

/** Os vencidos (antes de hoje) e os que vencem de hoje até hoje + dias. */
export function pertoDeVencer(xs: readonly LinhaDda[], hoje: string, dias: number) {
  const limite = somarDias(hoje, dias);
  return {
    vencidos: xs.filter((b) => b.vencimento < hoje),
    proximos: xs.filter((b) => b.vencimento >= hoje && b.vencimento <= limite),
  };
}

/** Os boletos com pendência no ERP, por situação, na ordem de SITUACOES_BOLETO; e quantos estão certos ou sem conferência. */
export function pendenciasErp(xs: readonly LinhaDda[]) {
  const grupos = (Object.keys(SITUACOES_BOLETO) as (keyof typeof SITUACOES_BOLETO)[])
    .map((situacao) => ({ situacao, itens: xs.filter((b) => b.erp?.situacao === situacao) }))
    .filter((g) => g.itens.length > 0);
  return { grupos, certos: xs.filter((b) => b.erp?.situacao === 'certo').length, semConferencia: xs.filter((b) => !b.erp).length };
}

export type LinhaTitulo = TituloConferido & { empresa: string };

/** Os títulos do ERP conferidos com o extrato, com os mesmos filtros da tela (empresa e busca). */
export function titulosErp(c: ConferenciaErp, filtros: FiltrosDda): LinhaTitulo[] {
  const busca = semAcento(filtros.busca.trim());
  return c.empresas
    .filter((e) => !filtros.empresa || e.nome === filtros.empresa)
    .flatMap((e) => e.titulos.map((t) => ({ ...t, empresa: e.nome })))
    .filter((t) => !busca || semAcento(`${t.fornecedor} ${t.numero} ${t.codigo}`).includes(busca))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor);
}

/** Os títulos em aberto de nota cancelada, de todas as empresas, do que vence antes para o que vence depois. */
export const titulosDeCancelada = (c: ConferenciaErp | null | undefined): (TituloDeCancelada & { empresa: string })[] =>
  (c?.empresas ?? []).flatMap((e) => (e.canceladas ?? []).map((t) => ({ ...t, empresa: e.nome }))).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor);

/** A lista de canceladas vem de segunda a sexta: com 4 dias ou mais, ou sem abrir, o aviso pode estar incompleto. Conferência antiga (sem o campo) não avisa. */
export const canceladasParadas = (c: ConferenciaErp, hoje: string) => c.canceladasEm === null || (c.canceladasEm !== undefined && c.canceladasEm.slice(0, 10) <= somarDias(hoje, -4));

export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

export type GrupoFornecedor = { chave: string; nome: string; documento: string; quantidade: number; total: number; vencido: number; proximo: string };

/** Por fornecedor (pelo documento; "CPF oculto" junta pelo nome), do maior total para o menor. */
export function porFornecedor(xs: readonly LinhaDda[], hoje: string): GrupoFornecedor[] {
  const grupos = new Map<string, GrupoFornecedor>();
  for (const b of xs) {
    const chave = b.fornecedor.documento === 'CPF oculto' ? `cpf:${b.fornecedor.nome}` : b.fornecedor.documento;
    const g = grupos.get(chave) ?? { chave, nome: b.fornecedor.nome, documento: b.fornecedor.documento, quantidade: 0, total: 0, vencido: 0, proximo: '' };
    g.quantidade += 1;
    g.total += b.valor;
    if (b.vencimento < hoje) g.vencido += b.valor;
    else if (!g.proximo || b.vencimento < g.proximo) g.proximo = b.vencimento;
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, total: Math.round(g.total * 100) / 100, vencido: Math.round(g.vencido * 100) / 100 }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Resumo de cada empresa para os cartões do topo. */
export function resumoEmpresas(r: RetratoDda, hoje: string) {
  return r.empresas.map((e) => {
    const xs = e.boletos.map((b) => ({ ...b, empresa: e.nome }));
    const { vencidos, proximos } = pertoDeVencer(xs, hoje, 7);
    return {
      nome: e.nome, dia: e.dia, anterior: e.anterior, quantidade: xs.length, total: somar(xs),
      vencidos: vencidos.length, totalVencidos: somar(vencidos), semana: proximos.length, totalSemana: somar(proximos),
      saiu: e.saiu.length, totalSaiu: somar(e.saiu),
    };
  });
}

/** O arquivo mais velho entre as empresas tem mais de N dias? Então a recepção parou (o card da Central explica). */
export function atrasado(r: RetratoDda, hoje = hojeIso(), dias = 3): string | null {
  const maisVelho = r.empresas.map((e) => e.dia).sort()[0];
  return maisVelho && maisVelho < somarDias(hoje, -dias) ? maisVelho : null;
}
