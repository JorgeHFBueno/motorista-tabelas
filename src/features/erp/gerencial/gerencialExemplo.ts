import { EXTRATO_BANCO, CONCILIACOES_INICIAIS } from '../financeiro/conciliacaoExemplo';
import { CONTAS_BANCO, MOVIMENTOS_BANCO } from '../financeiro/fluxoExemplo';
import { TITULOS_EXEMPLO } from '../financeiro/titulosExemplo';
import { EMPRESAS, SALDOS } from '../estoques/estoquesExemplo';
import { EXPEDICOES_EXEMPLO } from '../pedidos/expedicoesDados';
import { PEDIDOS_EXEMPLO } from '../pedidos/pedidosExemplo';
import { aberta, OPS_EXEMPLO } from '../producao/producaoExemplo';

// Painel Gerencial do ERP em demonstração (2026-12-02), como o do ERP do Samuel (web/src/erp/PainelGerencial.tsx com
// server/src/erp/rotas_painel.ts), sobre os dados de exemplo. A DRE Financeiro e a Análise de Despesas e Receitas, que também eram de
// demonstração aqui, leem os dados reais desde 2026-12-15 (financeiro/dreRegras.ts). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const r2 = (v: number) => Math.round(v * 100) / 100;
const maisDias = (dia: string, dias: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
const empresaDaConta = (conta: string) => CONTAS_BANCO.find((c) => c.conta === conta)?.empresa;
const mesDe = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;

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
