// Escritório › DDA (2026-12-21; The Manuscript, 03_APLICACAO_WEB/25_ESCRITORIO.md#escritoriodda): o retrato que o robô do
// Financeiro envia pela escritorioApi (versão 1, conferida na Function antes de gravar). Regras da tela sem React nem Firebase,
// para serem testadas. Os boletos em aberto de cada empresa são a lista completa do dia do arquivo; "saiu" são os que estavam no
// arquivo anterior e não estão no atual (pagos ou baixados). Nunca há código de barras nem linha digitável.
import { hojeIso } from './controleDominio';

export type PessoaDda = { nome: string; documento: string };
export type BoletoDda = { id: string; fornecedor: PessoaDda; sacador: PessoaDda | null; valor: number; vencimento: string; numero: string };
export type EmpresaDda = { nome: string; convenio: string; arquivo: string; dia: string; anterior: string | null; boletos: BoletoDda[]; saiu: BoletoDda[] };
export type RetratoDda = { versao: 1; geradoEm: string; enviadoEm: string; empresas: EmpresaDda[] };

/** Boleto com a empresa, para as listas que juntam as empresas. */
export type LinhaDda = BoletoDda & { empresa: string };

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
    .flatMap((e) => e[lista].map((b) => ({ ...b, empresa: e.nome })))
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
