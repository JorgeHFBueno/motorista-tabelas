import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ehAdiantamento, FILTRO_ADIANTAMENTOS, filtrarAdiantamentos, FILTRO_TITULOS, filtrarTitulos, parcelasDaCondicao, parcelasDoDocumento, MEIOS_PAGAMENTO, SITUACOES_TITULO, TITULOS_EXEMPLO, titulosDaNota,
  vencido,
} from '../src/features/erp/financeiro/titulosExemplo';
import {
  CONTAS_BANCO, extrato, filtrarProjecoes, FILTRO_PROJECOES, MOVIMENTOS_BANCO, PROJECOES_EXEMPLO, saldoDaConta, saldosEm,
} from '../src/features/erp/financeiro/fluxoExemplo';
import {
  adiantamentosRelatorio, fluxoDeCaixa, orcadoRealizado, pendenciasConciliacao, relatorioFinanceiro, saldosBancarios,
} from '../src/features/erp/financeiro/relatoriosFinanceiro';
import { relatorioEstoque } from '../src/features/erp/estoques/relatoriosEstoque';
import { SALDOS as SALDOS_ESTOQUE } from '../src/features/erp/estoques/estoquesExemplo';
import { CONTAS_BANCO as CONTAS_SALDO, PROJECOES_EXEMPLO as PROJECOES_FICHA, saldoDaConta as saldoContaBanco } from '../src/features/erp/financeiro/fluxoExemplo';
import { EXTRATO_BANCO as EXTRATO_PEND, REGRAS_IGNORAR as IGNORAR_FICHA, REGRAS_LANCAMENTO as REGRAS_FICHA } from '../src/features/erp/financeiro/conciliacaoExemplo';
import { CHEQUES_EXEMPLO, FILTRO_CHEQUES, filtrarCheques, STATUS_CHEQUES } from '../src/features/erp/financeiro/chequesExemplo';
import {
  CONCILIACOES_INICIAIS, CONTAS_CONCILIACAO, EXTRATO_BANCO, lerOfx, montarGrade, situacaoDoDia,
} from '../src/features/erp/financeiro/conciliacaoExemplo';
import { NOTAS_EXEMPLO } from '../src/features/erp/notas/notasExemplo';
import {
  BAIXAS_EXCLUSAO, FILTRO_BAIXAS, filtrarBaixas, filtrarRecibos, filtroRecibosPadrao, RECIBOS_EXEMPLO,
} from '../src/features/erp/financeiro/recibosExemplo';
import {
  filtroOrcamentoPadrao, gravarOrcamento, matrizOrcamento, ORCAMENTO_EXEMPLO, valorOrcado, variacaoOrcamento,
} from '../src/features/erp/financeiro/orcamentoExemplo';
import { conferirConta, filtrarPlano, PLANO_CONTAS_EXEMPLO } from '../src/features/erp/financeiro/planoContasExemplo';
import {
  AUDITORIA_EXEMPLO, FILTRO_AUDITORIA, filtrarAuditoria, PERFIS_EXEMPLO, permissaoDoUsuario, RECURSOS, USUARIOS_EXEMPLO,
  usuariosAtivosDoPerfil,
} from '../src/features/erp/configuracoes/configuracoesExemplo';
import {
  conferirTipoDocumento, filtrarTiposDocumento, rotuloTipoDocumento, TIPOS_DOCUMENTO_EXEMPLO, tipoDocumentoExemplo,
} from '../src/features/erp/financeiro/tiposDocumentoExemplo';
import { conferirSituacao, filtrarSituacoes, SITUACOES_TITULO_EXEMPLO } from '../src/features/erp/financeiro/situacoesTituloExemplo';
import { conferirCondicao, CONDICOES_EXEMPLO, FILTRO_CONDICOES, filtrarCondicoes } from '../src/features/erp/financeiro/condicoesPagamentoExemplo';
import { conferirMeio, filtrarMeios, MEIOS_EXEMPLO } from '../src/features/erp/financeiro/meiosPagamentoExemplo';
import { BANDEIRAS_EXEMPLO, conferirBandeira, filtrarBandeiras } from '../src/features/erp/financeiro/bandeirasCartaoExemplo';
import { CENTROS_EXEMPLO, conferirCentro, filtrarCentros, filtrarSubcentros, SUBCENTROS_EXEMPLO } from '../src/features/erp/financeiro/centrosCustoExemplo';
import { conferirHistorico, filtrarHistoricos, HISTORICOS_EXEMPLO } from '../src/features/erp/financeiro/historicosExemplo';
import {
  conferirContaBancaria, CONTAS_BANCARIAS_EXEMPLO, filtrarContasBancarias, saldoContaBancaria,
} from '../src/features/erp/financeiro/contasBancariasExemplo';
import { conferirEmpresa, EMPRESAS_CADASTRO, filtrarEmpresas } from '../src/features/erp/empresas/empresasExemplo';
import {
  conferirFase, conferirObra, FASES_EXEMPLO, filtrarFases, filtrarObras, OBRAS_EXEMPLO,
} from '../src/features/erp/obras/obrasExemplo';
import { PESSOAS_EXEMPLO } from '../src/features/erp/pessoas/pessoasExemplo';
import { camposDe, conferirCadastro, defDoCatalogo, filtrarCadastro, filtroInicial, itemDaFicha } from '../src/features/erp/cadastros/cadastroSimples';
import { CADASTROS_SIMPLES, cadastroSimples } from '../src/features/erp/cadastros/definicoesCadastros';
import { MOTIVOS_ACERTO, TABELAS_PRECO } from '../src/features/erp/estoques/estoquesExemplo';
import { NATUREZAS } from '../src/features/erp/notas/notasExemplo';
import { EMPRESAS } from '../src/features/erp/estoques/estoquesExemplo';
import {
  conferirPedido, faturado, FILTRO_PEDIDOS, filtrarPedidos, painelPedidos, PEDIDOS_EXEMPLO, pendente, saldoParaPedido, STATUS_PEDIDO, valorPedido,
} from '../src/features/erp/pedidos/pedidosExemplo';
import { carteiraEntregar, relatorioComercial, relatorioComissoes, relatorioExpedicoes, relatorioPedidos } from '../src/features/erp/pedidos/relatoriosComercial';
import { EXPEDICOES_EXEMPLO } from '../src/features/erp/pedidos/expedicoesDados';
import {
  aberta, conferirOp, emProducao, FILTRO_PRODUCOES, filtrarProducoes, OPS_EXEMPLO, painelProducoes, STATUS_INICIAL,
} from '../src/features/erp/producao/producaoExemplo';
import { consumoPrevistoReal, produtosComponentes, relatorioProducoes } from '../src/features/erp/producao/relatoriosProducao';
import { analiseDespesasReceitas, CAIXAS_TIPO, dre, painelGerencial, realizado, rotulosDre } from '../src/features/erp/gerencial/gerencialExemplo';
import {
  calcularNota, conferirConfirmacao, conferirNota, controleEntregas, FILTRO_ENTREGAS, itensDoPedido, notasEmTransito, NOTAS_SAIDA, notaSaida, proximoNumeroNota,
  relacaoCanhotos, TODAS_NOTAS, type FormNota,
} from '../src/features/erp/notas/notasSaidaExemplo';
import {
  carteiraParaCarga, conferirChegada, conferirExpedicao, FILTRO_EXPEDICOES, filtrarExpedicoes, pendentesParaCarga, totaisDaExpedicao,
} from '../src/features/erp/pedidos/expedicoesExemplo';
import { PRODUTOS_EXEMPLO as PRODUTOS_PEDIDOS } from '../src/features/erp/estoques/estoquesExemplo';

// Contas a Pagar/Receber do ERP em demonstração (The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp).

test('every purchase note duplicate is a título a pagar with the same value', () => {
  for (const n of NOTAS_EXEMPLO.filter((x) => x.tipo === 'E')) {
    const titulos = titulosDaNota(n.numero);
    assert.equal(titulos.length, n.duplicatas.length, `nota ${n.numero}`);
    titulos.forEach((t, k) => {
      assert.equal(t.tipo, 'P');
      assert.equal(t.valor, n.duplicatas[k].valor);
      assert.equal(t.vencimento, n.duplicatas[k].vencimento);
      assert.equal(t.parcelas, n.duplicatas.length);
    });
  }
});

test('saldo = valor minus payments; cancelled has no saldo; one partial payment', () => {
  for (const t of TITULOS_EXEMPLO) {
    const pago = t.baixas.reduce((s, b) => s + b.valor, 0);
    if (t.cancelado) assert.equal(t.saldo, 0);
    else assert.ok(Math.abs(t.saldo - (t.valor - pago)) < 0.005, `título ${t.id}`);
    if (t.vencimento <= '2026-11-20' && !t.cancelado) assert.equal(t.saldo, 0, `vencido até 20/11 está pago: ${t.id}`);
  }
  assert.equal(TITULOS_EXEMPLO.filter((t) => !ehAdiantamento(t) && t.saldo > 0 && t.baixas.length).length, 1);
  assert.equal(TITULOS_EXEMPLO.filter((t) => !ehAdiantamento(t) && t.cancelado).length, 1);
  const recibos = TITULOS_EXEMPLO.flatMap((t) => t.baixas.map((b) => b.recibo));
  assert.equal(new Set(recibos).size, recibos.length);
});

test('Consulta: a pagar em aberto by default; receber, ambos and geral', () => {
  const padrao = filtrarTitulos(FILTRO_TITULOS);
  assert.ok(padrao.length > 0);
  assert.ok(padrao.every((t) => t.tipo === 'P' && t.saldo > 0 && !t.cancelado));
  assert.ok(filtrarTitulos({ ...FILTRO_TITULOS, tipo: 'R' }).every((t) => t.tipo === 'R'));
  const geral = filtrarTitulos({ ...FILTRO_TITULOS, tipo: '', abertos: '0' });
  assert.equal(geral.length, TITULOS_EXEMPLO.length);
  assert.deepEqual(filtrarTitulos({ ...FILTRO_TITULOS, abertos: '0', numero: 'os-77' }).map((t) => t.sequencia), [1, 2]);
  assert.ok(filtrarTitulos({ ...FILTRO_TITULOS, abertos: '0', valorDe: '2.000', valorAte: '3.000' }).every((t) => t.valor >= 2000 && t.valor <= 3000));
  const os = TITULOS_EXEMPLO.find((t) => t.numero === 'OS-77')!;
  assert.equal(parcelasDoDocumento(os).length, 2);
  assert.equal(vencido({ ...os, saldo: 10, vencimento: '2026-11-01', programacao: '' }, '2026-11-26'), true);
  assert.equal(vencido({ ...os, saldo: 0, vencimento: '2026-11-01', programacao: '' }, '2026-11-26'), false);
});

test('parcelas by payment condition; the last one takes the cents', () => {
  assert.deepEqual(parcelasDaCondicao(4, 1000, '2026-11-26'), [
    { vencimento: '2026-12-26', valor: 333.33 }, { vencimento: '2027-01-25', valor: 333.33 }, { vencimento: '2027-02-24', valor: 333.34 },
  ]);
  assert.deepEqual(parcelasDaCondicao(1, 50, '2026-11-26'), [{ vencimento: '2026-11-26', valor: 50 }]);
  assert.deepEqual(parcelasDaCondicao(3, 0, '2026-11-26'), []);
});

const BASE = { empresa: '', tipo: 'P', periodo: 'vencimento', de: '2026-01-01', ate: '2026-12-31', titulos: 'abertos', pessoa: '', uf: '', cidade: '',
  situacao: '', banco: '', taxa: '', multa: '', descAntec: '', descPont: '', baseJuros: '2026-11-27', basePosicao: '', plano: '', centro: '', numero: '' };

test('Relatórios de Contas a Pagar/Receber: by client, summary, monthly and totals add up', () => {
  const def = relatorioFinanceiro('contas-pagar-receber')!;
  const abertos = TITULOS_EXEMPLO.filter((t) => t.tipo === 'P' && !t.cancelado && t.saldo > 0);
  const soma = (l: Array<Record<string, unknown>>, k: string) => Math.round(l.reduce((s, x) => s + Number(x[k]), 0) * 100) / 100;
  const cliente = def.gerar({ ...BASE, analise: 'cliente' });
  assert.equal(cliente.length, abertos.length);
  assert.equal(soma(cliente, 'saldo'), Math.round(abertos.reduce((s, t) => s + t.saldo, 0) * 100) / 100);
  for (const analise of ['sintetica', 'mensal', 'totais']) {
    const l = def.gerar({ ...BASE, analise });
    assert.equal(soma(l, 'qtde'), abertos.length, analise);
    assert.equal(soma(l, 'saldo'), soma(cliente, 'saldo'), analise);
  }
  assert.deepEqual(def.gerar({ ...BASE, analise: 'totais' }).map((l) => l.resumo), ['A vencer', 'Vencidos']);
  assert.equal(typeof def.quebra === 'function' && def.quebra({ ...BASE, analise: 'cliente' }), 'grupo');
  // Correção: 2% ao mês de juros e 2% de multa sobre o vencido; nada no que vence depois da data base.
  const corrigido = def.gerar({ ...BASE, analise: 'cliente', taxa: '2', multa: '2' });
  for (const l of corrigido) {
    if (String(l.vencimento) < '2026-11-27') assert.ok(Number(l.juros) > 0 && Number(l.multa) > 0);
    else assert.equal(Number(l.juros) + Number(l.multa), 0);
  }
  // Posição em 20/11: o título pago em parte em 24/11 ainda estava inteiro.
  const parcial = TITULOS_EXEMPLO.find((t) => !ehAdiantamento(t) && t.saldo > 0 && t.baixas.length)!;
  const naPosicao = def.gerar({ ...BASE, analise: 'cliente', basePosicao: '2026-11-20' }).find((l) => l.id === parcial.id)!;
  assert.equal(naPosicao.saldo, parcial.valor);
});

test('Pagamentos e Recebimentos do Período: one line per payment, grouped by account', () => {
  const def = relatorioFinanceiro('pagamentos-recebimentos')!;
  const baixas = TITULOS_EXEMPLO.filter((t) => t.tipo === 'P').flatMap((t) => t.baixas);
  const l = def.gerar({ empresa: '', tipo: 'P', de: '2026-01-01', ate: '2026-12-31', conta: '', pessoa: '', quebra: 'conta' });
  assert.equal(l.length, baixas.length);
  assert.ok(l.every((x) => typeof x.grupo === 'string' && String(x.grupo).startsWith('CONTA MOVIMENTO') && typeof x.recibo === 'number'));
  assert.equal(Math.round(l.reduce((s, x) => s + Number(x.pago), 0) * 100) / 100, Math.round(baixas.reduce((s, b) => s + b.valor, 0) * 100) / 100);
  assert.ok(def.gerar({ empresa: '', tipo: 'R', de: '', ate: '', conta: '', pessoa: '', quebra: 'dia' }).length > 0);
});

test('Fluxo de Caixa: bank balance, overdue first, running balance and projections', () => {
  const f = { empresa: '', de: '2026-11-27', ate: '2026-12-31', agrupar: 'mes', resumoBancos: '', projPag: '', projRec: '', projecoes: 'true' };
  const linhas = fluxoDeCaixa(f);
  const inicial = CONTAS_BANCO.reduce((s, c) => s + saldoDaConta(c.conta, '2026-11-27'), 0);
  assert.equal(linhas[0].periodo, 'Saldo nos bancos até 26/11/2026');
  assert.ok(Math.abs(Number(linhas[0].saldoAcumulado) - inicial) < 0.01);
  assert.match(String(linhas[1].periodo), /^Atrasados/);
  // O saldo acumulado da última linha = saldo inicial + tudo o que entra − tudo o que sai.
  const resto = linhas.slice(1);
  const liquido = resto.reduce((s, l) => s + Number(l.saldoPeriodo), 0);
  assert.ok(Math.abs(Number(linhas[linhas.length - 1].saldoAcumulado) - (inicial + liquido)) < 0.01);
  const abertos = TITULOS_EXEMPLO.filter((t) => !t.cancelado && t.saldo > 0 && (t.programacao || t.vencimento) <= '2026-12-31');
  const soma = (k: string) => Math.round(resto.reduce((s, l) => s + Number(l[k]), 0) * 100) / 100;
  assert.equal(soma('pagamentos'), Math.round(abertos.filter((t) => t.tipo === 'P').reduce((s, t) => s + t.saldo, 0) * 100) / 100);
  const pendentes = PROJECOES_EXEMPLO.filter((p) => !p.efetivada && p.vencimento <= '2026-12-31');
  assert.equal(soma('projPagar'), pendentes.filter((p) => p.tipo === 'P').reduce((s, p) => s + p.valor, 0));
  assert.equal(fluxoDeCaixa({ ...f, projecoes: '' }).slice(1).reduce((s, l) => s + Number(l.projPagar), 0), 0);
  // Projeção fixa: entra em cada mês do intervalo (novembro e dezembro).
  assert.equal(fluxoDeCaixa({ ...f, projecoes: '', projPag: '1.000' }).slice(1).reduce((s, l) => s + Number(l.projPagar), 0), 2000);
  assert.equal(fluxoDeCaixa({ ...f, resumoBancos: 'true' }).length, linhas.length + CONTAS_BANCO.length);
  assert.ok(fluxoDeCaixa({ ...f, agrupar: 'semana' }).some((l) => String(l.periodo).startsWith('Semana de ')));
});

test('Projeções: pending by default; efetivadas apart', () => {
  assert.ok(filtrarProjecoes(FILTRO_PROJECOES).every((p) => !p.efetivada));
  assert.ok(filtrarProjecoes({ ...FILTRO_PROJECOES, efetivada: 'sim' }).every((p) => p.efetivada));
  assert.ok(relatorioFinanceiro('fluxo-caixa'));
});

test('Bancos/Caixa: every payment is a bank movement; statement with running balance; transfers net zero', () => {
  const baixas = TITULOS_EXEMPLO.flatMap((t) => t.baixas);
  assert.equal(MOVIMENTOS_BANCO.filter((m) => m.origem === 'baixa').length, baixas.length);
  const transferencias = MOVIMENTOS_BANCO.filter((m) => m.origem === 'transferencia');
  assert.equal(transferencias.reduce((s, m) => s + m.valor, 0), 0);
  const conta = CONTAS_BANCO[1].conta;
  const filtro = { empresa: '', conta, de: '2026-11-01', ate: '2026-11-30', pessoa: '', plano: '', centro: '', texto: '', historicoPadrao: '', valorDe: '', valorAte: '', tipo: 'ambos' };
  const r = extrato(filtro);
  assert.equal(r.comSaldo, true);
  assert.equal(r.saldoAnterior, saldoDaConta(conta, '2026-11-01'));
  assert.ok(Math.abs(r.saldoFinal - saldoDaConta(conta, '2026-12-01')) < 0.01);
  assert.equal(r.linhas[r.linhas.length - 1].saldo, r.saldoFinal);
  const saidas = extrato({ ...filtro, tipo: 'saida' });
  assert.equal(saidas.comSaldo, false);
  assert.ok(saidas.linhas.every((m) => m.valor < 0));
  const saldos = saldosEm('2026-11-30');
  assert.ok(Math.abs(saldos.find((c) => c.conta === conta)!.saldo - saldoDaConta(conta, '2026-12-01')) < 0.01);
  assert.ok(saldos.some((c) => c.aConciliar > 0));
});

test('Conciliação: November grid has suggestions, a rule line, a bank-only and a system-only line; balances follow each side', () => {
  const conta = CONTAS_CONCILIACAO[0].conta;
  const grade = montarGrade(conta, '2026-11-01', '2026-11-27', '2026-11-27', EXTRATO_BANCO, MOVIMENTOS_BANCO, CONCILIACOES_INICIAIS);
  const tipos = new Set(grade.map((l) => l.tipo));
  for (const t of ['conc', 'sug', 'regra', 'ex', 'mv', 'saldo']) assert.ok(tipos.has(t as never), t);
  assert.equal(grade.filter((l) => l.tipo === 'saldo').length, 27);
  const ultimo = grade.filter((l) => l.tipo === 'saldo').pop()!;
  const soBanco = EXTRATO_BANCO.filter((x) => x.conta === conta && x.data >= '2026-11-01' && x.data <= '2026-11-27').reduce((s, x) => s + x.valor, 0);
  const soSistema = MOVIMENTOS_BANCO.filter((m) => m.conta === conta && m.origem !== 'saldo_inicial' && m.data >= '2026-11-01' && m.data <= '2026-11-27').reduce((s, m) => s + m.valor, 0);
  assert.ok(Math.abs((ultimo.saldoEx! - ultimo.saldoMv!) - (soBanco - soSistema)) < 0.01);
  // Aceitar todas as sugestões deixa o dia delas conciliado.
  const sug = grade.filter((l) => l.tipo === 'sug');
  const concs = [...CONCILIACOES_INICIAIS, ...sug.map((l, i) => ({ id: 1000 + i, ex: [l.ex!.id], mv: [l.mv!.id] }))];
  const dia = sug[0].ex!.data;
  assert.equal(situacaoDoDia(conta, dia, EXTRATO_BANCO, MOVIMENTOS_BANCO, CONCILIACOES_INICIAIS), 'pendente');
  const resto = grade.some((l) => (l.tipo === 'ex' || l.tipo === 'regra' || l.tipo === 'mv') && (l.ex?.data ?? l.mv?.data) === dia);
  assert.equal(situacaoDoDia(conta, dia, EXTRATO_BANCO, MOVIMENTOS_BANCO, concs), resto ? 'pendente' : 'ok');
  assert.equal(situacaoDoDia(conta, '2026-10-05', EXTRATO_BANCO, MOVIMENTOS_BANCO, CONCILIACOES_INICIAIS), 'ok');
});

test('lerOfx reads SGML transactions', () => {
  const ofx = `OFXHEADER:100
DATA:OFXSGML
CHARSET:1252
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261126120000[-3:BRT]<TRNAMT>-3.20<FITID>A1<CHECKNUM>000123<MEMO>Iof
</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261127<TRNAMT>1500,00<FITID>A2<NAME>PIX RECEBIDO</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
  assert.deepEqual(lerOfx(ofx), [
    { data: '2026-11-26', valor: -3.2, fitid: 'A1', documento: '000123', historico: 'IOF' },
    { data: '2026-11-27', valor: 1500, fitid: 'A2', documento: '', historico: 'PIX RECEBIDO' },
  ]);
  assert.throws(() => lerOfx('qualquer coisa'), /OFX/);
});

test('Cheques: one default status; search by number, holder or bank; type, status and due date filters', () => {
  assert.equal(STATUS_CHEQUES.filter((x) => x.padrao).length, 1);
  assert.ok(CHEQUES_EXEMPLO.every((x) => STATUS_CHEQUES.some((st) => st.id === x.status)));
  const todos = filtrarCheques(FILTRO_CHEQUES);
  assert.equal(todos.length, CHEQUES_EXEMPLO.length);
  assert.ok(todos.every((x, i) => i === 0 || todos[i - 1].vencimento >= x.vencimento));
  assert.deepEqual(filtrarCheques({ ...FILTRO_CHEQUES, busca: 'joao' }).map((x) => x.numero).sort(), ['000112', '000118']);
  assert.deepEqual(filtrarCheques({ ...FILTRO_CHEQUES, tipo: 'E' }).map((x) => x.id), [7]);
  assert.ok(filtrarCheques({ ...FILTRO_CHEQUES, status: '4' }).every((x) => x.status === 4));
  assert.ok(filtrarCheques({ ...FILTRO_CHEQUES, de: '2026-12-01', ate: '2026-12-31' }).every((x) => x.vencimento.startsWith('2026-12')));
});

test('Adiantamentos/Empréstimos: titles with the advance situation; open by default, both types', () => {
  const abertos = filtrarAdiantamentos(FILTRO_ADIANTAMENTOS);
  assert.ok(abertos.length > 0 && abertos.every((t) => ehAdiantamento(t) && !t.cancelado));
  assert.ok(abertos.some((t) => t.tipo === 'P') && abertos.some((t) => t.tipo === 'R'));
  assert.ok(filtrarAdiantamentos({ ...FILTRO_ADIANTAMENTOS, situacao: 'cancelados' }).every((t) => t.cancelado));
  assert.ok(filtrarAdiantamentos({ ...FILTRO_ADIANTAMENTOS, tipo: 'R' }).every((t) => t.tipo === 'R'));
  const usado = abertos.find((t) => t.numero === 'ADT-0008')!;
  assert.equal(usado.valor - usado.saldo, 5000);
});

test('every baixa has its recibo with the same value, and the recibo is reconciled when its bank entry is', () => {
  const baixas = TITULOS_EXEMPLO.flatMap((t) => t.baixas.map((b) => ({ t, b })));
  assert.ok(baixas.length > 0);
  for (const { t, b } of baixas) {
    const r = RECIBOS_EXEMPLO.find((x) => x.numero === b.recibo);
    assert.ok(r && !r.avulso, `recibo ${b.recibo}`);
    assert.equal(r.tipo, t.tipo);
    assert.equal(r.valor, Math.round((b.valor + b.juros + b.multa - b.desconto) * 100) / 100);
    assert.ok(r.titulos.some((x) => x.id === t.id));
    assert.equal(r.conciliado, MOVIMENTOS_BANCO.some((m) => m.recibo === b.recibo && m.conciliado));
  }
  assert.equal(new Set(RECIBOS_EXEMPLO.map((r) => r.numero)).size, RECIBOS_EXEMPLO.length, 'recibo numbers are unique');
  const avulsos = RECIBOS_EXEMPLO.filter((r) => r.avulso);
  assert.equal(avulsos.length, 2);
  assert.ok(avulsos.every((r) => r.titulos.length === 0 && !r.conta && r.referente));
});

test('recibo filters follow FN_Recibos: type, Crédito/Adto, no cancelled, period and título number', () => {
  const todos = { ...filtroRecibosPadrao('2026-11-27'), de: '' };
  assert.equal(filtrarRecibos(todos).length, RECIBOS_EXEMPLO.length);
  assert.equal(filtrarRecibos({ ...todos, situacao: 'cancelado' }).length, 0);
  assert.equal(filtrarRecibos({ ...todos, tipo: 'A' }).length, 0);
  const adto = filtrarRecibos({ ...todos, tipo: 'C' });
  assert.ok(adto.length >= 2 && adto.every((r) => r.adiantamento));
  assert.ok(filtrarRecibos({ ...todos, tipo: 'P' }).every((r) => r.tipo === 'P' && !r.adiantamento));
  const padrao = filtrarRecibos(filtroRecibosPadrao('2026-11-27'));
  assert.ok(padrao.length > 0 && padrao.every((r) => r.data >= '2026-10-28'));
  assert.ok(padrao.every((r, i) => i === 0 || padrao[i - 1].data >= r.data), 'newest first');
  const porTitulo = filtrarRecibos({ ...todos, titulo: 'EMP-0002' });
  assert.equal(porTitulo.length, 1);
  assert.equal(porTitulo[0].pessoa, 'João Modelo de Souza');
});

test('Orçamento: realizado comes from título baixas and bank entries (cash, absolute), synthetic accounts sum their children', () => {
  const m = matrizOrcamento(filtroOrcamentoPadrao('2026-11-30'));
  assert.deepEqual(m.meses, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const linha = (classificacao: string) => m.linhas.find((l) => l.classificacao === classificacao)!;
  assert.equal(linha('2.1.02').realizado[9], 103856.69, 'steel paid in October, both companies');
  assert.equal(linha('2.1.02').realizado[10], 28982.72);
  assert.equal(linha('4.4.01').realizado[9], 144.8, 'bank fees of both accounts');
  assert.equal(linha('1.1.01').realizado[10], 48500, 'received sales');
  assert.equal(linha('2.1.02').orcado[0], 78000);
  assert.equal(linha('4.1.01').orcado[11], 270000, 'December payroll carries the 13th salary');
  assert.ok(!m.linhas.some((l) => l.classificacao.startsWith('1.3') || l.classificacao.startsWith('2.2')), 'advances stay out of the budget');
  for (const s of m.linhas.filter((l) => !l.analitica)) {
    const filhas = m.linhas.filter((l) => l.analitica && l.classificacao.startsWith(`${s.classificacao}.`));
    assert.equal(s.totalOrcado, Math.round(filhas.reduce((a, l) => a + l.totalOrcado, 0) * 100) / 100, s.classificacao);
    s.realizado.forEach((v, i) => assert.equal(v, Math.round(filhas.reduce((a, l) => a + l.realizado[i], 0) * 100) / 100, `${s.classificacao} mês ${i + 1}`));
  }
  assert.equal(variacaoOrcamento(100, 80), -20);
  assert.equal(variacaoOrcamento(0, 80), 0);
});

test('Orçamento filters: company (group-wide budget counts for every company), cost centre, month and only accounts with movement', () => {
  const base = filtroOrcamentoPadrao('2026-11-30');
  const artebase = matrizOrcamento({ ...base, empresa: '2' });
  const linha = (m: ReturnType<typeof matrizOrcamento>, c: string) => m.linhas.find((l) => l.classificacao === c)!;
  assert.equal(linha(artebase, '2.1.02').realizado[9], 19381.81);
  assert.equal(linha(artebase, '2.1.02').orcado[0], 18000);
  assert.equal(linha(artebase, '4.4.02').orcado[0], 20, 'IOF budget has no company: it counts for any');
  assert.equal(linha(artebase, '4.4.02').proprio![0], 0, 'but it is not this company\'s own value');
  const obras = matrizOrcamento({ ...base, centro: 'OBRAS', soMovimento: true });
  assert.deepEqual(obras.linhas.map((l) => l.classificacao), ['1', '1.1', '1.1.01']);
  const dezembro = matrizOrcamento({ ...base, tipo: 'mes', mes: '12' });
  assert.deepEqual(dezembro.meses, [12]);
  assert.equal(linha(dezembro, '4.1.01').totalOrcado, 270000);
  assert.equal(matrizOrcamento({ ...base, ano: '2025' }).linhas.every((l) => !l.totalOrcado && !l.totalRealizado), true);
});

test('Orçamento Editar/Gravar writes the filter company/centre value, zero deletes, synthetic and invalid values are refused', () => {
  const f = { ...filtroOrcamentoPadrao('2026-11-30'), empresa: '1', centro: 'FÁBRICA' };
  assert.equal(valorOrcado('2.500,50'), 2500.5);
  assert.equal(valorOrcado(''), 0);
  assert.ok(Number.isNaN(valorOrcado('abc')));
  const r = gravarOrcamento(ORCAMENTO_EXEMPLO, f, [{ conta: 17, mes: 1, valor: '2.500,00' }, { conta: 20, mes: 2, valor: '' }]);
  assert.ok(!('erro' in r));
  if ('erro' in r) return;
  assert.equal(r.gravados, 1);
  assert.equal(r.apagados, 1);
  const m = matrizOrcamento(f, r.lancamentos);
  const linha = (c: string) => m.linhas.find((l) => l.classificacao === c)!;
  assert.equal(linha('3.1.04').orcado[0], 2500);
  assert.equal(linha('3.1.04').proprio![0], 2500);
  assert.equal(linha('3.2.09').orcado[1], 0);
  assert.equal(linha('3.2.09').orcado[2], 2000, 'other months untouched');
  assert.equal(r.lancamentos.length, ORCAMENTO_EXEMPLO.length - 1, 'one replaced, one removed');
  assert.equal(ORCAMENTO_EXEMPLO.length, 16 * 12, 'the sample list itself is not changed');
  assert.deepEqual(gravarOrcamento(ORCAMENTO_EXEMPLO, f, [{ conta: 16, mes: 1, valor: '10' }]), { erro: 'A conta MANUTENÇÃO é sintética: o orçado dela é a soma das analíticas.' });
  assert.deepEqual(gravarOrcamento(ORCAMENTO_EXEMPLO, f, [{ conta: 17, mes: 3, valor: '-5' }]), { erro: 'Valor inválido: "-5" (Mar).' });
});

test('Orçado × Realizado: analytic accounts with budget or actual, difference and % realized; month and company filters', () => {
  assert.ok(relatorioFinanceiro('orcado-realizado'));
  const ano = orcadoRealizado({ empresa: '', ano: '2026', mes: '' });
  const linha = (ls: typeof ano, conta: string) => ls.find((l) => String(l.conta).startsWith(conta))!;
  assert.ok(ano.every((l) => !/^1\.3|^2\.2/.test(String(l.conta))), 'advances stay out');
  assert.ok(ano.every((l) => String(l.conta).split(' - ')[0].split('.').length === 3), 'only analytic accounts');
  assert.deepEqual(linha(ano, '2.1.02'), { conta: '2.1.02 - AÇO PARA ARMAÇÃO', orcado: 936000, realizado: 132839.41, diferenca: 803160.59, percentual: 14.2 });
  const outubro = orcadoRealizado({ empresa: '', ano: '2026', mes: '10' });
  assert.deepEqual(linha(outubro, '4.4.01'), { conta: '4.4.01 - TARIFAS BANCÁRIAS', orcado: 150, realizado: 144.8, diferenca: 5.2, percentual: 96.5 });
  const artebase = orcadoRealizado({ empresa: '2', ano: '2026', mes: '10' });
  assert.equal(linha(artebase, '2.1.02').realizado, 19381.81);
  assert.equal(linha(artebase, '4.4.02').orcado, 20, 'group-wide budget counts for any company');
  assert.deepEqual(orcadoRealizado({ empresa: '', ano: '2025', mes: '' }), []);
});

test('Exclusão de Baixas: one line per título baixa, with its recibo; FN_LancamentosBaixas filters; Total/Parcial form', () => {
  const todas = TITULOS_EXEMPLO.reduce((n, t) => n + t.baixas.length, 0);
  assert.equal(BAIXAS_EXCLUSAO.length, todas);
  for (const b of BAIXAS_EXCLUSAO) {
    const r = RECIBOS_EXEMPLO.find((x) => x.numero === b.recibo)!;
    assert.ok(r.titulos.some((t) => t.id === b.tituloId), `recibo ${b.recibo}`);
    assert.equal(b.conciliado, r.conciliado);
    assert.equal(b.outras, r.titulos.length - 1);
    const t = TITULOS_EXEMPLO.find((x) => x.id === b.tituloId)!;
    assert.equal(b.forma, t.saldo === 0 && !t.cancelado ? 'T' : 'P', `${b.numero}/${b.sequencia}`);
  }
  const pagar = filtrarBaixas(FILTRO_BAIXAS);
  const receber = filtrarBaixas({ ...FILTRO_BAIXAS, tipo: 'R' });
  assert.equal(pagar.length + receber.length, todas);
  assert.ok(pagar.every((b) => b.tipo === 'P') && receber.every((b) => b.tipo === 'R'));
  assert.ok(pagar.every((b, i) => i === 0 || pagar[i - 1].data >= b.data), 'newest first');
  const um = pagar[0];
  assert.deepEqual(filtrarBaixas({ ...FILTRO_BAIXAS, pagamento: String(um.recibo), numero: um.numero.slice(0, 3).toLowerCase(), sequencia: String(um.sequencia) })
    .map((b) => b.id), [um.id]);
  assert.ok(filtrarBaixas({ ...FILTRO_BAIXAS, data: um.data, conta: um.conta }).every((b) => b.data === um.data && b.conta === um.conta));
  assert.equal(filtrarBaixas({ ...FILTRO_BAIXAS, empresa: '2' }).every((b) => b.empresa === 2), true);
  assert.equal(filtrarBaixas({ ...FILTRO_BAIXAS, pessoa: 'Ninguém' }).length, 0);
});

test('Plano de Contas: every account used by títulos, bank and projections is registered; search and Gravar check like the ERP', () => {
  const nomes = new Set(PLANO_CONTAS_EXEMPLO.map((c) => `${c.classificacao} - ${c.descricao}`));
  const usadas = [...TITULOS_EXEMPLO.flatMap((t) => t.rateio.map((r) => r.plano)), ...MOVIMENTOS_BANCO.filter((m) => m.plano).map((m) => m.plano),
    ...PROJECOES_EXEMPLO.map((p) => p.plano)];
  for (const u of usadas) assert.ok(nomes.has(u), u);
  for (const c of PLANO_CONTAS_EXEMPLO.filter((x) => x.classificacao.includes('.'))) {
    const mae = PLANO_CONTAS_EXEMPLO.find((x) => x.classificacao === c.classificacao.split('.').slice(0, -1).join('.'));
    assert.ok(mae && !mae.analitica, `conta-mãe de ${c.classificacao}`);
    assert.equal(c.grau, c.classificacao.split('.').length);
  }
  assert.ok(PLANO_CONTAS_EXEMPLO.filter((c) => c.marcas.includes('Não Considerar no Painel Orçamento')).every((c) => /^(1\.3|2\.2)/.test(c.classificacao)));
  const todas = filtrarPlano('');
  assert.equal(todas.length, PLANO_CONTAS_EXEMPLO.length);
  assert.ok(todas.every((c, i) => i === 0 || todas[i - 1].classificacao.localeCompare(c.classificacao, 'pt-BR', { numeric: true }) < 0), 'classification order');
  assert.deepEqual(filtrarPlano('tarifas').map((c) => c.classificacao), ['4.4.01']);
  assert.deepEqual(filtrarPlano('4.4').map((c) => c.classificacao), ['4.4', '4.4.01', '4.4.02']);
  assert.ok(filtrarPlano('despesas operacionais').some((c) => c.classificacao === '3.2.05'), 'by grouping');
  assert.equal(conferirConta({ id: null, classificacao: '', descricao: 'X' }), 'Informe a Conta.');
  assert.equal(conferirConta({ id: null, classificacao: '4.4.03', descricao: ' ' }), 'Informe a Descrição.');
  assert.equal(conferirConta({ id: null, classificacao: '4.4.01', descricao: 'X' }), 'A conta 4.4.01 já existe (29 - TARIFAS BANCÁRIAS).');
  assert.equal(conferirConta({ id: 29, classificacao: '4.4.01', descricao: 'TARIFAS' }), '');
  assert.equal(conferirConta({ id: null, classificacao: '4.4.03', descricao: 'JUROS PAGOS' }), '');
});

test('Tipos de Documentos: every título document type is registered on its side; search by type and text; Gravar checks like the ERP', () => {
  for (const t of TITULOS_EXEMPLO) {
    assert.ok(TIPOS_DOCUMENTO_EXEMPLO.some((d) => d.tipo === t.tipo && rotuloTipoDocumento(d) === t.tipoDocumento), `${t.tipo} ${t.tipoDocumento}`);
  }
  for (const d of TIPOS_DOCUMENTO_EXEMPLO.filter((x) => x.tipoAdiantamento)) {
    assert.equal(tipoDocumentoExemplo(d.tipoAdiantamento!)?.tipo, d.tipo, `advance type of ${d.id} is on the same side`);
  }
  assert.deepEqual(filtrarTiposDocumento('R', '').map((d) => d.abreviatura), ['BOL', 'DP', 'PIX', 'ADC']);
  assert.deepEqual(filtrarTiposDocumento('P', 'adiant').map((d) => d.abreviatura), ['ADF']);
  assert.deepEqual(filtrarTiposDocumento('P', 'pix').map((d) => d.id), [3]);
  assert.equal(conferirTipoDocumento({ tipo: '', abreviatura: 'X', descricao: 'X' }), 'Informe o Tipo (Pagar ou Receber).');
  assert.equal(conferirTipoDocumento({ tipo: 'P', abreviatura: ' ', descricao: 'X' }), 'Informe a Abreviatura.');
  assert.equal(conferirTipoDocumento({ tipo: 'P', abreviatura: 'ABCDEFG', descricao: 'X' }), 'A Abreviatura tem até 6 letras.');
  assert.equal(conferirTipoDocumento({ tipo: 'R', abreviatura: 'CHQ', descricao: '' }), 'Informe a Descrição.');
  assert.equal(conferirTipoDocumento({ tipo: 'R', abreviatura: 'CHQ', descricao: 'CHEQUE' }), '');
});

test('Situações de Títulos: every situation the títulos use is registered, NORMAL is the default; search and Gravar check like the ERP', () => {
  const descricoes = SITUACOES_TITULO_EXEMPLO.map((s) => s.descricao);
  for (const s of [...SITUACOES_TITULO, ...TITULOS_EXEMPLO.map((t) => t.situacao)]) assert.ok(descricoes.includes(s), s);
  assert.deepEqual(SITUACOES_TITULO_EXEMPLO.filter((s) => s.padrao).map((s) => s.descricao), ['NORMAL']);
  assert.equal(filtrarSituacoes('').length, SITUACOES_TITULO_EXEMPLO.length);
  assert.deepEqual(filtrarSituacoes('titulo').map((s) => s.abreviatura), ['REC', 'DES'], 'without accents');
  assert.deepEqual(filtrarSituacoes('cre').map((s) => s.id), [2]);
  assert.equal(conferirSituacao({ descricao: ' ', abreviatura: '' }), 'Informe a Descrição.');
  assert.equal(conferirSituacao({ descricao: 'X', abreviatura: 'ABCDEFG' }), 'A Abreviatura tem até 6 letras.');
  assert.equal(conferirSituacao({ descricao: 'EM COBRANÇA', abreviatura: '' }), '');
});

test('Condições de Pagamento: the Lançamento de Títulos conditions are registered; filters and Gravar check like the ERP', () => {
  for (const c of [1, 2, 3, 4]) assert.ok(CONDICOES_EXEMPLO.some((x) => x.id === c && x.ativo && x.empresa === null), `condição ${c}`);
  assert.deepEqual(filtrarCondicoes(FILTRO_CONDICOES).map((c) => c.id), [1, 2, 3, 4, 5], 'opens on Ativos');
  assert.deepEqual(filtrarCondicoes({ ...FILTRO_CONDICOES, situacao: 'nao' }).map((c) => c.descricao), ['120 DIAS']);
  assert.equal(filtrarCondicoes({ ...FILTRO_CONDICOES, situacao: '' }).length, CONDICOES_EXEMPLO.length);
  assert.deepEqual(filtrarCondicoes({ ...FILTRO_CONDICOES, empresa: '2' }).map((c) => c.descricao), ['15/30/45 DIAS'], 'company filter is exact, like the ERP');
  assert.deepEqual(filtrarCondicoes({ ...FILTRO_CONDICOES, texto: 'vista' }).map((c) => c.id), [1], 'without accents');
  const ok = { descricao: '10/20', parcelas: '2', intervalo: '10', primeira: '10' };
  assert.equal(conferirCondicao(ok), '');
  assert.equal(conferirCondicao({ ...ok, descricao: '' }), 'Informe a Descrição.');
  assert.equal(conferirCondicao({ ...ok, parcelas: '0' }), 'Parcelas: um número de 1 a 360.');
  assert.equal(conferirCondicao({ ...ok, parcelas: '361' }), 'Parcelas: um número de 1 a 360.');
  assert.equal(conferirCondicao({ ...ok, intervalo: '-1' }), 'Intervalo de Dias: um número de 0 a 3650.');
  assert.equal(conferirCondicao({ ...ok, primeira: '3651' }), 'Primeira Parcela (dias): um número de 0 a 3650.');
});

test('Meios de Pagamento: the Lançamento de Títulos meios are registered; search in description order; Gravar checks like the ERP', () => {
  for (const m of MEIOS_PAGAMENTO) assert.ok(MEIOS_EXEMPLO.some((x) => x.descricao === m && x.ativo), m);
  assert.deepEqual(filtrarMeios('').map((m) => m.abreviatura), ['BOL', 'CC', 'CHQ', 'DIN', 'PIX', 'TED'], 'description order');
  assert.deepEqual(filtrarMeios('transferencia').map((m) => m.abreviatura), ['TED'], 'without accents');
  assert.deepEqual(filtrarMeios('chq').map((m) => m.descricao), ['CHEQUE'], 'by abbreviation');
  assert.equal(conferirMeio({ descricao: '', abreviatura: '', forma: 'PIX' }), 'Informe a Descrição.');
  assert.equal(conferirMeio({ descricao: 'X', abreviatura: 'ABCDEFG', forma: 'PIX' }), 'A Abreviatura tem até 6 letras.');
  assert.equal(conferirMeio({ descricao: 'X', abreviatura: '', forma: '' }), 'Escolha a Forma de Pagamento.');
  assert.equal(conferirMeio({ descricao: 'DÉBITO AUTOMÁTICO', abreviatura: 'DA', forma: 'Débito em conta' }), '');
});

test('Bandeiras de Cartão: situation filter opens on Ativo, name order; Gravar checks name, days and rates like the ERP', () => {
  assert.deepEqual(filtrarBandeiras('', 'Ativo').map((b) => b.descricao), ['ELO', 'MASTERCARD', 'PIX', 'VISA']);
  assert.deepEqual(filtrarBandeiras('', 'Desativar apenas para novos lançamentos').map((b) => b.descricao), ['HIPERCARD']);
  assert.equal(filtrarBandeiras('', '').length, BANDEIRAS_EXEMPLO.length);
  assert.deepEqual(filtrarBandeiras('master', 'Ativo').map((b) => b.id), [2]);
  const ok = { descricao: 'AMEX', diasDebito: '', taxaDebito: '', diasCredito: '30', taxaCredito: '3,5' };
  assert.equal(conferirBandeira(ok), '');
  assert.equal(conferirBandeira({ ...ok, descricao: ' ' }), 'Informe o Nome do Cartão.');
  assert.equal(conferirBandeira({ ...ok, diasDebito: '400' }), 'Dias para Recebimento: um número de 0 a 365.');
  assert.equal(conferirBandeira({ ...ok, taxaDebito: '101' }), '% Taxa Adm.: uma porcentagem de 0 a 100.');
  assert.equal(conferirBandeira({ ...ok, diasCredito: 'x' }), 'Dias para Recebimento (Intervalo Parcelas): um número de 0 a 365.');
  assert.equal(conferirBandeira({ ...ok, taxaCredito: '-1' }), '% Taxa Adm. Crédito: uma porcentagem de 0 a 100.');
});

test('Centros de Custo: every centre used by títulos and bank is registered; Situação filter (only "Ativo" is active); Gravar like the ERP', () => {
  const nomes = CENTROS_EXEMPLO.map((c) => c.descricao);
  for (const c of [...TITULOS_EXEMPLO.flatMap((t) => t.rateio.map((r) => r.centro)), ...MOVIMENTOS_BANCO.filter((m) => m.centro).map((m) => m.centro)]) {
    assert.ok(nomes.includes(c), c);
  }
  assert.equal(CENTROS_EXEMPLO.find((c) => c.id === 4)?.descricao, 'OBRAS', 'the help text says centre 4 - OBRAS');
  assert.deepEqual(filtrarCentros('', 'sim').map((c) => c.id), [1, 2, 3, 4]);
  assert.deepEqual(filtrarCentros('', 'nao').map((c) => c.descricao), ['FROTA']);
  assert.equal(filtrarCentros('', '').length, CENTROS_EXEMPLO.length);
  assert.deepEqual(filtrarCentros('fabrica', '').map((c) => c.id), [1], 'without accents');
  assert.equal(conferirCentro({ descricao: '', situacao: 'Ativo' }), 'Informe a Descrição.');
  assert.equal(conferirCentro({ descricao: 'PROJETOS', situacao: '' }), 'Escolha a Situação.');
  assert.equal(conferirCentro({ descricao: 'PROJETOS', situacao: 'Ativo' }), '');
});

test('Sub Centros de Custo: every subcentre used by títulos is registered; Situação filter and search', () => {
  const nomes = SUBCENTROS_EXEMPLO.map((s) => s.descricao);
  for (const s of TITULOS_EXEMPLO.flatMap((t) => t.rateio.map((r) => r.subcentro)).filter(Boolean)) assert.ok(nomes.includes(s), s);
  assert.deepEqual(filtrarSubcentros('', 'sim').map((s) => s.id), [1, 2, 3, 4]);
  assert.deepEqual(filtrarSubcentros('', 'nao').map((s) => s.descricao), ['CAMINHÃO MUNCK']);
  assert.equal(filtrarSubcentros('', '').length, SUBCENTROS_EXEMPLO.length);
  assert.deepEqual(filtrarSubcentros('ponte', 'sim').map((s) => s.id), [1, 4]);
  assert.deepEqual(filtrarSubcentros('caminhao', '').map((s) => s.id), [5], 'without accents');
});

test('Históricos: every bank entry history is registered; code is exact, description by part; Gravar like the ERP', () => {
  const nomes = HISTORICOS_EXEMPLO.map((h) => h.descricao);
  for (const m of MOVIMENTOS_BANCO.filter((x) => x.origem === 'lancamento' || x.origem === 'transferencia')) assert.ok(nomes.includes(m.historico), m.historico);
  assert.equal(filtrarHistoricos('', '').length, HISTORICOS_EXEMPLO.length);
  assert.deepEqual(filtrarHistoricos('3', '').map((h) => h.descricao), ['IOF']);
  assert.deepEqual(filtrarHistoricos('', 'transferencia').map((h) => h.id), [4], 'without accents');
  assert.deepEqual(filtrarHistoricos('1', 'iof'), []);
  assert.equal(conferirHistorico(' '), 'Informe a Descrição.');
  assert.equal(conferirHistorico('X'.repeat(201)), 'A Descrição tem até 200 letras.');
  assert.equal(conferirHistorico('PAGAMENTO DE FORNECEDOR'), '');
});

test('Cadastro de Bancos/Caixa: every account with bank movements is registered; balance = sum of its movements; filters; Gravar like the ERP', () => {
  const nomes = CONTAS_BANCARIAS_EXEMPLO.map((c) => c.descricao);
  for (const m of MOVIMENTOS_BANCO) assert.ok(nomes.includes(m.conta), m.conta);
  for (const c of CONTAS_BANCO) assert.equal(saldoContaBancaria(c.conta), saldoDaConta(c.conta, '2100-01-01'), c.conta);
  assert.deepEqual(filtrarContasBancarias({ texto: '', empresa: '', tipo: '' }).map((c) => c.id), [1, 2, 3, 4]);
  assert.deepEqual(filtrarContasBancarias({ texto: '', empresa: '', tipo: 'Banco' }).map((c) => c.id), [2, 3]);
  assert.deepEqual(filtrarContasBancarias({ texto: '', empresa: '', tipo: 'Outros' }).map((c) => c.descricao), ['COMPENSAÇÃO']);
  assert.deepEqual(filtrarContasBancarias({ texto: '', empresa: '2', tipo: '' }).map((c) => c.id), [3]);
  assert.deepEqual(filtrarContasBancarias({ texto: 'compensacao', empresa: '', tipo: '' }).map((c) => c.id), [4], 'without accents');
  assert.deepEqual(filtrarContasBancarias({ texto: '54321', empresa: '', tipo: '' }).map((c) => c.id), [3], 'by account number');
  assert.equal(conferirContaBancaria({ descricao: '', tipo: 'Caixa' }), 'Informe a Descrição.');
  assert.equal(conferirContaBancaria({ descricao: 'APLICAÇÃO', tipo: '' }), 'Escolha o Tipo.');
  assert.equal(conferirContaBancaria({ descricao: 'APLICAÇÃO', tipo: 'Banco(Conta Aplicação)' }), '');
});

test('Empresas: the ERP companies are registered with their bank of reference; no invented tax data; filters and Gravar like the ERP', () => {
  assert.deepEqual(EMPRESAS_CADASTRO.map((e) => [e.id, e.nome]), EMPRESAS.map((e) => [e.id, e.nome]));
  for (const e of EMPRESAS_CADASTRO) {
    assert.equal(e.cnpj, '', 'real company: CNPJ comes from Elevor, not invented');
    assert.equal(CONTAS_BANCO.find((c) => c.conta === e.bancoReferencia)?.empresa, e.id, `bank of reference of ${e.nome}`);
  }
  assert.equal(filtrarEmpresas({ texto: '', tipo: '', situacao: '' }).length, EMPRESAS_CADASTRO.length);
  assert.deepEqual(filtrarEmpresas({ texto: 'artebase', tipo: '', situacao: '' }).map((e) => e.id), [2]);
  assert.deepEqual(filtrarEmpresas({ texto: '', tipo: 'F', situacao: '' }), []);
  assert.deepEqual(filtrarEmpresas({ texto: '', tipo: '', situacao: 'nao' }), []);
  assert.equal(conferirEmpresa({ tipo: '', nome: 'X' }), 'Escolha o Tipo (Física ou Jurídica).');
  assert.equal(conferirEmpresa({ tipo: 'J', nome: ' ' }), 'Informe a Descrição.');
  assert.equal(conferirEmpresa({ tipo: 'J', nome: 'NOVA EMPRESA' }), '');
});

test('Obras: the obras of the measurement títulos are registered with their subcentre and client; filters; Gravar like the ERP', () => {
  for (const t of TITULOS_EXEMPLO.filter((x) => x.historico.startsWith('Medição'))) {
    const sub = t.rateio[0].subcentro;
    const obra = OBRAS_EXEMPLO.find((o) => o.nome === sub);
    assert.ok(obra, sub);
    assert.equal(SUBCENTROS_EXEMPLO.find((s) => s.id === obra!.subcentro)?.descricao, sub);
    assert.equal(obra!.cliente, t.pessoa);
  }
  for (const o of OBRAS_EXEMPLO) assert.ok(PESSOAS_EXEMPLO.some((p) => p.nome === o.cliente), o.cliente);
  assert.deepEqual(filtrarObras('', 'ativa').map((o) => o.nome), ['OBRA CENTRO', 'RESIDENCIAL EXEMPLO']);
  assert.deepEqual(filtrarObras('', 'inativa').map((o) => o.id), [3]);
  assert.deepEqual(filtrarObras('rex', '').map((o) => o.id), [2], 'by Plannix sigla');
  assert.deepEqual(filtrarObras('galpao', '').map((o) => o.id), [3], 'without accents');
  const ok = { nome: 'NOVA OBRA', situacao: 'Ativa', sigla: 'NOV', codigo: '103' };
  assert.equal(conferirObra(ok), '');
  assert.equal(conferirObra({ ...ok, nome: '' }), 'Informe o Nome.');
  assert.equal(conferirObra({ ...ok, situacao: '' }), 'Escolha a Situação.');
  assert.equal(conferirObra({ ...ok, sigla: 'X'.repeat(21) }), 'A Sigla no Plannix tem até 20 letras.');
  assert.equal(conferirObra({ ...ok, codigo: '10A' }), 'O Código da obra no Plannix é um número.');
});

test('Fases da Obra: type order, filters and Gravar', () => {
  assert.deepEqual(filtrarFases('', '', 'sim').map((f) => f.tipo), ['Pavimento', 'Pavimento', 'Pavimento', 'Fase', 'Fase', 'SubFase', 'SubFase', 'SubFase']);
  assert.deepEqual(filtrarFases('', 'Fase', 'sim').map((f) => f.descricao), ['ESTRUTURA', 'FUNDAÇÃO']);
  assert.deepEqual(filtrarFases('', '', 'nao').map((f) => f.descricao), ['MEZANINO']);
  assert.equal(filtrarFases('', '', '').length, FASES_EXEMPLO.length);
  assert.deepEqual(filtrarFases('fundacao', '', '').map((f) => f.id), [4], 'without accents');
  assert.equal(conferirFase(' '), 'Informe a Descrição.');
  assert.equal(conferirFase('X'.repeat(61)), 'A Descrição tem até 60 letras.');
  assert.equal(conferirFase('2º PAVIMENTO'), '');
});

test('Cadastros simples: every definition is consistent (unique labels, sample values and required fields are real fields)', () => {
  assert.equal(CADASTROS_SIMPLES.length, 16);
  for (const def of CADASTROS_SIMPLES) {
    const rotulos = camposDe(def).map((c) => c.rotulo);
    assert.equal(new Set(rotulos).size, rotulos.length, `${def.id}: duplicated labels`);
    for (const r of def.registros) for (const k of Object.keys(r.valores)) assert.ok(rotulos.includes(k), `${def.id}: ${k}`);
    for (const k of [...Object.keys(def.novo), ...def.obrigatorios, ...Object.keys(def.tamanhos ?? {}), ...Object.keys(def.faixas ?? {})]) assert.ok(rotulos.includes(k), `${def.id}: ${k}`);
    for (const fl of def.filtros ?? []) assert.ok(rotulos.includes(fl.campo), `${def.id}: filtro ${fl.campo}`);
    assert.equal(filtrarCadastro(def, { ...filtroInicial(def), situacao: '' }).length, def.registros.length, def.id);
    assert.ok(def.obrigatorios.length && conferirCadastro(def, {}).startsWith('Informe'), def.id);
  }
});

test('Cadastros simples: samples come from the other screens; filters and Gravar checks', () => {
  // Unidades, Marcas e Grupos de Produtos são catálogos reais: os registros vêm do Firestore (o teste abaixo).
  for (const id of ['unidades', 'marcas', 'grupos-produtos', 'cidades']) assert.ok(cadastroSimples(id)!.real && !cadastroSimples(id)!.registros.length, id);
  assert.deepEqual(cadastroSimples('naturezas-operacao')!.registros.map((r) => [r.id, r.valores.Descrição, r.valores.CFOP]), NATUREZAS.map((n) => [n.codigo, n.descricao, n.cfop]));
  for (const m of MOTIVOS_ACERTO) assert.ok(cadastroSimples('motivos')!.registros.some((r) => r.valores.Descrição === m && r.valores.Tipo === 'Acerto de Estoque'), m);
  const nat = cadastroSimples('naturezas-operacao')!;
  assert.deepEqual(filtrarCadastro(nat, { ...filtroInicial(nat), campos: { Tipo: 'Entrada' } }).map((r) => r.id), [1, 2]);
  assert.deepEqual(filtrarCadastro(nat, { ...filtroInicial(nat), texto: '5949' }).map((r) => r.id), [3], 'by CFOP');
  assert.equal(nat.registros.find((r) => r.id === 4)?.valores['CFOP fora do estado'], '6101');
  // Cidades é catálogo real desde 2026-12-08 (erp-catalogos/cidades): os filtros sobre itens do catálogo.
  const cid = defDoCatalogo(cadastroSimples('cidades')!, [
    { codigo: '1', nome: 'Chapecó', uf: 'SC', ibge: '4204202', cep: '89800000', tom: '', aliquotaISS: '' },
    { codigo: '10', nome: 'Chapecó', uf: 'RS', ibge: '', cep: '', tom: '', aliquotaISS: '' }, { codigo: '4928', nome: 'Estrela', uf: 'RS', ibge: '', cep: '', tom: '', aliquotaISS: '3' },
  ]);
  assert.deepEqual(filtrarCadastro(cid, { ...filtroInicial(cid), codigo: '1' }).map((r) => r.id), ['1'], 'code is exact');
  assert.deepEqual(filtrarCadastro(cid, { ...filtroInicial(cid), campos: { Descrição: 'chapeco', Estado: 'SC', CEP: '' } }).map((r) => r.id), ['1'], 'without accents, by UF');
  assert.deepEqual(cid.registros.find((r) => r.id === '4928')!.valores, { Código: '4928', Descrição: 'Estrela', Estado: 'RS', CEP: '', 'Alíquota ISSQN': '3', 'Código TOM': '', 'Código IBGE': '' });
  const maq = cadastroSimples('maquinas')!;
  assert.equal(filtrarCadastro(maq, filtroInicial(maq)).length, 5, 'no situation filter: inactive ones too');
  const motivos = cadastroSimples('motivos')!;
  assert.deepEqual(filtrarCadastro(motivos, filtroInicial(motivos)).map((r) => r.valores.Tipo), ['Cancelamento Pedido', 'Acerto de Estoque', 'Acerto de Estoque', 'Acerto de Estoque', 'Cancelamento Nota Fiscal']);
  const un = cadastroSimples('unidades')!;
  assert.equal(conferirCadastro(un, { Sigla: 'PECINHA' }), 'Sigla: até 6 letras.');
  assert.equal(conferirCadastro(un, { Sigla: 'PC', Descrição: 'PEÇA' }), '');
  const cidC = cadastroSimples('cidades')!;
  assert.equal(conferirCadastro(cidC, { Descrição: 'Estrela', Estado: 'RS', 'Alíquota ISSQN': '12' }), 'Alíquota ISSQN: um número de 0 a 10.');
  assert.equal(conferirCadastro(cidC, { Descrição: 'Estrela', Estado: 'RS', 'Alíquota ISSQN': '2,5' }), '');
});

test('Pedidos: the open sale items add up to each part\'s "a entregar" and the open purchases to the "a receber"; value = items − discount + freight', () => {
  const aberto = (tipo: 'V' | 'C', codigo: number) => PEDIDOS_EXEMPLO.filter((p) => p.tipo === tipo && p.situacao === 'normal').flatMap((p) => p.itens)
    .filter((i) => i.produto === codigo).reduce((s, i) => s + i.quantidade - i.entregue, 0);
  for (const p of PRODUTOS_PEDIDOS.filter((x) => x.aEntregar)) assert.equal(aberto('V', p.codigo), p.aEntregar, p.descricao);
  assert.equal(aberto('C', 1001), 20000);
  assert.equal(aberto('C', 1004), 1000);
  const p1215 = PEDIDOS_EXEMPLO.find((p) => p.numero === 1215)!;
  const produtos = p1215.itens.reduce((s, i) => s + Math.round(i.quantidade * i.valorUnitario * 100) / 100, 0);
  assert.equal(valorPedido(p1215), Math.round((produtos - 1500) * 100) / 100);
  const p1222 = PEDIDOS_EXEMPLO.find((p) => p.numero === 1222)!;
  assert.equal(p1222.pagamentos.reduce((s, g) => s + g.valor, 0), valorPedido(p1222));
  for (const p of PEDIDOS_EXEMPLO) for (const i of p.itens) assert.ok(i.fases.reduce((s, f) => s + f.quantidade, 0) <= i.quantidade, `${p.numero}/${i.item}`);
});

test('Consulta de Pedidos: opens on Venda, Normal and Pendentes; faturados, cancelled, compras and filters', () => {
  assert.deepEqual(filtrarPedidos(FILTRO_PEDIDOS).map((p) => p.numero), [1226, 1222, 1215]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, opcao: 'faturados', tipo: '' }).map((p) => p.numero), [1210, 1201]);
  assert.ok(PEDIDOS_EXEMPLO.filter(faturado).every((p) => p.notas.length || !pendente(p)));
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, situacao: 'cancelado', opcao: '' }).map((p) => p.numero), [1219]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, tipo: 'C', opcao: '' }).map((p) => p.numero), [1231, 1228, 1210]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, cliente: 'residencial' }).map((p) => p.numero), [1222]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, produto: '2001' }).map((p) => p.numero), [1226, 1215]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, tipo: '', opcao: '', vendas: '1' }).map((p) => p.numero), [1226, 1222, 1215, 1201]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, periodo: 'entrega', de: '2026-12-01', ate: '2026-12-31' }).map((p) => p.numero), [1226, 1215]);
});

test('Painel de Pedidos: one column per status shown on the panel, in description order; cancelled and invoiced orders stay out', () => {
  const { colunas, cartoes } = painelPedidos({ empresa: '', vendedor: '', centro: '' }, '2026-12-02');
  assert.deepEqual(colunas.map((c) => c.descricao), ['01-Orçamento', '02-Aberto', '03-Em Produção', '04-Liberado para Faturamento']);
  assert.deepEqual(cartoes.map((c) => c.pedido.numero), [1231, 1228, 1226, 1222, 1215]);
  assert.equal(cartoes.find((c) => c.pedido.numero === 1215)!.dias, 43);
  assert.deepEqual(painelPedidos({ empresa: '', vendedor: '', centro: '1' }).cartoes.map((c) => c.pedido.numero), [1231, 1228]);
  assert.deepEqual(painelPedidos({ empresa: '', vendedor: 'Ana Exemplo', centro: '' }).cartoes.map((c) => c.pedido.numero), [1226, 1215]);
});

test('Novo Pedido: Disponível = estoque minus the open sales in statuses that reserve stock; Gravar checks like the ERP', () => {
  const s = saldoParaPedido(2003, 1);
  assert.equal(s.estoque - s.disponivel, 12);
  const base = { cab: { empresa: '1', status: '2', cliente: '1021', tipo: 'V', formaModo: 'D' }, itens: [{ quantidade: '2', valorUnitario: '100', desconto: '', fases: [] }], pags: [] };
  assert.equal(conferirPedido(base), '');
  assert.equal(conferirPedido({ ...base, cab: { ...base.cab, cliente: '' } }), 'Escolha o cliente.');
  assert.equal(conferirPedido({ ...base, cab: { ...base.cab, tipo: 'C', cliente: '' } }), 'Escolha o fornecedor.');
  assert.equal(conferirPedido({ ...base, itens: [] }), 'O pedido precisa de pelo menos um produto.');
  assert.equal(conferirPedido({ ...base, itens: [{ ...base.itens[0], quantidade: '' }] }), 'Preencha Item 1: quantidade.');
  assert.equal(conferirPedido({ ...base, itens: [{ ...base.itens[0], quantidade: '0' }] }), 'Item 1: quantidade: no mínimo 0.');
  assert.equal(conferirPedido({ ...base, itens: [{ ...base.itens[0], desconto: '250' }] }), 'Item 1: desconto maior que o valor do item.');
  assert.equal(conferirPedido({ ...base, itens: [{ ...base.itens[0], fases: [{ quantidade: '1,5' }, { quantidade: '1' }] }] }),
    'Item 1: as fases somam 2,5, mais que a quantidade do item.');
  assert.equal(conferirPedido({ ...base, itens: [{ ...base.itens[0], item: 3, entregue: 4 }] }), 'Item 3: a quantidade não pode ficar abaixo do já entregue (4).');
  assert.equal(conferirPedido({ ...base, cab: { ...base.cab, desconto: '-1' } }), 'Desconto: no mínimo 0.');
  assert.equal(conferirPedido({ ...base, cab: { ...base.cab, sequenciaEntrega: '1,5' } }), 'Sequencia Entrega: número inteiro.');
  assert.equal(conferirPedido({ ...base, pags: [{ valor: '0' }] }), 'Forma de Pagamento, linha 1: valor: no mínimo 0,01.');
  assert.equal(conferirPedido({ ...base, cab: { ...base.cab, formaModo: 'S' }, pags: [{ valor: '0' }] }), '');
});

test('Relatório de Pedidos and Carteira a Entregar: open items by client, synthetic totals, components, and the open portfolio by obra and fase', () => {
  const def = relatorioComercial('pedidos')!;
  const f = { tipo: 'V', situacao: 'normal', faturamento: 'pendentes', tipo_analise: 'analitica', quebra: 'cliente', periodo: 'data', de: '2026-01-01', ate: '2026-12-31' };
  const linhas = relatorioPedidos(f);
  assert.deepEqual([...new Set(linhas.map((l) => l.numero))], [1222, 1215, 1226]);
  assert.equal(def.quebra instanceof Function ? def.quebra(f) : def.quebra, 'grupo');
  const sint = relatorioPedidos({ ...f, tipo_analise: 'sintetica' });
  assert.deepEqual(sint.map((l) => l.item_grupo), ['Condomínio Residencial Exemplo', 'Construtora Exemplo Ltda']);
  assert.equal(sint.reduce((s, l) => s + Number(l.saldo), 0), 24);
  const comp = relatorioPedidos({ ...f, quebra: 'componentes', numero: '1226' });
  assert.deepEqual(comp.map((l) => [l.grupo, l.quantidade]), [['1001 - CIMENTO CP V ARI', 760], ['1002 - AREIA MÉDIA LAVADA', 0.9], ['1003 - BRITA 1', 1.3], ['1010 - AÇO CA-50 10MM', 120]]);
  const carteira = carteiraEntregar({});
  assert.equal(carteira.reduce((s, l) => s + Number(l.falta), 0), 24);
  assert.deepEqual([...new Set(carteira.map((l) => l.obra))], ['OBRA CENTRO', 'RESIDENCIAL EXEMPLO']);
  assert.equal(carteira.filter((l) => l.fase === 'ESTRUTURA').length, carteira.length);
  assert.equal(carteiraEntregar({ ate: '2026-12-05' }).reduce((s, l) => s + Number(l.falta), 0), 2);
});

test('Configurador de Status: every order status is registered, active by default, with its previous and next statuses', () => {
  const def = cadastroSimples('status-pedido')!;
  for (const p of PEDIDOS_EXEMPLO) assert.ok(def.registros.some((r) => r.id === p.status), String(p.numero));
  assert.equal(filtrarCadastro(def, filtroInicial(def)).length, STATUS_PEDIDO.length);
  assert.deepEqual(def.registros.find((r) => r.id === 3)!.listas, { anteriores: [['2', '02-Aberto']], posteriores: [['4', '04-Liberado para Faturamento']] });
  assert.equal(def.registros.find((r) => r.id === 1)!.valores['Mostrar Painel'], 'Sim');
  assert.equal(conferirCadastro(def, { ...def.novo, Descrição: '' }), 'Informe Descrição.');
  assert.equal(conferirCadastro(def, { ...def.novo, Descrição: '06-Entregue' }), '');
  assert.equal(new Set(camposDe(def).map((c) => c.rotulo)).size, camposDe(def).length);
});

test('Expedições: the finished loads add up to what each order item and fase delivered; the open load is "Em carga" in the Carteira', () => {
  for (const p of PEDIDOS_EXEMPLO) {
    for (const i of p.itens) {
      const carregado = (fase: number | null) => EXPEDICOES_EXEMPLO.filter((x) => x.status === 'finalizada').flatMap((x) => x.itens)
        .filter((l) => l.pedido === p.numero && l.item === i.item && l.fase === fase).reduce((s, l) => s + l.quantidade, 0);
      if (p.tipo === 'C') continue;
      if (i.fases.length) i.fases.forEach((f, k) => assert.equal(carregado(k), f.entregue, `${p.numero}/${i.item}/${k}`));
      else assert.equal(carregado(null), i.entregue, `${p.numero}/${i.item}`);
    }
  }
  const carteira = carteiraEntregar({});
  assert.equal(carteira.reduce((s, l) => s + Number(l.em_carga), 0), 6);
  assert.equal(carteira.find((l) => l.numero === 1215 && String(l.produto).startsWith('2003'))!.em_carga, 4);
  assert.ok(carteiraParaCarga().every((l) => l.pendente >= 0));
});

test('Consulta de Expedições: opens on Aberto; finished, transporter, order status, product, plate and document filters', () => {
  assert.deepEqual(filtrarExpedicoes(FILTRO_EXPEDICOES).map((x) => x.numero), [106]);
  const todas = { ...FILTRO_EXPEDICOES, status: '' };
  assert.deepEqual(filtrarExpedicoes({ ...todas, status: 'finalizada' }).map((x) => x.numero), [105, 104, 103, 102, 101]);
  assert.deepEqual(filtrarExpedicoes({ ...todas, statusPedido: '5' }).map((x) => x.numero), [102, 101]);
  assert.deepEqual(filtrarExpedicoes({ ...todas, produto: 'laje' }).map((x) => x.numero), [106, 105, 104]);
  assert.deepEqual(filtrarExpedicoes({ ...todas, identificacao: 'def-2g' }).map((x) => x.numero), [105, 103]);
  assert.deepEqual(filtrarExpedicoes({ ...todas, documento: '4525' }).map((x) => x.numero), [102, 101]);
  assert.deepEqual(filtrarExpedicoes({ ...todas, periodo: 'saida', de: '2026-11-26', ate: '2026-11-30' }).map((x) => x.numero), [105]);
  const t = totaisDaExpedicao(EXPEDICOES_EXEMPLO.find((x) => x.numero === 106)!);
  assert.deepEqual([t.quantidade, t.peso, t.pedidos], [6, 4 * 3300 + 2 * 1350, [1215, 1226]]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, expedicao: '106' }).map((p) => p.numero), [1226, 1215]);
  assert.deepEqual(filtrarPedidos({ ...FILTRO_PEDIDOS, tipo: '', opcao: '', transportador: '1102' }).map((p) => p.numero), [1226, 1215, 1201]);
});

test('Lançamento de Expedição: the portfolio leaves out what is loaded elsewhere; Gravar checks like the ERP', () => {
  const fora = pendentesParaCarga({ pedido: '1215', cliente: '', obra: '' });
  assert.deepEqual(fora.map((l) => [l.item, l.faseNome, l.pendente]), [[1, 'ESTRUTURA', 6], [2, 'ESTRUTURA', 2], [3, 'ESTRUTURA', 4]]);
  const dentro = pendentesParaCarga({ pedido: '1215', cliente: '', obra: '' }, 106);
  assert.equal(dentro.find((l) => l.item === 3)!.pendente, 8);
  assert.deepEqual(pendentesParaCarga({ pedido: '', cliente: 'residencial', obra: '' }).map((l) => l.pedido), [1222, 1222]);
  const linha = { pedido: 1222, item: 1, fase: 0, quantidade: '2' };
  assert.equal(conferirExpedicao('1', [linha]), '');
  assert.equal(conferirExpedicao('', [linha]), 'Escolha a empresa.');
  assert.equal(conferirExpedicao('1', []), 'A expedição precisa de pelo menos um item.');
  assert.equal(conferirExpedicao('1', [{ ...linha, quantidade: '' }]), 'Preencha Linha 1: quantidade.');
  assert.equal(conferirExpedicao('1', [{ ...linha, quantidade: '3' }]), 'Pedido 1222, item 1: a carga (3) passa do que falta entregar (2).');
  assert.equal(conferirExpedicao('2', [linha]), 'O pedido 1222 é de outra empresa.');
  assert.equal(conferirExpedicao('1', [{ pedido: 1201, item: 1, fase: 0, quantidade: '1' }]), 'Um dos itens não tem saldo a entregar (ou o pedido está cancelado).');
  assert.equal(conferirExpedicao('1', [{ pedido: 1215, item: 3, fase: 1, quantidade: '8' }], 106), '');
  assert.equal(conferirExpedicao('1', [{ pedido: 1215, item: 3, fase: 1, quantidade: '8' }]), 'Pedido 1215, item 3: a carga (8) passa do que falta entregar (4).');
  assert.equal(conferirChegada('2026-11-26', '2026-11-25'), 'A data de chegada não pode ser antes da saída.');
  assert.equal(conferirChegada('2026-11-26', '2026-11-27'), '');
  const rel = relatorioExpedicoes({ de: '2026-11-01', ate: '2026-11-30' });
  assert.deepEqual(rel.map((l) => [l.numero, l.pedidos, l.quantidade]), [[103, '1215', 10], [104, '1215', 6], [105, '1215', 6]]);
  assert.equal(rel[1].peso_kg, 6 * 3300);
  assert.ok(relatorioComercial('expedicoes'));
});

test('Notas de saída: 4525 bills order 1201 at its value; numbers follow the series; the consulta lists the emitted notes', () => {
  const n = notaSaida(4525)!;
  const calc = calcularNota(n);
  assert.ok(typeof calc !== 'string');
  if (typeof calc === 'string') return;
  assert.equal(calc.totais.total, valorPedido(PEDIDOS_EXEMPLO.find((p) => p.numero === 1201)!));
  assert.equal(calc.itens[0].cfop, '5101');
  assert.equal(calc.totais.icms, 0, 'the sample companies have no UF in the register, so no ICMS table row');
  assert.equal(n.pags.reduce((s, p) => s + Number(p.valor.replace(',', '.')), 0), calc.totais.total);
  assert.equal(proximoNumeroNota('1', '1'), 4527);
  assert.deepEqual(TODAS_NOTAS.slice(0, 3).map((x) => x.numero), [4526, 4525, 4524]);
  for (const x of NOTAS_SAIDA) assert.equal(conferirNota(x, x.numero), '', String(x.numero));
  assert.equal(new Set(TODAS_NOTAS.map((x) => x.numero)).size, TODAS_NOTAS.length);
});

test('Emissão de Nota Fiscal: Gravar checks like the ERP; the order load brings what is left to bill', () => {
  const base: FormNota = { cab: { ...notaSaida(4526)!.cab }, itens: [...notaSaida(4526)!.itens], pags: [] };
  assert.equal(conferirNota(base), '');
  assert.equal(conferirNota({ ...base, itens: [] }), 'Inclua pelo menos um produto (aba Produtos).');
  assert.equal(conferirNota({ ...base, cab: { ...base.cab, cliente: '' } }), 'Escolha o cliente.');
  assert.equal(conferirNota({ ...base, cab: { ...base.cab, horaSaida: '25:00' } }), 'Hora Saída: use HH:MM.');
  assert.equal(conferirNota({ ...base, cab: { ...base.cab, natureza: '1' } }), 'Escolha uma natureza de operação de saída.');
  assert.equal(conferirNota({ ...base, itens: [{ ...base.itens[0], desconto: '5000' }] }), 'Item 1: desconto maior que o valor do item.');
  assert.equal(conferirNota({ ...base, cab: { ...base.cab, descontoPct: '120' } }), 'Desconto (%): no máximo 100.');
  assert.equal(conferirNota({ ...base, pags: [{ forma: 'dinheiro', banco: '', vencimento: '2026-11-28', valor: '958,5' }] }),
    'Forma de pagamento 1: escolha o Banco/Caixa onde entra o dinheiro (baixa à vista).');
  assert.equal(conferirNota({ ...base, pags: [{ forma: 'boleto', banco: '2', vencimento: '2026-12-28', valor: '900' }] }), 'As formas de pagamento somam 900,00, mas a nota é de 958,50.');
  assert.equal(conferirNota({ ...base, cab: { ...base.cab, plano: '' }, pags: [{ forma: 'boleto', banco: '2', vencimento: '2026-12-28', valor: '958,5' }] }),
    'Escolha o Plano de Contas (aba Nota) para os títulos a receber.');
  assert.equal(itensDoPedido('1201'), 'O pedido 1201 não tem saldo a faturar.');
  assert.equal(itensDoPedido('1219'), 'O pedido 1219 está cancelado.');
  const r = itensDoPedido('1215');
  assert.ok(typeof r !== 'string');
  if (typeof r !== 'string') assert.deepEqual(r.itens.map((i) => [i.pedidoItem, i.quantidade]), [[1, '12'], [2, '6'], [3, '20']]);
  const comPedido: FormNota = { cab: { ...base.cab, pedido: '1201' }, itens: [{ ...notaSaida(4525)!.itens[0] }], pags: [] };
  assert.equal(conferirNota(comPedido), 'Item 1 (PILAR 30X30 - 6M): a quantidade passa o saldo a faturar do pedido (0).');
  assert.equal(conferirNota(comPedido, 4525), '');
});

test('Controle de Entregas, Notas em Trânsito and Relação de Canhotos follow the orders, loads and confirmations', () => {
  const nao = controleEntregas(FILTRO_ENTREGAS);
  assert.deepEqual(nao.map((l) => l.numero), [4526, 4524, 4523]);
  const sim = controleEntregas({ ...FILTRO_ENTREGAS, tipo: 'entregues' });
  assert.ok(sim.some((l) => l.numero === 4525 && !l.entrega && l.entregueDoc), 'billed order fully delivered');
  assert.equal(sim.find((l) => l.numero === 4511)!.entrega!.recebedor, 'Engenheiro da obra');
  assert.deepEqual(controleEntregas({ ...FILTRO_ENTREGAS, documento: 'pedido' }).map((l) => [l.numero, l.saldo]), [[1226, 2], [1222, 6], [1215, 16]]);
  assert.deepEqual(controleEntregas({ ...FILTRO_ENTREGAS, documento: 'pedido', tipo: 'entregues' }).map((l) => [l.numero, l.notas]), [[1201, '4525']]);
  assert.deepEqual(controleEntregas({ ...FILTRO_ENTREGAS, tipo: 'entregues', transportador: '1102' }).map((l) => l.numero), [4525]);
  assert.equal(conferirConfirmacao(4511, '', '2026-12-02T10:00'), 'A entrega desta nota já foi confirmada.');
  assert.equal(conferirConfirmacao(4526, '2026-12-03T10:00', '2026-12-02T10:00'), 'A data da entrega não pode ser no futuro.');
  assert.equal(conferirConfirmacao(4526, '2026-12-01T10:00', '2026-12-02T10:00'), '');
  assert.deepEqual(notasEmTransito('', '2026-12-02').map((l) => [l.expedicao, l.nota, l.pedidos, l.dias]), [[105, null, '1215', 6]]);
  const canhotos = relacaoCanhotos({ agrupar: 'true', vendas: 'true', tipo_impressao: 'canhotos' });
  assert.deepEqual(canhotos.map((l) => [l.numero, l.grupo_transportador]), [[4525, 'Transportes Demonstração Ltda'], [4526, '(sem transportador)']]);
  assert.equal(relacaoCanhotos({ numero: '4501, 4525' }).length, 2);
});

test('Tabelas de Preços: the product price tables are registered; Percentual only has a minimum; Gravar checks like the ERP', () => {
  const def = cadastroSimples('tabelas-preco')!;
  assert.deepEqual(def.registros.map((r) => [r.id, r.valores.Descrição, r.valores.Percentual]), TABELAS_PRECO.map((t) => [t.codigo, t.descricao, String(t.percentual)]));
  assert.equal(filtrarCadastro(def, { ...filtroInicial(def), texto: 'balcao' }).length, 1);
  assert.equal(conferirCadastro(def, { Descrição: 'TABELA REVENDA', Percentual: '-120' }), 'Percentual: no mínimo -100.');
  assert.equal(conferirCadastro(def, { Descrição: 'TABELA REVENDA', Percentual: '500' }), '');
  assert.equal(conferirCadastro(def, { Descrição: 'TABELA REVENDA', 'Desconto Máximo (%)': '120' }), 'Desconto Máximo (%): um número de 0 a 100.');
  assert.equal(conferirCadastro(def, { Descrição: '' }), 'Informe Descrição.');
});

test('Relatório de Comissões: pending = open order títulos by due date at the seller percentage; released = received (none yet)', () => {
  const base = { tipo: 'pendente', analise: 'analitica', agrupamento: 'vendedor', de: '2026-12-01', ate: '2027-01-31' };
  const pend = relatorioComissoes(base);
  assert.deepEqual(pend.map((l) => [l.titulo, l.vendedor, l.recebido, l.percentual, l.comissao]), [['NF 4525/1', 'Ana Exemplo', 21667.5, 2.5, 541.69], ['NF 4525/2', 'Ana Exemplo', 21667.5, 2.5, 541.69]]);
  assert.equal(relatorioComissoes({ ...base, ate: '2026-12-31' }).length, 1);
  assert.deepEqual(relatorioComissoes({ ...base, analise: 'sintetica' }).map((l) => [l.vendedor_nome, l.recebido, l.comissao]), [['Ana Exemplo', 43335, 1083.38]]);
  assert.equal(relatorioComissoes({ ...base, vendedor: 'Carlos Modelo' }).length, 0);
  assert.equal(relatorioComissoes({ ...base, documento: 'NF 4526' }).length, 0, 'the avulsa note has no order');
  assert.equal(relatorioComissoes({ ...base, tipo: 'liberada' }).length, 0);
  assert.ok(relatorioComercial('comissoes'));
});

test('Gerencial: the DRE adds the same cash base as the Orçado × Realizado; Análise splits receitas and despesas; types and centre filter', () => {
  const f = { de: '2026-01-01', ate: '2026-12-31', agrupamento: 'mes', regime: 'caixa' };
  const base = realizado(f.de, f.ate, '', 'caixa');
  const linhas = dre(f);
  assert.equal(Math.round(linhas.reduce((s, l) => s + Number(l.total), 0) * 100) / 100, Math.round(base.filter((l) => !l.conta.marcas.includes('Não Listar no Relatório Analise Despesas/Receitas')).reduce((s, l) => s + l.v, 0) * 100) / 100);
  for (const l of linhas) {
    const meses = Array.from({ length: 12 }, (_, i) => Number(l[`m${i + 1}`] ?? 0)).reduce((s, v) => s + v, 0);
    assert.equal(Math.round(meses * 100) / 100, l.total, String(l.conta));
  }
  assert.ok(linhas.every((l) => !String(l.conta).startsWith('1.3')), 'advances stay out (Não listar na Análise)');
  assert.deepEqual([rotulosDre(f).m1, rotulosDre(f).m12, rotulosDre({ ...f, de: '2026-11-01' }).m3, rotulosDre(f).a1], ['Jan/26', 'Dez/26', 'Jan/27', '2026']);
  const grupos = [...new Set(linhas.map((l) => l.grupo))];
  assert.deepEqual(grupos, [...grupos].sort((a, b) => Number(String(a).split('.')[0]) - Number(String(b).split('.')[0])));
  const todas = Object.fromEntries(CAIXAS_TIPO.map(([k]) => [k, 'true']));
  const an = analiseDespesasReceitas({ ...f, analise: 'realizado', tipo_conta: 'ambas', ...todas });
  assert.equal(Math.round(an.reduce((s, l) => s + Number(l.resultado), 0) * 100) / 100, Math.round(linhas.reduce((s, l) => s + Number(l.total), 0) * 100) / 100);
  assert.ok(an.every((l, i) => i === 0 || Number(an[i - 1].despesas ?? -1) >= Number(l.despesas ?? -1)));
  assert.equal(Math.round(an.reduce((s, l) => s + Number(l.participacao ?? 0), 0)), 100);
  assert.ok(analiseDespesasReceitas({ ...f, analise: 'realizado', tipo_conta: 'despesas', ...todas }).every((l) => !l.receitas));
  const so = analiseDespesasReceitas({ ...f, analise: 'realizado', tipo_conta: 'ambas', ...todas, td_receita: '' });
  assert.ok(!so.some((l) => String(l.item).startsWith('1.1')));
  const proj = analiseDespesasReceitas({ ...f, analise: 'projetado', tipo_conta: 'ambas', tipo_analise: 'sintetica', ...todas });
  assert.ok(proj.length > 0 && proj.every((l) => /^\d+\. /.test(String(l.item))));
});

test('Painel Gerencial: bank balance, overdue, next 7 days, the last 6 months and the operation numbers come from the samples', () => {
  const p = painelGerencial('', '2026-12-02');
  assert.equal(p.financeiro.meses.length, 6);
  assert.deepEqual(p.financeiro.meses.map((m) => m.mes), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.equal(p.financeiro.resultadoMes, Math.round((p.financeiro.meses[5].recebido - p.financeiro.meses[5].pago) * 100) / 100);
  assert.ok(p.financeiro.saldoBancos > 0);
  assert.equal(p.comercial.expedicoesAbertas, 1);
  assert.equal(p.comercial.pedidosAbertos, 3);
  const vendas = PEDIDOS_EXEMPLO.filter((x) => x.tipo === 'V' && x.situacao === 'normal').flatMap((x) => x.itens);
  const aEntregar = vendas.reduce((s, i) => s + ((i.quantidade - i.entregue) * (i.quantidade * i.valorUnitario - i.desconto)) / i.quantidade, 0);
  assert.equal(p.comercial.carteira, Math.round(aEntregar * 100) / 100);
  const artebase = painelGerencial('2', '2026-12-02');
  assert.equal(artebase.comercial.pedidosAbertos, 0);
  assert.ok(artebase.financeiro.saldoBancos < p.financeiro.saldoBancos);
});

test('Produção: open OPs add up to each part\'s "Em Produção"; finished OPs cover what the orders delivered; components follow the formula', () => {
  for (const p of PRODUTOS_PEDIDOS.filter((x) => x.emProducao !== undefined)) assert.equal(emProducao(p.codigo), p.emProducao, p.descricao);
  for (const ped of PEDIDOS_EXEMPLO.filter((x) => x.tipo === 'V' && x.situacao === 'normal')) {
    for (const i of ped.itens) {
      const concluido = OPS_EXEMPLO.filter((o) => o.situacao === 'normal' && !aberta(o)).flatMap((o) => o.pedidos)
        .filter((x) => x.pedido === ped.numero && x.item === i.item).reduce((s, x) => s + x.quantidade, 0);
      assert.ok(concluido + 1e-9 >= i.entregue, `${ped.numero}/${i.item}: delivered ${i.entregue} but produced ${concluido}`);
    }
  }
  const op515 = OPS_EXEMPLO.find((o) => o.numero === 515)!;
  assert.deepEqual(op515.componentes.map((c) => [c.produto, c.previsto]), [[1001, 2280], [1002, 2.7], [1003, 3.9], [1010, 360]]);
  assert.ok(OPS_EXEMPLO.filter((o) => o.estoqueAtualizado).every((o) => o.fechamento));
  assert.equal(STATUS_INICIAL.descricao, 'Programada');
});

test('Consulta and Painel de Produções; Gravar checks like the ERP', () => {
  assert.deepEqual(filtrarProducoes(FILTRO_PRODUCOES).map((o) => o.numero), [519, 518, 516, 515, 513, 512, 511, 510, 502, 501]);
  assert.deepEqual(filtrarProducoes({ ...FILTRO_PRODUCOES, situacao: 'cancelada' }).map((o) => o.numero), [514]);
  assert.deepEqual(filtrarProducoes({ ...FILTRO_PRODUCOES, pedido: '1215', status: '3' }).map((o) => o.numero), [513, 512, 511, 510]);
  assert.deepEqual(filtrarProducoes({ ...FILTRO_PRODUCOES, periodo: 'previsao', de: '2026-12-01', ate: '2026-12-31' }).map((o) => o.numero), [518, 516, 515]);
  const painel = painelProducoes('', '2026-12-02');
  assert.deepEqual(painel.colunas.map((c) => [c.status.descricao, c.ops, c.quantidade]), [['Programada', 2, 6], ['Em Produção', 2, 12]]);
  assert.equal(painel.cartoes.find((c) => c.op.numero === 519)!.cliente, '');
  const ok = { empresa: '1', produto: '2001', quantidade: '2', componentes: [{ quantidade: '760' }], gradeVelha: false };
  assert.equal(conferirOp(ok), '');
  assert.equal(conferirOp({ ...ok, produto: '' }), 'Escolha o produto a produzir.');
  assert.equal(conferirOp({ ...ok, quantidade: '' }), 'Preencha Quantidade.');
  assert.equal(conferirOp({ ...ok, componentes: [{ quantidade: '-1' }] }), 'Componente 1: quantidade: no mínimo 0.');
  assert.ok(conferirOp({ ...ok, gradeVelha: true }).startsWith('Produto, formulação'));
  const gerencial = painelGerencial('', '2026-12-02');
  assert.deepEqual([gerencial.producao.abertas, gerencial.producao.atrasadas, gerencial.producao.finalizadasMes], [4, 1, 0]);
});

test('Relatórios da Produção: OPs by period, synthetic and component summary; formula costs; consumption previsto × real', () => {
  const nov = relatorioProducoes({ de: '2026-11-01', ate: '2026-11-30', periodo: 'fechamento', situacao: 'normal', analise: 'analitica' });
  assert.deepEqual(nov.map((l) => l.numero), [510, 511, 512, 513]);
  const sint = relatorioProducoes({ situacao: 'normal', analise: 'sintetica', periodo: 'abertura' });
  assert.equal(sint.reduce((s, l) => s + Number(l.ops), 0), 10);
  const resumo = relatorioProducoes({ situacao: 'normal', resumo_componentes: 'true', periodo: 'abertura' });
  assert.ok(resumo.some((l) => String(l.produto).startsWith('1012')));
  const pc = produtosComponentes({ empresa: '1', tipo_custo: 'atual', produto: '2001' });
  assert.deepEqual(pc.map((l) => [l.componente, l.custo]), [['1001 - CIMENTO CP V ARI', 323], ['1002 - AREIA MÉDIA LAVADA', 54], ['1003 - BRITA 1', 91], ['1010 - AÇO CA-50 10MM', 474]]);
  const consumo = consumoPrevistoReal({ de: '2026-09-01', ate: '2026-11-30' });
  const cimento = consumo.find((l) => String(l.componente).startsWith('1001'))!;
  assert.ok(Number(cimento.real) > Number(cimento.previsto));
  assert.equal(consumoPrevistoReal({ de: '2026-12-01', ate: '2026-12-31' }).length, 0);
});

test('Lançamentos do Orçamento: one line per sample budget entry, newest year first; Gravar checks year, month and value like the ERP', () => {
  const def = cadastroSimples('orcamento')!;
  const lista = filtrarCadastro(def, filtroInicial(def));
  const total = lista.reduce((s, r) => s + Number(r.valores['Valor orçado']), 0);
  assert.equal(lista.length, ORCAMENTO_EXEMPLO.length);
  assert.equal(Math.round(total * 100), Math.round(ORCAMENTO_EXEMPLO.reduce((t, l) => t + l.valor, 0) * 100));
  assert.ok(lista.every((r) => r.valores['Plano de contas']));
  assert.equal(filtrarCadastro(def, { ...filtroInicial(def), texto: '2025' }).length, 0);
  assert.equal(conferirCadastro(def, { Ano: '2026', Mês: '13', 'Plano de contas': 'X', 'Valor orçado': '10' }), 'Mês: um número de 1 a 12.');
  assert.equal(conferirCadastro(def, { Ano: '2026', Mês: '1', 'Plano de contas': 'X', 'Valor orçado': '-1' }), 'Valor orçado: no mínimo 0.');
  assert.equal(conferirCadastro(def, { Ano: '2026', Mês: '1', 'Plano de contas': '' , 'Valor orçado': '1' }), 'Informe Plano de contas.');
});

test('Configurações: the highest level among the profiles of a user wins, admins can do everything, sample data is consistent', () => {
  const ids = new Set<string>(RECURSOS.map((r) => r.id));
  assert.ok(PERFIS_EXEMPLO.every((p) => Object.keys(p.permissoes).every((r) => ids.has(r))));
  assert.ok(USUARIOS_EXEMPLO.every((u) => u.perfis.every((id) => PERFIS_EXEMPLO.some((p) => p.id === id))));
  const rita = USUARIOS_EXEMPLO.find((u) => u.nome === 'Rita Modelo')!; // Diretoria (ver) + Financeiro
  assert.deepEqual(permissaoDoUsuario(rita, 'financeiro.titulos'), { nivel: 'excluir', de: ['Financeiro'] });
  assert.deepEqual(permissaoDoUsuario(rita, 'comercial.pedidos'), { nivel: 'ver', de: ['Diretoria'] });
  assert.deepEqual(permissaoDoUsuario(rita, 'financeiro.relatorios'), { nivel: 'ver', de: ['Financeiro', 'Diretoria'] });
  assert.deepEqual(permissaoDoUsuario(rita, 'config.historico'), { nivel: '', de: [] });
  assert.equal(permissaoDoUsuario({ admin: true, perfis: [] }, 'config.historico').nivel, 'excluir');
  assert.equal(usuariosAtivosDoPerfil(1), 2); // Fernanda e Rita (Tiago está inativo)
});

test('Auditoria: filters like the ERP route (user, system, action, text, object and period), newest first', () => {
  const todos = filtrarAuditoria(FILTRO_AUDITORIA);
  assert.equal(todos.length, AUDITORIA_EXEMPLO.length);
  assert.equal(todos[0].id, Math.max(...AUDITORIA_EXEMPLO.map((h) => h.id)));
  assert.deepEqual(filtrarAuditoria({ ...FILTRO_AUDITORIA, usuario: 'sistema' }).map((h) => h.tabela), ['estoque_saldo']);
  assert.deepEqual(filtrarAuditoria({ ...FILTRO_AUDITORIA, acao: 'sistema' }).map((h) => h.tabela), ['estoque_saldo']);
  assert.equal(filtrarAuditoria({ ...FILTRO_AUDITORIA, acao: 'acesso' }).length, 0);
  assert.equal(filtrarAuditoria({ ...FILTRO_AUDITORIA, acao: 'exclusao' }).length, 1);
  assert.deepEqual(filtrarAuditoria({ ...FILTRO_AUDITORIA, texto: '1226' }).map((h) => h.id), [14, 4, 3]);
  assert.deepEqual(filtrarAuditoria({ ...FILTRO_AUDITORIA, texto: 'Liberado' }).map((h) => h.id), [14]);
  assert.deepEqual(filtrarAuditoria({ ...FILTRO_AUDITORIA, tabela: 'usuario', usuario: '1' }).map((h) => h.id), [12, 5]);
  assert.deepEqual(filtrarAuditoria({ ...FILTRO_AUDITORIA, de: '2026-12-01', ate: '2026-12-01' }).map((h) => h.id), [14, 13, 12]);
});

test('Fichas novas: Projeções (consulta própria, Gerar Títulos só na pendente) e as regras da conciliação, com a conferência do ERP', () => {
  const prj = cadastroSimples('projecoes')!;
  assert.equal(prj.consulta, '/erp/financeiro/projecoes');
  assert.equal(prj.registros.length, PROJECOES_FICHA.length);
  const efetivada = prj.registros.find((r) => PROJECOES_FICHA.find((x) => x.id === r.id)!.efetivada)!;
  const pendente = prj.registros.find((r) => !PROJECOES_FICHA.find((x) => x.id === r.id)!.efetivada)!;
  assert.equal(prj.acoes![0].esconder!(efetivada), true);
  assert.equal(prj.acoes![0].esconder!(pendente), false);
  const ok = { Tipo: 'Pagar', Empresa: 'X', Período: '2026-12-10', Valor: '10', Histórico: 'Folha' };
  assert.equal(conferirCadastro(prj, ok), '');
  assert.equal(conferirCadastro(prj, { ...ok, Valor: '0' }), 'Valor: no mínimo 0,01.');
  assert.equal(conferirCadastro(prj, { ...ok, 'Seq.': '1000' }), 'Seq.: um número de 1 a 999.');
  assert.equal(conferirCadastro(prj, { ...ok, Histórico: '' }), 'Informe Histórico.');
  const regras = cadastroSimples('regras-conciliacao')!;
  assert.equal(filtrarCadastro(regras, filtroInicial(regras)).length, REGRAS_FICHA.length);
  assert.equal(conferirCadastro(regras, { 'Texto do histórico (contém)': 'IOF', 'Vale para': 'Só saídas', 'Plano de contas': '' }), 'Informe Plano de contas.');
  const ignorar = cadastroSimples('regras-conciliacao-ignorar')!;
  assert.equal(filtrarCadastro(ignorar, filtroInicial(ignorar)).length, IGNORAR_FICHA.length);
  assert.equal(conferirCadastro(ignorar, { 'Histórico (contém)': '' }), 'Informe Histórico (contém).');
});

test('Relatório de Kardex: o saldo depois do último movimento de cada produto é o saldo do estoque; entradas e saídas positivas', () => {
  const def = relatorioEstoque('kardex')!;
  const linhas = def.gerar({ empresa: '1', tipoEstoque: '1', tipo: 'todas', de: '', ate: '' });
  assert.ok(linhas.length > 0);
  assert.ok(linhas.every((l) => (l.entrada === null) !== (l.saida === null) && Number(l.entrada ?? l.saida) >= 0));
  for (const s of SALDOS_ESTOQUE.filter((x) => x.empresa === 1 && x.tipoEstoque === 1)) {
    const doProduto = linhas.filter((l) => String(l.produto).startsWith(`${s.produto.codigo} - `));
    assert.equal(doProduto[doProduto.length - 1].saldo_apos, s.saldo, s.produto.descricao);
  }
  const acertos = def.gerar({ empresa: '', tipoEstoque: '1', tipo: 'acerto', de: '', ate: '' });
  assert.ok(acertos.length > 0 && acertos.every((l) => l.origem === 'Acerto' || String(l.origem).startsWith('Contagem')));
});

test('Saldos de Bancos/Caixa e Pendências de Conciliação batem com o banco e o extrato de exemplo', () => {
  const dia = '2026-12-31';
  const saldos = saldosBancarios({ data: dia, empresa: '' });
  assert.equal(saldos.length, CONTAS_SALDO.length);
  for (const s of saldos) assert.equal(s.saldo, saldoContaBanco(String(s.conta), '2027-01-01'));
  const pend = pendenciasConciliacao({ conta: '', de: '2000-01-01', ate: dia });
  assert.equal(pend.filter((l) => l.lado === 'Só no extrato').length, saldos.reduce((n, s) => n + Number(s.extrato_pendente), 0));
  assert.ok(pend.some((l) => l.historico === 'TAR PIX ENVIADO' && l.lado === 'Só no extrato'));
  assert.ok(pend.every((l) => EXTRATO_PEND.some((x) => x.conta === l.conta) || l.lado === 'Só no ERP'));
});

test('Adiantamentos em relatório: Abertos = com saldo e não cancelados, por cliente/fornecedor; Cancelados à parte', () => {
  const f = { empresa: '', de: '', ate: '', tipo: 'A', situacao: 'abertos' };
  assert.deepEqual(adiantamentosRelatorio(f).map((l) => l.id), [18, 31, 1]);
  assert.deepEqual(adiantamentosRelatorio({ ...f, situacao: 'cancelados' }).map((l) => l.id), [34]);
  assert.deepEqual(adiantamentosRelatorio({ ...f, tipo: 'P' }).map((l) => l.id), [18]);
});

test('Catálogo real de Grupos: the tree path, parent and family options from the codes; Gravar sends only the codes', () => {
  const def = defDoCatalogo(cadastroSimples('grupos-produtos')!, [
    { codigo: '16', descricao: 'VEÍCULOS', pai: '', familia: '07' }, { codigo: '18', descricao: 'FILTROS', pai: '16', familia: '07' },
    { codigo: '24', descricao: 'AR CABINE', pai: '18', familia: '07' }, { codigo: '6', descricao: 'PRÉ-FABRICADOS', pai: '', familia: '04' },
    { codigo: '11', descricao: 'VIGAS', pai: '6', familia: '00' }, null, { descricao: 'SEM CÓDIGO' },
  ]);
  assert.deepEqual(camposDe(def).find((c) => c.rotulo === 'Grupo Pai')!.opcoes,
    ['6 - PRÉ-FABRICADOS', '11 - PRÉ-FABRICADOS › VIGAS', '16 - VEÍCULOS', '18 - VEÍCULOS › FILTROS', '24 - VEÍCULOS › FILTROS › AR CABINE']);
  const ar = def.registros.find((r) => r.id === '24')!;
  assert.deepEqual(ar.valores, { Código: '24', Descrição: 'AR CABINE', 'Grupo Pai': '18 - VEÍCULOS › FILTROS', Família: '07 - Material de Uso e Consumo' });
  assert.deepEqual(filtrarCadastro(def, filtroInicial(def)).map((r) => def.colunas[1].valor(r)),
    ['PRÉ-FABRICADOS', 'PRÉ-FABRICADOS › VIGAS', 'VEÍCULOS', 'VEÍCULOS › FILTROS', 'VEÍCULOS › FILTROS › AR CABINE']);
  assert.deepEqual(filtrarCadastro(def, { ...filtroInicial(def), texto: 'filtros' }).map((r) => r.id), ['18', '24'], 'search by name or parent');
  assert.deepEqual(itemDaFicha(def.real!, ar.valores), { codigo: '24', descricao: 'AR CABINE', pai: '18', familia: '07' });
  assert.deepEqual(itemDaFicha(def.real!, { Código: '', Descrição: 'NOVO', 'Grupo Pai': '', Família: '04 - Produto Acabado' }), { codigo: '', descricao: 'NOVO', pai: '', familia: '04' });
  assert.equal(conferirCadastro(def, { Descrição: 'NOVO' }), 'Informe Família.');
  const un = defDoCatalogo(cadastroSimples('unidades')!, [{ sigla: 'UN', descricao: 'UNIDADE' }]);
  assert.deepEqual(un.registros, [{ id: 'UN', valores: { Sigla: 'UN', Descrição: 'UNIDADE' } }]);
});
