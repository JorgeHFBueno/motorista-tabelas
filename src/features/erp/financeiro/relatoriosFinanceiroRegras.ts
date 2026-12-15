// Relatórios do Financeiro com dados reais (2026-12-15): as contas puras, sem Firebase, para os testes. A leitura fica em
// relatoriosFinanceiroErp.ts, que monta as definições (filtros e colunas como as do ERP do Samuel e do Elevor) e chama estas funções.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.
import type { LinhaRel, Valores } from '../estoques/relatoriosEstoque';
import type { ReciboErp } from './baixasRegras';
import { comSinal, saldoNoFimDe, mesAnterior, type MovimentoErp, type Saldos } from './bancosRegras';
import type { LinhaExtratoErp } from './conciliacaoRegras';
import { matrizOrcamento, type ItemPlano, type LinhaOrcado } from './orcamentoRegras';
import { efetivada, type Projecao } from './projecoesRegras';
import type { TituloErp } from './titulosRegras';

type Item = Record<string, string>;
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const numero = (v: string | undefined) => { const x = Number(String(v ?? '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
const dias = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);
export const dataBr = (d: string) => d.split('-').reverse().join('/');
export const maisDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const porNome = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
const opcao = (i: Item | undefined, c: string) => (i ? `${i.codigo} - ${i.descricao ?? ''}` : c);

/** O que os relatórios precisam dos catálogos e do índice de pessoas, pelo código. */
export type Contexto = {
  empresas: Map<string, Item>; contas: Map<string, Item>; tiposDoc: Map<string, Item>; pessoas: Map<string, { nome: string; uf: string; cidade: string }>;
};
const nomeEmpresa = (c: Contexto, e: string) => c.empresas.get(e)?.descricao ?? e;

// ---------------- Contas a Pagar/Receber ----------------

/** O título visto pelo relatório: o completo (consulta por período) ou a linha da lista dos abertos (sem baixas nem rateio). */
export type TituloRel = Pick<TituloErp, 'codigo' | 'tipo' | 'empresa' | 'pessoa' | 'nomePessoa' | 'numero' | 'sequencia' | 'tipoDocumento' | 'situacao' | 'emissao'
  | 'vencimento' | 'programacao' | 'valor' | 'saldo' | 'banco'> & { baixas?: TituloErp['baixas']; planos: string[]; centros: string[]; cancelado: boolean };
export const tituloRel = (t: TituloErp): TituloRel => ({
  codigo: t.codigo, tipo: t.tipo, empresa: t.empresa, pessoa: t.pessoa, nomePessoa: t.nomePessoa, numero: t.numero, sequencia: t.sequencia,
  tipoDocumento: t.tipoDocumento, situacao: t.situacao, emissao: t.emissao, vencimento: t.vencimento, programacao: t.programacao, valor: t.valor,
  saldo: t.saldo, banco: t.banco, baixas: t.baixas, planos: [...new Set(t.rateio.map((r) => r.plano))], centros: [...new Set(t.rateio.map((r) => r.centro))],
  cancelado: Boolean(t.cancelamento),
});

/** Saldo na data da posição (vazio = o de hoje): o valor menos as baixas até lá. */
const saldoNa = (t: TituloRel, posicao: string) =>
  (!posicao || !t.baixas ? t.saldo : r2(t.valor - t.baixas.filter((b) => b.data <= posicao).reduce((s, b) => s + b.valor, 0)));

/** Os títulos do relatório, com o saldo na posição e a correção (juros, multa e descontos) até a "Data Base (Juros)". */
export function titulosCorrigidos(f: Valores, titulos: TituloRel[], c: Contexto, hoje: string) {
  const base = f.baseJuros || hoje;
  const [taxa, multa, antec, pont] = [numero(f.taxa), numero(f.multa), numero(f.descAntec), numero(f.descPont)];
  const campo = (t: TituloRel) => (f.periodo === 'emissao' ? t.emissao : f.periodo === 'programacao' ? t.programacao || t.vencimento : t.vencimento);
  const noPeriodo = (t: TituloRel) => (f.periodo === 'baixa'
    ? (t.baixas ?? []).some((b) => (!f.de || b.data >= f.de) && (!f.ate || b.data <= f.ate))
    : (!f.de || campo(t) >= f.de) && (!f.ate || campo(t) <= f.ate));
  const cidade = (f.cidade ?? '').trim().toUpperCase();
  return titulos.filter((t) => !t.cancelado && (!f.empresa || t.empresa === f.empresa) && (f.tipo === 'A' || t.tipo === f.tipo) && noPeriodo(t)
    && (!f.pessoa || t.pessoa === f.pessoa.trim()) && (!f.uf || c.pessoas.get(t.pessoa)?.uf === f.uf)
    && (!cidade || (c.pessoas.get(t.pessoa)?.cidade ?? '').toUpperCase().includes(cidade))
    && (!f.situacao || t.situacao === f.situacao) && (!f.banco || t.banco === f.banco)
    && (!f.numero?.trim() || t.numero.toUpperCase().includes(f.numero.trim().toUpperCase()))
    && (!f.plano || t.planos.includes(f.plano)) && (!f.centro || t.centros.includes(f.centro)) && (!f.basePosicao || t.emissao <= f.basePosicao))
    .map((t) => {
      const saldo = saldoNa(t, f.basePosicao);
      const atraso = Math.max(dias(t.vencimento, base), 0);
      const antecipa = Math.max(dias(base, t.vencimento), 0);
      const juros = r2(saldo * taxa / 100 / 30 * atraso);
      const multaV = base > t.vencimento ? r2(saldo * multa / 100) : 0;
      const descontos = r2(saldo * antec / 100 / 30 * antecipa) + (base <= t.vencimento ? r2(saldo * pont / 100) : 0);
      return { t, saldo, dias: atraso, juros, multa: multaV, descontos, corrigido: r2(saldo + juros + multaV - descontos), base };
    })
    .filter((x) => f.titulos !== 'abertos' || x.saldo > 0.005);
}
type Corrigido = ReturnType<typeof titulosCorrigidos>[number];
const somar = (itens: Corrigido[]) => ({
  qtde: itens.length, valor: r2(itens.reduce((s, x) => s + x.t.valor, 0)), saldo: r2(itens.reduce((s, x) => s + x.saldo, 0)),
  juros: r2(itens.reduce((s, x) => s + x.juros, 0)), multa: r2(itens.reduce((s, x) => s + x.multa, 0)),
  descontos: r2(itens.reduce((s, x) => s + x.descontos, 0)), corrigido: r2(itens.reduce((s, x) => s + x.corrigido, 0)),
});
function agrupar<T>(itens: T[], chave: (x: T) => string): Array<[string, T[]]> {
  const mapa = new Map<string, T[]>();
  for (const x of itens) mapa.set(chave(x), [...(mapa.get(chave(x)) ?? []), x]);
  return [...mapa.entries()];
}

/** As linhas do Contas a Pagar/Receber pela análise escolhida (como o FN_Relatorios do Elevor). */
export function contasPagarReceber(f: Valores, titulos: TituloRel[], c: Contexto, hoje: string): LinhaRel[] {
  const itens = titulosCorrigidos(f, titulos, c, hoje);
  const pessoa = (x: Corrigido) => x.t.nomePessoa || x.t.pessoa;
  switch (f.analise) {
    case 'sintetica':
      return agrupar([...itens].sort((a, b) => porNome(pessoa(a), pessoa(b))), pessoa).map(([p, g]) => ({ pessoa: p, ...somar(g) }));
    case 'mensal':
      return agrupar([...itens].sort((a, b) => a.t.vencimento.localeCompare(b.t.vencimento)), (x) => `${x.t.vencimento.slice(5, 7)}/${x.t.vencimento.slice(0, 4)}`)
        .map(([mes, g]) => ({ mes, ...somar(g) }));
    case 'totais': {
      const resumo = (x: Corrigido) => (x.saldo <= 0.005 ? 'Baixados' : x.t.vencimento < x.base ? 'Vencidos' : 'A vencer');
      return agrupar(itens, (x) => `${x.t.tipo === 'R' ? 'Receber' : 'Pagar'}|${resumo(x)}`).sort((a, b) => a[0].localeCompare(b[0])).map(([k, g]) => {
        const [tipoTitulo, situacao] = k.split('|');
        return { tipoTitulo, resumo: situacao, ...somar(g) };
      });
    }
    default: {
      const ordem = (x: Corrigido) => (f.analise === 'vencimento' ? `${x.t.vencimento}|${pessoa(x)}` : f.analise === 'emissao' ? `${x.t.emissao}|${pessoa(x)}` : `${pessoa(x)}|${x.t.vencimento}`);
      return [...itens].sort((a, b) => porNome(ordem(a), ordem(b)) || a.t.numero.localeCompare(b.t.numero)).map((x): LinhaRel => ({
        grupo: f.analise === 'vencimento' ? dataBr(x.t.vencimento) : f.analise === 'emissao' ? dataBr(x.t.emissao) : pessoa(x),
        id: x.t.codigo, pessoa: pessoa(x), titulo: `${x.t.numero}/${x.t.sequencia}`, empresa: nomeEmpresa(c, x.t.empresa),
        tipoDoc: c.tiposDoc.get(x.t.tipoDocumento)?.abreviatura || x.t.tipoDocumento, emissao: x.t.emissao, vencimento: x.t.vencimento, dias: x.dias,
        valor: x.t.valor, saldo: x.saldo, juros: x.juros, multa: x.multa, descontos: x.descontos, corrigido: x.corrigido,
      }));
    }
  }
}

// ---------------- Pagamentos e Recebimentos do Período ----------------

/** Uma linha por título baixado nos recibos do período (pela data do recibo), agrupada por conta, pessoa ou dia. Cancelado não entra. */
export function pagamentosRecebimentos(f: Valores, recibos: ReciboErp[], c: Contexto): LinhaRel[] {
  const linhas = recibos.filter((r) => r.situacao !== 'C' && (!f.empresa || r.empresa === f.empresa) && (!f.tipo || r.tipo === f.tipo)
    && (!f.de || r.data >= f.de) && (!f.ate || r.data <= f.ate) && (!f.conta || r.conta === f.conta))
    .flatMap((r) => r.baixas.filter((b) => !f.pessoa || b.pessoa === f.pessoa.trim()).map((b) => ({ r, b })));
  const grupo = ({ r, b }: (typeof linhas)[number]) => (f.quebra === 'pessoa' ? b.nomePessoa || b.pessoa : f.quebra === 'dia' ? dataBr(r.data) : opcao(c.contas.get(r.conta), r.conta));
  const ordem = ({ r, b }: (typeof linhas)[number]) => (f.quebra === 'dia' ? r.data : grupo({ r, b }));
  return linhas.sort((a, b) => porNome(ordem(a), ordem(b)) || a.r.data.localeCompare(b.r.data) || Number(a.r.codigo) - Number(b.r.codigo)).map((x) => ({
    grupo: grupo(x), data: x.r.data, recibo: Number(x.r.codigo), pessoa: x.b.nomePessoa || x.b.pessoa, tituloId: x.b.titulo, titulo: `${x.b.numero}/${x.b.sequencia}`,
    vencimento: x.b.vencimento, valor: x.b.valor, juros: x.b.juros, multa: x.b.multa, desconto: x.b.desconto, pago: x.b.liquido,
  }));
}

// ---------------- Saldo dos bancos num dia ----------------

/** O saldo de cada conta no fim do dia: o fim do mês anterior (erp-saldos) mais os movimentos do mês até o dia. */
export function saldosNoDia(saldos: Record<string, Saldos>, movimentosDoMes: Array<Pick<MovimentoErp, 'conta' | 'data' | 'natureza' | 'valor'>>, dia: string): Record<string, number> {
  const r: Record<string, number> = {};
  for (const [conta, meses] of Object.entries(saldos)) r[conta] = saldoNoFimDe(meses, mesAnterior(dia.slice(0, 7)));
  for (const m of movimentosDoMes) if (m.data.slice(0, 7) === dia.slice(0, 7) && m.data <= dia) r[m.conta] = r2((r[m.conta] ?? 0) + comSinal(m));
  return r;
}

// ---------------- Fluxo de Caixa ----------------

/** Início do período do dia (dia, semana de segunda, quinzena 1–15/16–fim ou mês) e o rótulo dele. */
function periodo(dia: string, agrupar: string): { chave: string; rotulo: string } {
  if (agrupar === 'mes') return { chave: `${dia.slice(0, 7)}-01`, rotulo: `${dia.slice(5, 7)}/${dia.slice(0, 4)}` };
  if (agrupar === 'quinzena') {
    const segunda = Number(dia.slice(8, 10)) > 15;
    return { chave: `${dia.slice(0, 7)}-${segunda ? '16' : '01'}`, rotulo: `${segunda ? '2ª' : '1ª'} quinzena ${dia.slice(5, 7)}/${dia.slice(0, 4)}` };
  }
  if (agrupar === 'semana') {
    const semana = new Date(Date.parse(`${dia}T12:00:00Z`)).getUTCDay();
    const inicio = maisDias(dia, -((semana + 6) % 7));
    return { chave: inicio, rotulo: `Semana de ${inicio.slice(8, 10)}/${inicio.slice(5, 7)}` };
  }
  return { chave: dia, rotulo: dataBr(dia) };
}

export type DadosFluxo = { abertos: TituloRel[]; contas: Item[]; saldoVespera: Record<string, number>; projecoes: Projecao[] };
/** Linhas do Fluxo de Caixa: saldo nos bancos na véspera, atrasados e cada período, com o saldo acumulado. Só as contas de banco e caixa
 * da empresa (ativas ou com saldo); os títulos abertos pela programação ou vencimento. */
export function fluxoDeCaixa(f: Valores, d: DadosFluxo, hoje: string): LinhaRel[] {
  const de = f.de || hoje;
  const ate = f.ate || maisDias(de, 30);
  const agrupar = f.agrupar || 'dia';
  const contas = d.contas.filter((c) => (!f.empresa || c.empresa === f.empresa) && (c.ativo === '1' || d.saldoVespera[c.codigo]));
  const saldoInicial = r2(contas.reduce((s, c) => s + (d.saldoVespera[c.codigo] ?? 0), 0));
  type Soma = { rec: number; pag: number; pr: number; pp: number };
  const grupos = new Map<string, Soma & { rotulo: string }>();
  const somarEm = (dia: string, v: Partial<Soma>) => {
    const p = dia < de ? { chave: '', rotulo: `Atrasados (antes de ${dataBr(de).slice(0, 5)})` } : periodo(dia, agrupar);
    const g = grupos.get(p.chave) ?? { rotulo: p.rotulo, rec: 0, pag: 0, pr: 0, pp: 0 };
    grupos.set(p.chave, { ...g, rec: g.rec + (v.rec ?? 0), pag: g.pag + (v.pag ?? 0), pr: g.pr + (v.pr ?? 0), pp: g.pp + (v.pp ?? 0) });
  };
  for (const t of d.abertos) {
    const dia = t.programacao || t.vencimento;
    if (t.cancelado || t.saldo <= 0.005 || dia > ate || (f.empresa && t.empresa !== f.empresa)) continue;
    somarEm(dia, t.tipo === 'R' ? { rec: t.saldo } : { pag: t.saldo });
  }
  if (f.projecoes === 'true') {
    for (const x of d.projecoes) {
      if (efetivada(x) || x.vencimento > ate || (f.empresa && x.empresa !== f.empresa)) continue;
      somarEm(x.vencimento, x.tipo === 'R' ? { pr: Number(x.valor) } : { pp: Number(x.valor) });
    }
  }
  // Projeção Pagamentos/Recebimentos: o valor estimado entra em todos os períodos do intervalo.
  const fixoPag = numero(f.projPag), fixoRec = numero(f.projRec);
  if (fixoPag || fixoRec) {
    const vistos = new Set<string>();
    for (let dia = de; dia <= ate; dia = maisDias(dia, 1)) {
      const p = periodo(dia, agrupar);
      if (vistos.has(p.chave)) continue;
      vistos.add(p.chave);
      somarEm(dia, { pp: fixoPag, pr: fixoRec });
    }
  }
  const vazio = { recebimentos: null, pagamentos: null, projReceber: null, projPagar: null, saldoPeriodo: null };
  const linhas: LinhaRel[] = [];
  if (f.resumoBancos === 'true') for (const c of contas) linhas.push({ periodo: opcao(c, c.codigo), ...vazio, saldoAcumulado: d.saldoVespera[c.codigo] ?? 0 });
  linhas.push({ periodo: `Saldo nos bancos até ${dataBr(maisDias(de, -1))}`, ...vazio, saldoAcumulado: saldoInicial });
  let acumulado = saldoInicial;
  for (const [, g] of [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const saldo = r2(g.rec + g.pr - g.pag - g.pp);
    acumulado = r2(acumulado + saldo);
    linhas.push({ periodo: g.rotulo, recebimentos: r2(g.rec), pagamentos: r2(g.pag), projReceber: r2(g.pr), projPagar: r2(g.pp), saldoPeriodo: saldo, saldoAcumulado: acumulado });
  }
  return linhas;
}

// ---------------- Orçado × Realizado ----------------

/** Por conta analítica com orçado ou realizado no período: orçado, realizado (caixa, em módulo), diferença e % realizado. Mês vazio = o ano. */
export function orcadoRealizado(f: Valores, planos: ItemPlano[], orcado: LinhaOrcado[], realizado: Record<string, number>): LinhaRel[] {
  const m = matrizOrcamento({ tipo: f.mes ? 'mes' : 'anual', ano: f.ano ?? '', mes: f.mes ?? '', empresa: f.empresa ?? '', centro: '', soMovimento: false }, planos, orcado, realizado);
  return m.linhas.filter((l) => l.analitica && (l.totalOrcado || l.totalRealizado)).map((l) => ({
    conta: `${l.classificacao} - ${l.descricao}`, orcado: l.totalOrcado, realizado: l.totalRealizado, diferenca: r2(l.totalOrcado - l.totalRealizado),
    percentual: l.totalOrcado ? Math.round((1000 * l.totalRealizado) / l.totalOrcado) / 10 : null,
  }));
}

// ---------------- Bancos: saldos e pendências ----------------

const TIPOS_CONTA: Record<string, string> = { C: 'Caixa', B: 'Corrente', A: 'Aplicação', H: 'Cheques', O: 'Outros' };
/** Conta que tem extrato do banco para conciliar (corrente e aplicação). */
export const temExtrato = (c: Item | undefined) => c?.tipo === 'B' || c?.tipo === 'A';

/** Saldos de Bancos/Caixa: o saldo no fim do dia e, nas contas com extrato, o que falta conciliar hoje. */
export function saldosBancarios(f: Valores, contas: Item[], saldo: Record<string, number>, pendentes: Record<string, { lancamentos: number; extrato: number }>, c: Contexto): LinhaRel[] {
  return contas.filter((x) => (!f.empresa || x.empresa === f.empresa) && (x.ativo === '1' || saldo[x.codigo]))
    .sort((a, b) => Number(a.codigo) - Number(b.codigo))
    .map((x) => ({
      conta: opcao(x, x.codigo), tipo: TIPOS_CONTA[x.tipo] ?? x.tipo, empresa: x.empresa ? nomeEmpresa(c, x.empresa) : 'Todas', saldo: saldo[x.codigo] ?? 0,
      a_conciliar: temExtrato(x) ? pendentes[x.codigo]?.lancamentos ?? 0 : null, extrato_pendente: temExtrato(x) ? pendentes[x.codigo]?.extrato ?? 0 : null,
    }));
}

/** Pendências de Conciliação: linhas do extrato sem conciliação (fora as ignoradas) e lançamentos das contas com extrato que não estão
 * conciliados (fora o saldo inicial), no período. */
export function pendenciasConciliacao(f: Valores, extratos: LinhaExtratoErp[], movimentos: MovimentoErp[], c: Contexto): LinhaRel[] {
  const dentro = (d: string) => (!f.de || d >= f.de) && (!f.ate || d <= f.ate);
  const daConta = (conta: string) => (!f.conta || conta === f.conta) && temExtrato(c.contas.get(conta));
  const nome = (conta: string) => opcao(c.contas.get(conta), conta);
  return [
    ...extratos.filter((x) => !x.conciliacao && !x.ignorado && dentro(x.data) && daConta(x.conta))
      .map((x) => ({ conta: nome(x.conta), lado: 'Só no extrato', data: x.data, historico: x.historico, valor: x.valor })),
    ...movimentos.filter((m) => !m.conciliacao && !m.saldoInicial && dentro(m.data) && daConta(m.conta))
      .map((m) => ({ conta: nome(m.conta), lado: 'Só no ERP', data: m.data, historico: m.historico, valor: comSinal(m) })),
  ].sort((a, b) => porNome(a.conta, b.conta) || a.data.localeCompare(b.data) || porNome(a.lado, b.lado));
}

// ---------------- Adiantamentos ----------------

/** Consulta de Adiantamentos/Empréstimos em relatório: os títulos de situação de adiantamento (tipo 99), pela emissão. */
export function adiantamentosRelatorio(f: Valores, titulos: TituloErp[]): LinhaRel[] {
  return titulos.filter((t) => (!f.empresa || t.empresa === f.empresa) && (f.tipo === 'A' || t.tipo === f.tipo)
    && (!f.de || t.emissao >= f.de) && (!f.ate || t.emissao <= f.ate)
    && (f.situacao === 'ambos' || (f.situacao === 'cancelados' ? Boolean(t.cancelamento) : t.saldo > 0.005 && !t.cancelamento)))
    .sort((a, b) => porNome(a.nomePessoa, b.nomePessoa) || a.emissao.localeCompare(b.emissao))
    .map((t) => ({ id: t.codigo, tipo: t.tipo === 'P' ? 'Recebido (a pagar)' : 'Concedido (a receber)', pessoa: t.nomePessoa || t.pessoa,
      titulo: `${t.numero}/${t.sequencia}`, emissao: t.emissao, valor: t.valor, saldo: t.saldo }));
}
