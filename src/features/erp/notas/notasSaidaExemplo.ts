import { cadastroSimples } from '../cadastros/definicoesCadastros';
import { EMPRESAS, precoNaTabela, produtoExemplo } from '../estoques/estoquesExemplo';
import { PLANO_CONTAS_EXEMPLO } from '../financeiro/planoContasExemplo';
import { EXPEDICOES_EXEMPLO, expedicoesDoPedido } from '../pedidos/expedicoesDados';
import { lerValor, pedidoExemplo, PEDIDOS_EXEMPLO, totalItem, valorPedido, type PedidoExemplo } from '../pedidos/pedidosExemplo';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';
import { chaveNfe, naturezaExemplo, NATUREZAS, NOTAS_EXEMPLO, type NotaExemplo } from './notasExemplo';

// Notas de saída do ERP em demonstração (2026-12-02): Emissão de Nota Fiscal (CD_Notas), Controle de Entregas (CL_NotasEntregas), Notas
// em Trânsito (CL_NotasEmTransito) e Relação de Canhotos (RL_RelacaoCanhotos), como o ERP do Samuel (web/src/erp/fiscal/EmissaoNota.tsx e
// Entregas.tsx, server/src/erp/rotas_notas_saida.ts, rotas_notas_entregas.ts e nfe.ts, relatorios/comercial.ts). Decisão do Samuel: o ERP só
// lança e grava a nota de saída; a transmissão à SEFAZ fica com o emissor de notas. As notas emitidas de exemplo são a 4525 (faturamento
// do pedido 1201, depois das cargas 101 e 102) e a 4526 (venda avulsa, sem pedido); as notas de saída da Consulta de Notas (remessas para
// obra, do Kardex) também entram nas entregas e nos canhotos. Nada é gravado. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_NOTAS_SAIDA = 'Demonstração: as notas são exemplos ligados aos pedidos e às expedições de exemplo, e nada é gravado. A transmissão à SEFAZ fica com o emissor de notas.';
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const n0 = (s: string | undefined) => { if (!s || !s.trim()) return 0; const v = lerValor(s); return Number.isFinite(v) ? v : 0; };
const mil = (v: number) => v.toLocaleString('pt-BR');
const dinheiro = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
const maisDias = (dia: string, dias: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

export const PRESENCA: Array<[string, string]> = [
  ['0', '0 - Não se aplica'], ['1', '1 - Operação presencial'], ['2', '2 - Operação não presencial, pela Internet'],
  ['3', '3 - Operação não presencial, Teleatendimento'], ['4', '4 - NFC-e em operação com entrega em domicílio'],
  ['5', '5 - Operação presencial, fora do estabelecimento'], ['9', '9 - Operação não presencial, outros'],
];
export const FORMAS_NOTA: Array<[string, string]> = [['dinheiro', 'Dinheiro'], ['cheque', 'Cheque'], ['cartao', 'Cartão'], ['boleto', 'Boleto'], ['a_prazo', 'A Prazo']];
const PERMITE: Record<string, string> = { dinheiro: 'Permite Dinheiro', cheque: 'Permite Cheques', cartao: 'Permite Cartão', boleto: 'Permite Boleto', a_prazo: 'Permite a Prazo' };
const A_VISTA = ['dinheiro', 'cheque'];
/** Plano de contas dos títulos a receber: as contas analíticas. */
export const PLANOS_NOTA = PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`);

/**
 * Os valores da natureza de exemplo, pelos rótulos da ficha de Naturezas de Operação (Tipo, CFOP, Próprio, Permite...). O cadastro de
 * Naturezas tem dados reais desde 2026-12-08; a emissão de demonstração continua nas naturezas de exemplo das notas (notasExemplo.ts).
 */
export function valoresNatureza(codigo: string | number): Record<string, string> {
  const n = NATUREZAS.find((x) => String(x.codigo) === String(codigo));
  if (!n) return {};
  return {
    Tipo: n.tipo === 'E' ? 'Entrada' : 'Saída', Descrição: n.descricao, CFOP: n.cfop, 'CFOP fora do estado': ({ 1: '2', 5: '6' } as Record<string, string>)[n.cfop[0]] + n.cfop.slice(1),
    Próprio: n.compra ? 'Soma' : n.tipo === 'S' ? 'Diminui' : '',
    ...(n.tipo === 'S' ? { 'Emite Nota Fiscal': 'Sim' } : {}), ...(n.venda ? { 'Venda de Mercadorias': 'Sim', 'Permite Boleto': 'Sim', 'Permite a Prazo': 'Sim' } : {}),
  };
}
/** Formas de pagamento que a natureza permite (como o ERP: se nenhuma está marcada, todas). */
export function formasPermitidas(natureza: string) {
  const v = valoresNatureza(natureza);
  const marcadas = FORMAS_NOTA.filter(([f]) => v[PERMITE[f]] === 'Sim').map(([f]) => f);
  return marcadas.length ? marcadas : FORMAS_NOTA.map(([f]) => f);
}

// ---------------- a nota (o formulário da Emissão) ----------------

export type ItemNotaForm = { produto: number; quantidade: string; valorUnitario: string; desconto: string; tipoEstoque: string; pedidoItem: number | null };
export type PagNotaForm = { forma: string; banco: string; vencimento: string; valor: string };
export type FormNota = { cab: Record<string, string>; itens: ItemNotaForm[]; pags: PagNotaForm[] };
export type NotaSaida = FormNota & { numero: number; entrega?: { em: string; recebedor: string } };

export const CAB_NOTA = (dia: string): Record<string, string> => ({
  empresa: String(EMPRESAS[0].id), cliente: '', natureza: '', serie: '', especie: 'NF', emissao: dia, presenca: '1', saida: dia, horaSaida: '', plano: '',
  vendedor: '', observacao: '', pedido: '', baixarEstoque: 'true',
  descontoValor: '', descontoPct: '', acrescimoValor: '', acrescimoPct: '', despesas: '', comissaoPct: '', comissaoValor: '', seguro: '',
  pontValor: '', pontPct: '', ii: '', mensagemBoleto: '',
  transportador: '', placa: '', ufPlaca: '', transpCidade: '', transpDescricao: '', transpDocumento: '', frete: '', motorista: '', modalidadeFrete: '1',
  volumesQuantidade: '', volumesEspecie: '', volumesMarca: '', volumesNumeracao: '', previsaoEntrega: '', localEmbarque: '', ufEmbarque: '',
  retCidade: '', retCfop: '', retValorServico: '', retBase: '', retAliquota: '', retIcms: '',
});
const campo = (v: number) => String(v).replace('.', ',');
const VENDAS = '1.1.01 - VENDAS DE PRÉ-FABRICADOS';

function notaDoPedido(numero: number, p: PedidoExemplo, dia: string, vencimentos: string[], extra: Record<string, string> = {}): NotaSaida {
  const valor = valorPedido(p);
  const parte = r2(valor / vencimentos.length);
  return {
    numero,
    cab: { ...CAB_NOTA(dia), cliente: String(p.cliente), natureza: String(p.natureza), plano: VENDAS, vendedor: p.vendedor, pedido: String(p.numero), baixarEstoque: '', ...extra },
    itens: p.itens.map((i) => ({ produto: i.produto, quantidade: campo(i.quantidade), valorUnitario: campo(i.valorUnitario), desconto: i.desconto ? campo(i.desconto) : '', tipoEstoque: '1', pedidoItem: i.item })),
    pags: vencimentos.map((v, k) => ({ forma: 'boleto', banco: '2', vencimento: v, valor: campo(k === vencimentos.length - 1 ? r2(valor - parte * k) : parte) })),
  };
}
const ARAME = 1013;
export const NOTAS_SAIDA: NotaSaida[] = [
  notaDoPedido(4525, pedidoExemplo(1201)!, '2026-11-20', ['2026-12-20', '2027-01-19'], {
    horaSaida: '08:00', observacao: 'Faturamento do pedido 1201 (cargas 101 e 102, entregues em outubro).', transportador: '1102', modalidadeFrete: '0',
  }),
  {
    numero: 4526,
    cab: {
      ...CAB_NOTA('2026-11-28'), cliente: '1021', natureza: '4', plano: VENDAS, vendedor: 'Ana Exemplo', horaSaida: '14:30', modalidadeFrete: '9',
      observacao: 'Venda avulsa: arame para a montagem na obra.',
    },
    itens: [{ produto: ARAME, quantidade: '50', valorUnitario: campo(precoNaTabela(produtoExemplo(ARAME)!, 1)!), desconto: '', tipoEstoque: '1', pedidoItem: null }],
    pags: [{ forma: 'boleto', banco: '2', vencimento: '2026-12-28', valor: campo(r2(50 * precoNaTabela(produtoExemplo(ARAME)!, 1)!)) }],
  },
];
export const notaSaida = (numero: string | number | undefined) => NOTAS_SAIDA.find((n) => String(n.numero) === String(numero)) ?? null;
/** Série da nota: a da tela, a da natureza ou "1" (a empresa de exemplo não tem série no cadastro). */
export const serieDa = (cab: Record<string, string>) => cab.serie || valoresNatureza(cab.natureza).Série || '1';
/** O próximo número da série (o ERP reserva o número ao gravar): o maior das notas de saída da empresa nessa série, mais um. */
export const proximoNumeroNota = (empresa: string, serie: string) => Math.max(0, ...[...NOTAS_EXEMPLO.filter((n) => n.tipo === 'S' && n.empresa === Number(empresa) && n.serie === serie).map((n) => n.numero),
  ...NOTAS_SAIDA.filter((n) => n.cab.empresa === empresa && serieDa(n.cab) === serie).map((n) => n.numero)]) + 1;

// ---------------- cálculo (impostosSaida e ratear do ERP do Samuel) ----------------

/** Rateia um valor da nota entre os itens pelo valor de cada um; a diferença de centavos vai para o último. */
export function ratear(total: number, pesos: number[]): number[] {
  const soma = pesos.reduce((s, p) => s + p, 0);
  if (!total || !soma) return pesos.map(() => 0);
  const partes = pesos.map((p) => r2((total * p) / soma));
  partes[partes.length - 1] = r2(partes[partes.length - 1] + total - partes.reduce((s, p) => s + p, 0));
  return partes;
}

/** Dentro ou fora do estado e a alíquota da tabela de Alíquotas Interestaduais (Origem = UF da empresa). A empresa de exemplo não tem UF. */
function aliquotaDaTabela(ufEmpresa: string, ufCliente: string, pessoaFisica: boolean) {
  const dentro = !ufEmpresa || !ufCliente || ufEmpresa === ufCliente;
  const linha = cadastroSimples('aliquotas-interestaduais')?.registros.find((r) => r.valores['Estado Origem'] === ufEmpresa
    && r.valores['Estado Destino'] === (dentro ? ufEmpresa : ufCliente))?.valores;
  const aliq = !linha ? 0 : dentro ? n0(linha['Aliquota Interna']) : n0(pessoaFisica ? linha['Aliquota Pessoa Física'] : linha['Aliquota Pessoa Jurídica']);
  return { dentro, aliq };
}

export type NotaCalculada = {
  dentro: boolean;
  itens: Array<{ cfop: string; cst: string; bruto: number; desconto: number; aliqIcms: number; icms: number; aliqIpi: number; ipi: number }>;
  totais: { produtos: number; desconto: number; descontoNota: number; outros: number; frete: number; seguro: number; icms: number; ipi: number; ii: number; total: number };
};
/** Itens com impostos e totais, como o montar() do ERP: ICMS pela alíquota da tabela (UF da empresa × UF do cliente); IPI só com empresa
 *  contribuinte; descontos, frete, seguro e outras despesas rateados pelos itens. Erro (desconto ou total) vem como texto. */
export function calcularNota(f: FormNota): NotaCalculada | string {
  const c = f.cab;
  const cliente = PESSOAS_EXEMPLO.find((p) => String(p.codigo) === c.cliente);
  const nat = valoresNatureza(c.natureza);
  const { dentro, aliq } = aliquotaDaTabela('', cliente?.uf ?? '', cliente?.tipo === 'F');
  const brutos = f.itens.map((i) => r2(n0(i.quantidade) * n0(i.valorUnitario)));
  const produtos = r2(brutos.reduce((s, x) => s + x, 0));
  for (const [k, i] of f.itens.entries()) if (n0(i.desconto) > brutos[k]) return `Item ${k + 1}: desconto maior que o valor do item.`;
  const descontoNota = r2(c.descontoValor.trim() ? n0(c.descontoValor) : (produtos * n0(c.descontoPct)) / 100);
  const acrescimo = r2(c.acrescimoValor.trim() ? n0(c.acrescimoValor) : (produtos * n0(c.acrescimoPct)) / 100);
  const outros = r2(acrescimo + n0(c.despesas));
  const descontoItens = r2(f.itens.reduce((s, i) => s + n0(i.desconto), 0));
  if (descontoNota + descontoItens > produtos + 0.001) return 'O desconto é maior que o total dos produtos.';
  const pesos = brutos.map((b, k) => b - n0(f.itens[k].desconto));
  const [rDesc, rFrete, rSeg, rOutros] = [ratear(descontoNota, pesos), ratear(n0(c.frete), pesos), ratear(n0(c.seguro), pesos), ratear(outros, pesos)];
  const cst = (dentro ? nat['CST Dentro do Estado'] : nat['CST Fora do Estado']) ?? '';
  const cfop = (dentro ? nat.CFOP : nat['CFOP fora do estado']) ?? '';
  // IPI: a natureza "Segue Cadastro da Empresa" e a empresa de exemplo não é contribuinte (sem dados fiscais), então 0.
  const aliqIpi = 0;
  const itens = f.itens.map((_, k) => {
    const desconto = r2(n0(f.itens[k].desconto) + rDesc[k]);
    const liquido = brutos[k] - desconto;
    const ipi = r2(((aliqIpi > 0 ? liquido + rFrete[k] + rSeg[k] + rOutros[k] : 0) * aliqIpi) / 100);
    const icms = aliq > 0 ? r2(((liquido + rFrete[k]) * aliq) / 100) : 0;
    return { cfop, cst, bruto: brutos[k], desconto, aliqIcms: aliq, icms, aliqIpi, ipi };
  });
  const soma = (k: 'icms' | 'ipi') => r2(itens.reduce((s, i) => s + i[k], 0));
  const totais = {
    produtos, desconto: r2(descontoItens + descontoNota), descontoNota, outros, frete: n0(c.frete), seguro: n0(c.seguro), icms: soma('icms'), ipi: soma('ipi'), ii: n0(c.ii), total: 0,
  };
  totais.total = r2(produtos - totais.desconto + totais.frete + totais.seguro + outros + totais.ipi + totais.ii);
  if (totais.total < 0) return 'O total da nota ficou negativo.';
  return { dentro, itens, totais };
}

/** Saldo a faturar do item do pedido: a quantidade menos o que outras notas do pedido já faturaram. */
export function saldoAFaturar(pedido: number, item: number, excluirNota?: number) {
  const p = pedidoExemplo(pedido);
  const it = p?.itens.find((i) => i.item === item);
  if (!p || !it) return 0;
  const faturado = NOTAS_SAIDA.filter((n) => n.numero !== excluirNota && n.cab.pedido === String(pedido)).flatMap((n) => n.itens)
    .filter((i) => i.pedidoItem === item).reduce((s, i) => s + n0(i.quantidade), 0);
  return it.quantidade - faturado;
}

/** Conferência do Gravar, na ordem e com as mensagens do ERP do Samuel (lerNota, montar e lancar). */
export function conferirNota(f: FormNota, numero?: number): string {
  const c = f.cab;
  if (!f.itens.length) return 'Inclua pelo menos um produto (aba Produtos).';
  if (c.horaSaida && !/^([01]\d|2[0-3]):[0-5]\d$/.test(c.horaSaida)) return 'Hora Saída: use HH:MM.';
  if (!c.empresa) return 'Escolha a empresa.';
  if (!c.cliente) return 'Escolha o cliente.';
  if (!c.natureza) return 'Escolha a natureza de operação.';
  const numeroOk = (v: string, rotulo: string, o: { min?: number; max?: number; obrigatorio?: true } = {}) => {
    if (!v.trim()) return o.obrigatorio ? `Preencha ${rotulo}.` : '';
    const x = lerValor(v);
    if (!Number.isFinite(x)) return `${rotulo}: número inválido.`;
    if (o.min !== undefined && x < o.min) return `${rotulo}: no mínimo ${mil(o.min)}.`;
    if (o.max !== undefined && x > o.max) return `${rotulo}: no máximo ${mil(o.max)}.`;
    return '';
  };
  for (const [k, i] of f.itens.entries()) {
    const r = `Item ${k + 1}`;
    const e = numeroOk(i.quantidade, `${r}: quantidade`, { min: 0.0001, obrigatorio: true }) || numeroOk(i.valorUnitario, `${r}: valor unitário`, { min: 0 })
      || numeroOk(i.desconto, `${r}: desconto`, { min: 0 });
    if (e) return e;
  }
  for (const [k, r, o] of [
    ['descontoValor', 'Desconto Valor', { min: 0 }], ['descontoPct', 'Desconto (%)', { min: 0, max: 100 }], ['acrescimoValor', 'Acréscimo Valor', { min: 0 }],
    ['acrescimoPct', 'Acréscimo (%)', { min: 0, max: 100 }], ['despesas', 'Despesas Acessórias', { min: 0 }], ['comissaoPct', 'Comissão (%)', { min: 0, max: 100 }],
    ['comissaoValor', 'Comissão ($)', { min: 0 }], ['seguro', 'Seguro ($)', { min: 0 }], ['pontPct', 'Desconto Pontualidade(%)', { min: 0, max: 100 }],
    ['pontValor', 'Desconto Pontualidade($)', { min: 0 }], ['ii', 'Valor II ($)', { min: 0 }], ['frete', 'Valor Frete', { min: 0 }],
    ['volumesQuantidade', 'Quantidade Volumes', { min: 0 }], ['retAliquota', 'Alíquota da Retenção', { min: 0, max: 100 }],
  ] as Array<[string, string, { min?: number; max?: number }]>) {
    const e = numeroOk(c[k] ?? '', r, o);
    if (e) return e;
  }
  for (const [k, p] of f.pags.entries()) {
    const r = `Forma de pagamento ${k + 1}`;
    if (!FORMAS_NOTA.some(([v]) => v === p.forma)) return `${r}: escolha Dinheiro, Cheque, Cartão, Boleto ou A Prazo.`;
    if (A_VISTA.includes(p.forma) && !p.banco) return `${r}: escolha o Banco/Caixa onde entra o ${p.forma === 'cheque' ? 'cheque' : 'dinheiro'} (baixa à vista).`;
    const e = numeroOk(p.valor, `${r}: valor`, { min: 0.01, obrigatorio: true });
    if (e) return e;
  }
  if (valoresNatureza(c.natureza).Tipo === 'Entrada') return 'Escolha uma natureza de operação de saída.';
  const calc = calcularNota(f);
  if (typeof calc === 'string') return calc;
  if (c.pedido) {
    for (const [k, i] of f.itens.entries()) {
      if (i.pedidoItem == null) continue;
      const saldo = saldoAFaturar(Number(c.pedido), i.pedidoItem, numero);
      if (n0(i.quantidade) > saldo + 1e-6) return `Item ${k + 1} (${produtoExemplo(i.produto)?.descricao}): a quantidade passa o saldo a faturar do pedido (${mil(saldo)}).`;
    }
  }
  if (f.pags.length) {
    const soma = r2(f.pags.reduce((s, p) => s + n0(p.valor), 0));
    if (Math.abs(soma - calc.totais.total) > 0.009) return `As formas de pagamento somam ${dinheiro(soma)}, mas a nota é de ${dinheiro(calc.totais.total)}.`;
    if (!c.plano && !valoresNatureza(c.natureza)['Plano de Contas']) return 'Escolha o Plano de Contas (aba Nota) para os títulos a receber.';
  }
  return '';
}

/** O saldo a faturar do pedido vira os itens da nota (como o "Carregar itens do pedido de venda" do ERP). */
export function itensDoPedido(numero: string, excluirNota?: number): { pedido: PedidoExemplo; itens: ItemNotaForm[] } | string {
  const p = /^\d+$/.test(numero.trim()) ? pedidoExemplo(numero.trim()) : null;
  if (!numero.trim()) return 'Informe o número do pedido.';
  if (!p || p.tipo !== 'V') return 'Pedido de venda não encontrado.';
  if (p.situacao === 'cancelado') return `O pedido ${p.numero} está cancelado.`;
  const itens = p.itens.map((i) => ({ i, saldo: saldoAFaturar(p.numero, i.item, excluirNota) })).filter((x) => x.saldo > 0)
    .map(({ i, saldo }) => ({ produto: i.produto, quantidade: campo(saldo), valorUnitario: campo(i.valorUnitario),
      desconto: i.desconto ? campo(r2((i.desconto * saldo) / i.quantidade)) : '', tipoEstoque: '1', pedidoItem: i.item }));
  if (!itens.length) return `O pedido ${p.numero} não tem saldo a faturar.`;
  return { pedido: p, itens };
}

// ---------------- a nota emitida na Consulta de Notas ----------------

/** A nota emitida no formato das notas da Consulta de Notas (para listar junto). */
export function comoNotaExemplo(n: NotaSaida): NotaExemplo {
  const calc = calcularNota(n);
  const t = typeof calc === 'string' ? null : calc;
  const p = PESSOAS_EXEMPLO.find((x) => String(x.codigo) === n.cab.cliente);
  return {
    numero: n.numero, serie: serieDa(n.cab), modelo: '55', tipo: 'S', empresa: Number(n.cab.empresa), pessoa: p?.nome ?? '', pessoaCodigo: p?.codigo ?? null,
    documento: p?.documento ?? '', cidade: p?.cidade ?? '', uf: p?.uf ?? '', emissao: n.cab.emissao, entrada: n.cab.saida || n.cab.emissao, natureza: Number(n.cab.natureza),
    chave: chaveNfe('RS', n.cab.emissao, '', serieDa(n.cab), n.numero),
    itens: n.itens.map((i, k) => {
      const pr = produtoExemplo(i.produto)!;
      return { item: k + 1, codigoFornecedor: pr.referencia, descricao: pr.descricao, ncm: pr.ncm, cfop: t?.itens[k].cfop ?? '', unidade: pr.unidade, quantidade: n0(i.quantidade),
        valorUnitario: n0(i.valorUnitario), valorTotal: t?.itens[k].bruto ?? 0, aliqIcms: t?.itens[k].aliqIcms ?? 0, icms: t?.itens[k].icms ?? 0, ipi: t?.itens[k].ipi ?? 0,
        produto: pr.codigo, fator: 1, custoUnitario: pr.custo };
    }),
    totais: { produtos: t?.totais.produtos ?? 0, frete: t?.totais.frete ?? 0, desconto: t?.totais.desconto ?? 0, ipi: t?.totais.ipi ?? 0, icms: t?.totais.icms ?? 0, icmsSt: 0, total: t?.totais.total ?? 0 },
    duplicatas: n.pags.map((g, k) => ({ numero: String(k + 1).padStart(3, '0'), vencimento: g.vencimento, valor: n0(g.valor) })),
    situacao: 'lancada', planoContas: n.cab.plano, centroCusto: '', observacao: n.cab.observacao, usuario: 'FINANCEIRO',
  };
}
/** As notas da Consulta de Notas com as emitidas no ERP, da maior para a menor. */
export const TODAS_NOTAS: NotaExemplo[] = [...NOTAS_EXEMPLO, ...NOTAS_SAIDA.map(comoNotaExemplo)].sort((a, b) => b.numero - a.numero);
export const ehEmitida = (numero: number) => NOTAS_SAIDA.some((n) => n.numero === numero);
/** Onde a nota abre: a emitida no ERP abre na Emissão; as outras, no detalhe da nota. */
export const linkNota = (numero: number) => (ehEmitida(numero) ? `/erp/notas/emissao/${numero}` : `/erp/notas/${numero}`);

// ---------------- Controle de Entregas (CL_NotasEntregas) ----------------

/** Entregas confirmadas no Controle de Entregas (data/hora e recebedor), pelas notas de saída de exemplo. */
export const ENTREGAS_CONFIRMADAS: Record<number, { em: string; recebedor: string; por: string }> = {
  4509: { em: '2026-10-09T16:20', recebedor: 'Almoxarife da obra', por: 'EXPEDIÇÃO' }, 4510: { em: '2026-10-09T16:20', recebedor: 'Almoxarife da obra', por: 'EXPEDIÇÃO' },
  4511: { em: '2026-10-20T11:05', recebedor: 'Engenheiro da obra', por: 'EXPEDIÇÃO' }, 4512: { em: '2026-10-20T11:05', recebedor: 'Engenheiro da obra', por: 'EXPEDIÇÃO' },
  4521: { em: '2026-11-06T15:40', recebedor: '', por: 'FINANCEIRO' }, 4522: { em: '2026-11-06T15:40', recebedor: '', por: 'FINANCEIRO' },
};

export type LinhaEntrega = {
  chave: string; nota: number | null; pedido: number | null; numero: number; serie: string; data: string; empresa: number; pessoaCodigo: number | null; pessoa: string;
  vendedor: string; notas: string; valor: number; quantidade: number; entregue: number; saldo: number; expedicoes: string; transportador: string; saida: string;
  chegada: string; entrega: { em: string; recebedor: string; por: string } | null; entregueDoc: boolean;
};
const qtdPedido = (p: PedidoExemplo) => ({ quantidade: p.itens.reduce((s, i) => s + i.quantidade, 0), entregue: p.itens.reduce((s, i) => s + Math.min(i.entregue, i.quantidade), 0) });
const transportadorNome = (codigo: number | null) => PESSOAS_EXEMPLO.find((p) => p.codigo === codigo)?.nome ?? '';
/** Cargas do documento (pelo pedido): números, transportadores, a última saída (finalizadas) e a última chegada. */
function cargas(pedido: number | null) {
  const xs = pedido ? expedicoesDoPedido(pedido) : [];
  const max = (v: string[]) => v.filter(Boolean).sort().pop() ?? '';
  return {
    expedicoes: xs.map((x) => x.numero).join(', '), transportador: [...new Set(xs.map((x) => transportadorNome(x.transportador)).filter(Boolean))].join(', '),
    saida: max(xs.filter((x) => x.status === 'finalizada').map((x) => x.dataSaida)), chegada: max(xs.map((x) => x.dataChegada)), transportadores: xs.map((x) => x.transportador),
  };
}
/** As notas de saída não canceladas: as remessas da Consulta de Notas e as emitidas no ERP. */
export const NOTAS_DE_SAIDA = TODAS_NOTAS.filter((n) => n.tipo === 'S' && n.situacao !== 'cancelada');
const pedidoDaNota = (numero: number) => { const e = notaSaida(numero); return e?.cab.pedido ? Number(e.cab.pedido) : null; };

export const FILTRO_ENTREGAS = { empresa: '', pessoa: '', vendedor: '', numeros: [] as string[], documento: 'nota', transportador: '', de: '', ate: '', tipo: 'nao_entregues' };
export type FiltroEntregas = typeof FILTRO_ENTREGAS;
/** A consulta do ERP do Samuel: nota de saída (com ou sem pedido) ou pedido de venda; entregue = entrega confirmada ou pedido todo entregue. */
export function controleEntregas(f: FiltroEntregas): LinhaEntrega[] {
  const docs: LinhaEntrega[] = f.documento === 'pedido'
    ? PEDIDOS_EXEMPLO.filter((p) => p.tipo === 'V' && p.situacao === 'normal').map((p) => {
      const q = qtdPedido(p);
      const c = cargas(p.numero);
      const pe = PESSOAS_EXEMPLO.find((x) => x.codigo === p.cliente);
      return {
        chave: `p${p.numero}`, nota: null, pedido: p.numero, numero: p.numero, serie: '', data: p.data, empresa: p.empresa, pessoaCodigo: pe?.codigo ?? null, pessoa: pe?.nome ?? '',
        vendedor: p.vendedor, notas: NOTAS_SAIDA.filter((n) => n.cab.pedido === String(p.numero)).map((n) => n.numero).join(', '), valor: valorPedido(p),
        quantidade: q.quantidade, entregue: q.entregue, saldo: q.quantidade - q.entregue, ...c, entrega: null, entregueDoc: q.entregue >= q.quantidade,
      };
    })
    : NOTAS_DE_SAIDA.map((n) => {
      const pedido = pedidoDaNota(n.numero);
      const p = pedido ? pedidoExemplo(pedido) : null;
      const q = p ? qtdPedido(p) : null;
      const qn = n.itens.reduce((s, i) => s + i.quantidade, 0);
      const entrega = ENTREGAS_CONFIRMADAS[n.numero] ?? null;
      const c = cargas(pedido);
      return {
        chave: `n${n.numero}`, nota: n.numero, pedido, numero: n.numero, serie: n.serie, data: n.emissao, empresa: n.empresa, pessoaCodigo: n.pessoaCodigo, pessoa: n.pessoa,
        vendedor: notaSaida(n.numero)?.cab.vendedor || p?.vendedor || '', notas: '', valor: n.totais.total,
        quantidade: q ? q.quantidade : qn, entregue: q ? q.entregue : entrega ? qn : 0, saldo: q ? q.quantidade - q.entregue : entrega ? 0 : qn,
        ...c, entrega, entregueDoc: !!entrega || (!!q && q.entregue >= q.quantidade),
      };
    });
  const numeros = f.numeros.map(Number);
  return docs.filter((d) => (!f.empresa || d.empresa === Number(f.empresa)) && (!f.pessoa || String(d.pessoaCodigo) === f.pessoa) && (!f.vendedor || d.vendedor === f.vendedor)
    && (!numeros.length || numeros.includes(d.numero)) && (!f.transportador || cargas(d.pedido).transportadores.includes(Number(f.transportador)))
    && (!f.de || d.data >= f.de) && (!f.ate || d.data <= f.ate) && (f.tipo === 'entregues' ? d.entregueDoc : !d.entregueDoc))
    .sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero);
}
/** Os itens da linha (do pedido; nota sem pedido, os da nota) e as expedições dela. */
export function itensDaEntrega(l: LinhaEntrega) {
  if (l.pedido) {
    const p = pedidoExemplo(l.pedido)!;
    return { itens: p.itens.map((i) => ({ item: i.item, produto: i.produto, quantidade: i.quantidade, entregue: i.entregue, saldo: i.quantidade - i.entregue })), expedicoes: expedicoesDoPedido(p.numero) };
  }
  const n = TODAS_NOTAS.find((x) => x.numero === l.nota)!;
  return { itens: n.itens.map((i) => ({ item: i.item, produto: i.produto, quantidade: i.quantidade, entregue: l.entrega ? i.quantidade : 0, saldo: l.entrega ? 0 : i.quantidade })), expedicoes: [] };
}
/** Confirmar Entrega: só nota de saída sem confirmação; a data/hora não pode ser no futuro. */
export function conferirConfirmacao(nota: number, dataHora: string, agora: string): string {
  if (ENTREGAS_CONFIRMADAS[nota]) return 'A entrega desta nota já foi confirmada.';
  if (dataHora && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(dataHora)) return 'Data da entrega inválida.';
  if (dataHora && dataHora > agora) return 'A data da entrega não pode ser no futuro.';
  return '';
}

// ---------------- Notas em Trânsito (CL_NotasEmTransito) ----------------

export type LinhaTransito = {
  nota: number | null; serie: string; emissao: string; pessoaCodigo: number | null; pessoa: string; cidade: string; valor: number | null; pedidos: string; pedido: number | null;
  expedicao: number; saida: string; dias: number; transportador: string; placa: string; empresa: string;
};
/** Em trânsito: carga finalizada, com saída e sem chegada; uma linha por nota da carga (a nota de saída do pedido) ou "sem nota". */
export function notasEmTransito(empresa: string, dia: string): LinhaTransito[] {
  const dias = (de: string) => Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);
  return EXPEDICOES_EXEMPLO.filter((x) => x.status === 'finalizada' && x.dataSaida && !x.dataChegada && (!empresa || x.empresa === Number(empresa)))
    .sort((a, b) => a.dataSaida.localeCompare(b.dataSaida) || a.numero - b.numero)
    .flatMap((x) => {
      const pedidos = [...new Set(x.itens.map((i) => i.pedido))];
      const base = { expedicao: x.numero, saida: x.dataSaida, dias: dias(x.dataSaida), transportador: transportadorNome(x.transportador), placa: x.placa,
        empresa: EMPRESAS.find((e) => e.id === x.empresa)?.nome ?? '' };
      return pedidos.flatMap((pn): LinhaTransito[] => {
        const p = pedidoExemplo(pn)!;
        const pe = PESSOAS_EXEMPLO.find((c) => c.codigo === p.cliente);
        const notas = NOTAS_SAIDA.filter((n) => n.cab.pedido === String(pn));
        const comum = { pessoaCodigo: pe?.codigo ?? null, pessoa: pe?.nome ?? '', cidade: pe ? `${pe.cidade} / ${pe.uf}` : '', pedidos: String(pn), pedido: pn, ...base };
        if (!notas.length) return [{ nota: null, serie: '', emissao: '', valor: null, ...comum }];
        return notas.map((n) => { const ne = comoNotaExemplo(n); return { nota: n.numero, serie: ne.serie, emissao: ne.emissao, valor: ne.totais.total, ...comum }; });
      });
    });
}

// ---------------- Relação de Canhotos (RL_RelacaoCanhotos) ----------------

/** Notas não canceladas do período (entradas e saídas, como o ERP), agrupadas pelo transportador das cargas do pedido da nota. */
export function relacaoCanhotos(f: Record<string, string>) {
  const numeros = (f.numero ?? '').split(/[\s,;]+/).filter((x) => /^\d{1,15}$/.test(x)).map(Number);
  return TODAS_NOTAS.filter((n) => {
    if (n.situacao === 'cancelada') return false;
    const nat = naturezaExemplo(n.natureza);
    const pedido = pedidoDaNota(n.numero);
    const compra = nat ? nat.compra : n.tipo === 'E';
    const venda = nat ? nat.venda : n.tipo === 'S';
    return (!f.empresa || n.empresa === Number(f.empresa)) && (!f.cliente || n.pessoa === f.cliente) && (!f.de || n.emissao >= f.de) && (!f.ate || n.emissao <= f.ate)
      && (!f.natureza || n.natureza === Number(f.natureza)) && (!f.vendedor || (!!pedido && pedidoExemplo(pedido)?.vendedor === f.vendedor))
      && (!f.transportador || cargas(pedido).transportadores.includes(Number(f.transportador)))
      && (!(f.numero ?? '').trim() || numeros.includes(n.numero))
      && (!(f.compras === 'true' && f.vendas !== 'true') || compra) && (!(f.vendas === 'true' && f.compras !== 'true') || venda);
  }).sort((a, b) => a.emissao.localeCompare(b.emissao) || a.numero - b.numero).map((n) => {
    const pe = PESSOAS_EXEMPLO.find((p) => p.nome === n.pessoa);
    const transp = cargas(pedidoDaNota(n.numero)).transportador;
    return {
      grupo_transportador: f.agrupar === 'true' ? transp || '(sem transportador)' : null, id: n.numero, numero: n.numero, serie: n.serie, emissao: n.emissao,
      pessoa: `${n.pessoa}${n.pessoaCodigo ? ` (${n.pessoaCodigo})` : ''}`, endereco: [pe?.endereco, pe?.numero, pe?.complemento].filter(Boolean).join(', '),
      bairro: pe?.bairro ?? '', cidade: pe ? `${pe.cidade} / ${pe.uf}` : `${n.cidade} / ${n.uf}`, cep: pe?.cep ?? '', transportador: f.agrupar === 'true' ? null : transp,
      valor: n.totais.total, recebimento: '', assinatura: '',
    };
  });
}

// ---------------- títulos dos pedidos (para o Relatório de Comissões) ----------------

export type TituloDoPedido = {
  numero: string; sequencia: number; pedido: number; empresa: number; cliente: number; vencimento: string; valor: number; saldo: number;
  baixas: Array<{ data: string; valor: number }>;
};
/** Os títulos a receber que as notas de saída de pedido geram (uma parcela por forma de pagamento, "NF 4525"). Na demonstração ainda
 *  não foram recebidos: o saldo é o valor e não há baixa. */
export const TITULOS_DOS_PEDIDOS: TituloDoPedido[] = NOTAS_SAIDA.filter((n) => n.cab.pedido).flatMap((n) => n.pags.map((g, k) => ({
  numero: `NF ${n.numero}`, sequencia: k + 1, pedido: Number(n.cab.pedido), empresa: Number(n.cab.empresa), cliente: Number(n.cab.cliente), vencimento: g.vencimento,
  valor: n0(g.valor), saldo: n0(g.valor), baixas: [],
})));

/** Totais por item para a grade da Emissão (o total bruto de cada item). */
export const totalBrutoItem = (i: ItemNotaForm) => totalItem({ quantidade: n0(i.quantidade), valorUnitario: n0(i.valorUnitario), desconto: 0 });
/** Vencimento padrão da forma: boleto e a prazo em 30 dias; as outras, na emissão. */
export const vencimentoDaForma = (forma: string, emissao: string) => (forma === 'boleto' || forma === 'a_prazo' ? maisDias(emissao, 30) : emissao);
