import { CENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';
import { EXTRATO_BANCO, CONCILIACOES_INICIAIS } from '../financeiro/conciliacaoExemplo';
import { CONTAS_BANCO, MOVIMENTOS_BANCO, PROJECOES_EXEMPLO } from '../financeiro/fluxoExemplo';
import { PLANO_CONTAS_EXEMPLO, type ContaPlano } from '../financeiro/planoContasExemplo';
import { TITULOS_EXEMPLO } from '../financeiro/titulosExemplo';
import { EMPRESAS, SALDOS } from '../estoques/estoquesExemplo';
import type { LinhaRel, Valores } from '../estoques/relatoriosEstoque';
import { EXPEDICOES_EXEMPLO } from '../pedidos/expedicoesDados';
import { PEDIDOS_EXEMPLO } from '../pedidos/pedidosExemplo';
import { aberta, OPS_EXEMPLO } from '../producao/producaoExemplo';

// Gerencial do ERP em demonstração (2026-12-02): Painel Gerencial, DRE Financeiro e Análise de Despesas e Receitas, como o ERP do Samuel
// (web/src/erp/PainelGerencial.tsx com server/src/erp/rotas_painel.ts, e o dre e o analise_despesas_receitas de relatorios/financeiro.ts).
// A base é a mesma do Orçado × Realizado: o realizado (caixa = baixas dos títulos rateadas pelo plano e lançamentos no banco com plano;
// competência = os títulos pela emissão) e o projetado (saldo dos títulos em aberto e projeções, pelo vencimento), sobre os títulos, o
// banco e as projeções de exemplo. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const r2 = (v: number) => Math.round(v * 100) / 100;
const maisDias = (dia: string, dias: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
const contaDoPlano = (plano: string) => PLANO_CONTAS_EXEMPLO.find((c) => `${c.classificacao} - ${c.descricao}` === plano);
const empresaDaConta = (conta: string) => CONTAS_BANCO.find((c) => c.conta === conta)?.empresa;
/** Conta marcada "Não Listar no Relatório Analise Despesas/Receitas" (o fora_analise do ERP): fica fora da DRE e da Análise. */
const foraAnalise = (c: ContaPlano) => c.marcas.includes('Não Listar no Relatório Analise Despesas/Receitas');

/** Os grupos da DRE e da Análise Sintética pelo tipo de despesa do plano de contas, na ordem do ERP do Samuel (GRUPO_DESPESA). */
const GRUPOS: Array<[string, string]> = [
  ['Receita', '1. Receitas'], ['Receita Financeira', '2. Receitas financeiras'], ['Outras Receitas', '3. Outras receitas'],
  ['Receita Investimentos', '4. Receita de investimentos'], ['Custos Variáveis', '5. Custos variáveis'], ['Custos Fixos', '6. Custos fixos'],
  ['Despesas', '7. Despesas'], ['Custos Financeiros', '8. Custos financeiros'], ['Investimentos', '9. Investimentos'],
];
export const grupoDaConta = (c: ContaPlano) => GRUPOS.find(([t]) => t === c.tipoDespesa)?.[1] ?? '10. Sem classificação (tipo de despesa)';
const ordemGrupo = (c: ContaPlano) => { const i = GRUPOS.findIndex(([t]) => t === c.tipoDespesa); return i < 0 ? 10 : i + 1; };

export type Lancamento = { conta: ContaPlano; centro: string; subcentro: string; pessoa: string; dia: string; v: number };

/** O realizado (a REALIZADO do ERP): caixa = baixas rateadas e lançamentos no banco com plano; competência = os títulos pela emissão
 *  (o título de exemplo não tem competência própria) e os mesmos lançamentos no banco. Transferências não entram. */
export function realizado(de: string, ate: string, empresa: string, regime: string): Lancamento[] {
  const r: Lancamento[] = [];
  const dentro = (d: string) => (!de || d >= de) && (!ate || d <= ate);
  for (const t of TITULOS_EXEMPLO) {
    if (empresa && t.empresa !== Number(empresa)) continue;
    const sinal = t.tipo === 'R' ? 1 : -1;
    for (const rat of t.rateio) {
      const c = contaDoPlano(rat.plano);
      if (!c) continue;
      if (regime === 'competencia') {
        if (!t.cancelado && dentro(t.emissao)) r.push({ conta: c, centro: rat.centro, subcentro: rat.subcentro, pessoa: t.pessoa, dia: t.emissao, v: sinal * rat.valor });
      } else {
        for (const b of t.baixas) {
          if (dentro(b.data)) r.push({ conta: c, centro: rat.centro, subcentro: rat.subcentro, pessoa: t.pessoa, dia: b.data, v: sinal * r2(((b.valor + b.juros + b.multa - b.desconto) * rat.valor) / t.valor) });
        }
      }
    }
  }
  for (const m of MOVIMENTOS_BANCO) {
    const c = m.origem === 'lancamento' ? contaDoPlano(m.plano) : undefined;
    if (c && dentro(m.data) && (!empresa || empresaDaConta(m.conta) === Number(empresa))) r.push({ conta: c, centro: m.centro, subcentro: '', pessoa: m.pessoa, dia: m.data, v: m.valor });
  }
  return r;
}

/** O projetado: o saldo dos títulos em aberto (rateado) e as projeções pendentes, pelo vencimento. */
export function projetado(de: string, ate: string, empresa: string): Lancamento[] {
  const r: Lancamento[] = [];
  const dentro = (d: string) => (!de || d >= de) && (!ate || d <= ate);
  for (const t of TITULOS_EXEMPLO) {
    if (t.cancelado || !(t.saldo > 0) || !dentro(t.vencimento) || (empresa && t.empresa !== Number(empresa))) continue;
    for (const rat of t.rateio) {
      const c = contaDoPlano(rat.plano);
      if (c) r.push({ conta: c, centro: rat.centro, subcentro: rat.subcentro, pessoa: t.pessoa, dia: t.vencimento, v: (t.tipo === 'R' ? 1 : -1) * r2((t.saldo * rat.valor) / t.valor) });
    }
  }
  for (const p of PROJECOES_EXEMPLO) {
    const c = contaDoPlano(p.plano);
    if (c && !p.efetivada && dentro(p.vencimento) && (!empresa || p.empresa === Number(empresa))) {
      r.push({ conta: c, centro: p.centro, subcentro: '', pessoa: p.pessoa, dia: p.vencimento, v: (p.tipo === 'R' ? 1 : -1) * p.valor });
    }
  }
  return r;
}

// ---------------- DRE Financeiro (RL_DREFinanceiro) ----------------

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const anoMenos = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
const mesDe = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;

/** Os nomes das colunas de mês e de ano a partir da data inicial (jan/26, fev/26...; 2026, 2027...). */
export function rotulosDre(f: Valores): Record<string, string> {
  const r: Record<string, string> = {};
  const base = mesDe(f.de || '2026-01-01');
  for (let i = 0; i < 12; i++) { const m = base + i; r[`m${i + 1}`] = `${MESES[m % 12]}/${String(Math.floor(m / 12)).slice(2)}`; }
  for (let i = 0; i < 5; i++) r[`a${i + 1}`] = String(Math.floor(base / 12) + i);
  if (f.agrupamento === 'comparativo') r.total = 'Período';
  return r;
}

/** A DRE do ERP: uma linha por conta (por grupo de tipo de despesa), com os meses (até 12), os anos (até 5), o mesmo período do ano
 *  anterior e o total do período; o comparativo traz a variação. Contas fora da análise não entram. */
export function dre(f: Valores): LinhaRel[] {
  const comparativo = f.agrupamento === 'comparativo';
  const base = realizado(comparativo ? anoMenos(f.de) : f.de, f.ate, f.empresa ?? '', f.regime || 'caixa').filter((l) => !f.centro || l.centro === f.centro);
  const contas = PLANO_CONTAS_EXEMPLO.filter((c) => !foraAnalise(c) && (f.sem_lancamento === 'true' ? c.analitica : base.some((l) => l.conta.id === c.id)));
  const inicio = mesDe(f.de || '2026-01-01');
  return contas.sort((a, b) => ordemGrupo(a) - ordemGrupo(b) || a.classificacao.localeCompare(b.classificacao, 'pt-BR', { numeric: true })).map((c) => {
    const da = base.filter((l) => l.conta.id === c.id);
    const soma = (filtro: (l: Lancamento) => boolean) => { const x = da.filter(filtro); return x.length ? r2(x.reduce((s, l) => s + l.v, 0)) : null; };
    const linha: LinhaRel = { grupo: grupoDaConta(c), conta: `${c.classificacao} - ${c.descricao}` };
    for (let i = 0; i < 12; i++) linha[`m${i + 1}`] = soma((l) => mesDe(l.dia) === inicio + i);
    for (let i = 0; i < 5; i++) linha[`a${i + 1}`] = soma((l) => Number(l.dia.slice(0, 4)) === Math.floor(inicio / 12) + i);
    const anterior = soma((l) => l.dia >= anoMenos(f.de) && l.dia <= anoMenos(f.ate));
    const total = soma((l) => l.dia >= f.de) ?? 0;
    linha.anterior = anterior;
    linha.total = total;
    linha.variacao = anterior ? Math.round((1000 * (total - anterior)) / Math.abs(anterior)) / 10 : null;
    return linha;
  });
}

// ---------------- Análise de Despesas e Receitas (GR_AnaliseDespesasReceitas) ----------------

/** As caixas de Tipo Despesa/Receita, pelos tipos do plano de contas (o nome do filtro e o tipo). */
export const CAIXAS_TIPO: Array<[string, string, string]> = [
  ['td_custo_variavel', 'Custos Variáveis', 'Custos Variáveis'], ['td_custo_fixo', 'Custos Fixos', 'Custos Fixos'],
  ['td_custo_financeiro', 'Custos Financeiros', 'Custos Financeiros'], ['td_investimento', 'Investimentos', 'Investimentos'], ['td_receita', 'Receita', 'Receita'],
  ['td_receita_financeira', 'Receitas Financeira', 'Receita Financeira'], ['td_receita_investimento', 'Receitas Investimentos', 'Receita Investimentos'],
  ['td_outras_receitas', 'Outras Receitas', 'Outras Receitas'], ['td_despesa', 'Despesas', 'Despesas'],
];

/** Receitas, despesas, resultado e % das despesas por conta (ou grupo, centro, subcentro, cliente/fornecedor), das despesas maiores para as menores. */
export function analiseDespesasReceitas(f: Valores): LinhaRel[] {
  const real = f.analise !== 'projetado' ? realizado(f.de, f.ate, f.empresa ?? '', f.regime || 'caixa') : [];
  const proj = f.analise !== 'realizado' ? projetado(f.de, f.ate, f.empresa ?? '') : [];
  const tipos = CAIXAS_TIPO.filter(([k]) => f[k] === 'true').map(([, , t]) => t);
  const todos = tipos.length === CAIXAS_TIPO.length;
  const plano = f.plano ? PLANO_CONTAS_EXEMPLO.find((c) => String(c.id) === f.plano) : undefined;
  const base = [...real, ...proj].filter((l) => !foraAnalise(l.conta) && (!f.centro || l.centro === f.centro)
    && (!plano || l.conta.classificacao === plano.classificacao || l.conta.classificacao.startsWith(`${plano.classificacao}.`))
    && (f.tipo_conta === 'ambas' || !f.tipo_conta || (f.tipo_conta === 'despesas' ? l.v < 0 : l.v > 0))
    && (todos || tipos.includes(l.conta.tipoDespesa)));
  const item = (l: Lancamento) => (f.agrupar_subcentros === 'true' ? l.subcentro || '(sem subcentro)'
    : f.por === 'centro' ? l.centro || '(sem centro)' : f.por === 'pessoa' ? l.pessoa || '(lançamento direto)'
      : f.tipo_analise === 'sintetica' ? grupoDaConta(l.conta) : `${l.conta.classificacao} - ${l.conta.descricao}`);
  const grupos = new Map<string, { receitas: number; despesas: number }>();
  for (const l of base) {
    const g = grupos.get(item(l)) ?? { receitas: 0, despesas: 0 };
    if (l.v > 0) g.receitas = r2(g.receitas + l.v); else g.despesas = r2(g.despesas - l.v);
    grupos.set(item(l), g);
  }
  const totalDespesas = [...grupos.values()].reduce((s, g) => s + g.despesas, 0);
  return [...grupos.entries()].map(([nome, g]) => ({
    item: nome, receitas: g.receitas || null, despesas: g.despesas || null, resultado: r2(g.receitas - g.despesas),
    participacao: g.despesas && totalDespesas ? Math.round((10000 * g.despesas) / totalDespesas) / 100 : null,
  })).sort((a, b) => Number(b.despesas ?? -1) - Number(a.despesas ?? -1) || Number(b.receitas ?? 0) - Number(a.receitas ?? 0));
}

// ---------------- Painel Gerencial ----------------

/** Os números do dia por área (a rota /api/erp/painel do ERP do Samuel) sobre os dados de exemplo. */
export function painelGerencial(empresa: string, dia: string) {
  const daEmpresa = (e: number) => !empresa || e === Number(empresa);
  const contas = CONTAS_BANCO.filter((c) => daEmpresa(c.empresa)).map((c) => c.conta);
  const abertos = TITULOS_EXEMPLO.filter((t) => !t.cancelado && t.saldo > 0 && daEmpresa(t.empresa));
  const soma = (l: Array<{ saldo: number }>) => r2(l.reduce((s, t) => s + t.saldo, 0));
  const ate7 = maisDias(dia, 7);
  const conciliadas = new Set(CONCILIACOES_INICIAIS.flatMap((c) => c.ex));
  const mesAtual = mesDe(dia);
  const meses = Array.from({ length: 6 }, (_, i) => mesAtual - 5 + i).map((m) => {
    const movs = MOVIMENTOS_BANCO.filter((x) => contas.includes(x.conta) && (x.origem === 'baixa' || x.origem === 'lancamento') && mesDe(x.data) === m);
    return {
      mes: `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`,
      recebido: r2(movs.filter((x) => x.valor > 0).reduce((s, x) => s + x.valor, 0)), pago: r2(-movs.filter((x) => x.valor < 0).reduce((s, x) => s + x.valor, 0)),
    };
  });
  const atual = meses[meses.length - 1];
  const vendas = PEDIDOS_EXEMPLO.filter((p) => p.tipo === 'V' && p.situacao === 'normal' && daEmpresa(p.empresa));
  const saldosProprio = SALDOS.filter((s) => s.tipoEstoque === 1 && daEmpresa(s.empresa));
  return {
    financeiro: {
      saldoBancos: r2(MOVIMENTOS_BANCO.filter((m) => contas.includes(m.conta) && m.data <= dia).reduce((s, m) => s + m.valor, 0)),
      receberVencido: soma(abertos.filter((t) => t.tipo === 'R' && t.vencimento < dia)), pagarVencido: soma(abertos.filter((t) => t.tipo === 'P' && t.vencimento < dia)),
      receber7d: soma(abertos.filter((t) => t.tipo === 'R' && (t.programacao || t.vencimento) >= dia && (t.programacao || t.vencimento) <= ate7)),
      pagar7d: soma(abertos.filter((t) => t.tipo === 'P' && (t.programacao || t.vencimento) >= dia && (t.programacao || t.vencimento) <= ate7)),
      extratoPendente: EXTRATO_BANCO.filter((x) => !conciliadas.has(x.id) && (!empresa || empresaDaConta(x.conta) === Number(empresa))).length,
      resultadoMes: r2(atual.recebido - atual.pago), meses,
    },
    comercial: {
      pedidosAbertos: vendas.filter((p) => p.itens.some((i) => i.entregue < i.quantidade)).length,
      carteira: r2(vendas.flatMap((p) => p.itens).filter((i) => i.entregue < i.quantidade)
        .reduce((s, i) => s + ((i.quantidade - i.entregue) * (i.quantidade * i.valorUnitario - i.desconto)) / i.quantidade, 0)),
      expedicoesAbertas: EXPEDICOES_EXEMPLO.filter((x) => x.status === 'aberta' && daEmpresa(x.empresa)).length,
      pedidosMes: vendas.filter((p) => mesDe(p.data) === mesAtual).length,
    },
    producao: {
      abertas: OPS_EXEMPLO.filter((o) => aberta(o) && daEmpresa(o.empresa)).length,
      atrasadas: OPS_EXEMPLO.filter((o) => aberta(o) && daEmpresa(o.empresa) && !!o.previsao && o.previsao < dia).length,
      finalizadasMes: OPS_EXEMPLO.filter((o) => o.situacao === 'normal' && daEmpresa(o.empresa) && !!o.fechamento && mesDe(o.fechamento) === mesAtual).length,
    },
    estoque: {
      valor: r2(saldosProprio.reduce((s, x) => s + Math.max(x.saldo, 0) * (x.custoMedio || 0), 0)),
      negativos: saldosProprio.filter((x) => x.saldo < 0).length,
    },
  };
}

export const EMPRESAS_GERENCIAL = EMPRESAS;
export const CENTROS_GERENCIAL = CENTROS_EXEMPLO.map((c) => c.descricao);
export const PLANOS_GERENCIAL = PLANO_CONTAS_EXEMPLO.filter((c) => !foraAnalise(c)).map((c) => ({ valor: String(c.id), rotulo: `${c.classificacao} - ${c.descricao}` }));
