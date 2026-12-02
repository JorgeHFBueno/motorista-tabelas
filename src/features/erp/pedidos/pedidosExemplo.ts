import { EMPRESAS, GRUPOS, hoje, precoNaTabela, produtoExemplo, PRODUTOS_EXEMPLO, saldoEm } from '../estoques/estoquesExemplo';
import { CENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';
import { NATUREZAS, naturezaExemplo } from '../notas/notasExemplo';
import { FASES_EXEMPLO, OBRAS_EXEMPLO } from '../obras/obrasExemplo';
import { PESSOAS_EXEMPLO, VENDEDORES_EXEMPLO } from '../pessoas/pessoasExemplo';
import { expedicoesDoPedido } from './expedicoesDados';

// Pedidos do ERP em demonstração (2026-12-02): Novo Pedido (CD_Pedidos), Consulta de Pedidos (CL_Pedidos), Painel de Pedidos
// (CL_PedidosPainel), Configurador de Status (CL_PedidosStatus) e os relatórios de Pedidos e Carteira a Entregar, copiados do ERP
// do Samuel (web/src/erp/pedidos/*.tsx, server/src/erp/rotas_1a.ts e rotas_pedidos.ts, cadastros/comercial.ts e
// relatorios/comercial.ts). Os pedidos abaixo são exemplos feitos para bater com as outras telas: clientes, fornecedores e
// vendedores das Pessoas, produtos e preços da TABELA OBRAS, obras e fases das Obras, naturezas das notas, centros de custo, e o
// "a entregar" das peças (e o "a receber" do cimento e do aditivo) na ficha do produto é o saldo destes pedidos. O entregue é a soma
// das expedições finalizadas de exemplo (expedicoesDados.ts); não há OP nem nota de saída na demonstração, e as notas faturadas vêm
// prontas no exemplo.
// Demonstração: Gravar confere como o ERP e só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_PEDIDOS = 'Demonstração: os pedidos são exemplos e nada é gravado. Os dados reais virão do Elevor.';
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dias = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);

// ---------------- status (Configurador de Status de Pedidos) ----------------

/** Marcas da ficha do status (abas Configurações Gerais, Financeiro e Validações), pelos rótulos do ERP do Samuel. */
export const MARCAS_STATUS = {
  gerais: ['Atualiza Estoque Disponível', 'Não Permite Gerar Expedição', 'Não Validar Preço Mínimo/Desconto Máximo', 'Não Imprimir Referência', 'Mostrar Painel',
    'Incluir Assinatura do Responsável na Impressão', 'Mostrar PDV', 'Não Obrigar Separação Para Faturamento', 'Não Validar Cliente Devedor',
    'Não Considerar no Limite de Crédito', 'Liberado para Faturamento', 'QR Code Pix', 'Integra com Motor de Crédito'],
  financeiro: ['Permitir Gerar Financeiro Pelas Formas de Pagamento', 'Listar no Fluxo de Caixa', 'Permite Gerar Crédito/Adiantamento',
    'Listar no Relatório de Contas a Pagar/Receber'],
  validacoes: ['Validar Valor Pedido Mínimo'],
};
export type StatusPedido = { id: number; descricao: string; texto: string; ativo: boolean; mensagem: string; marcas: string[]; anteriores: number[]; posteriores: number[] };
const PAINEL = 'Mostrar Painel';
const RESERVA = 'Atualiza Estoque Disponível';
/** Os status de exemplo; a descrição começa com número para o painel ficar na ordem do processo (a ajuda do Configurador). */
export const STATUS_PEDIDO: StatusPedido[] = [
  { id: 1, descricao: '01-Orçamento', texto: 'Proposta enviada, aguardando o aceite.', ativo: true, mensagem: '', marcas: [PAINEL, 'Não Permite Gerar Expedição'], anteriores: [], posteriores: [2] },
  { id: 2, descricao: '02-Aberto', texto: 'Pedido aceito, aguardando a produção.', ativo: true, mensagem: '', marcas: [PAINEL, RESERVA, 'Listar no Fluxo de Caixa'], anteriores: [1], posteriores: [3] },
  { id: 3, descricao: '03-Em Produção', texto: 'Peças em produção na fábrica.', ativo: true, mensagem: '', marcas: [PAINEL, RESERVA, 'Listar no Fluxo de Caixa'], anteriores: [2], posteriores: [4] },
  { id: 4, descricao: '04-Liberado para Faturamento', texto: 'Pronto para emitir a nota.', ativo: true, mensagem: 'Conferir o endereço de entrega antes de faturar.',
    marcas: [PAINEL, RESERVA, 'Liberado para Faturamento', 'Listar no Fluxo de Caixa', 'Listar no Relatório de Contas a Pagar/Receber'], anteriores: [3], posteriores: [5] },
  { id: 5, descricao: '05-Faturado', texto: 'Nota emitida.', ativo: true, mensagem: '', marcas: ['Liberado para Faturamento', 'Listar no Relatório de Contas a Pagar/Receber'], anteriores: [4], posteriores: [] },
];
export const statusPedido = (id: number | string) => STATUS_PEDIDO.find((s) => s.id === Number(id));

// ---------------- pedidos ----------------

export type FasePedido = { pavimento: number | null; fase: number | null; subfase: number | null; quantidade: number; entregue: number };
export type ItemPedido = {
  item: number; produto: number; quantidade: number; entregue: number; valorUnitario: number; desconto: number; dataEntrega: string; observacao: string; fases: FasePedido[];
};
export type PagamentoPedido = { forma: string; banco: number | null; valor: number };
export type PedidoExemplo = {
  numero: number; empresa: number; tipo: 'V' | 'C'; status: number; data: string; dataEntrega: string; cliente: number; vendedor: string;
  natureza: number | null; centro: number | null; obra: number | null; numeroOrigem: string; desconto: number; acrescimo: number; frete: number;
  observacoes: string; observacoesAdicionais: string; situacao: 'normal' | 'cancelado'; motivoCancelamento: string;
  /** Notas (de saída ou de compra) ligadas ao pedido: o "Faturados" da consulta. */
  notas: number[];
  itens: ItemPedido[];
  descontoPontualidade: number; formaModo: 'S' | 'D'; forma: string; pagamentos: PagamentoPedido[];
  tipoEntrega: 'E' | 'R'; transportador: number | null; modalidadeFrete: string; placa: string; ufPlaca: string; expedicao: string;
  volumesQuantidade: string; sequenciaEntrega: string; volumesNumeracao: string; dataSaida: string; horaSaida: string; volumesEspecie: string;
};

/** Formas de pagamento e "Frete por Conta" do Novo Pedido (as mesmas da Emissão de Nota, no ERP do Samuel). */
export const FORMAS_PAGAMENTO: Array<[string, string]> = [['dinheiro', 'Dinheiro'], ['cheque', 'Cheque'], ['cartao', 'Cartão'], ['boleto', 'Boleto'], ['a_prazo', 'A Prazo']];
export const rotuloForma = (f: string) => FORMAS_PAGAMENTO.find(([v]) => v === f)?.[1] ?? f;
export const MODALIDADES_FRETE: Array<[string, string]> = [
  ['0', 'Contratação do Frete por conta do Remetente (CIF)'], ['1', 'Contratação do Frete por conta do Destinatário (FOB)'],
  ['2', 'Contratação do Frete por conta de Terceiros'], ['3', 'Transporte Próprio por conta do Remetente'],
  ['4', 'Transporte Próprio por conta do Destinatário'], ['9', 'Sem Ocorrência de Transporte'],
];

export const totalItem = (i: Pick<ItemPedido, 'quantidade' | 'valorUnitario' | 'desconto'>) => r2(i.quantidade * i.valorUnitario - i.desconto);
/** Valor Total do pedido: produtos − desconto + acréscimo + frete (o valor líquido do ERP do Samuel). */
export const valorPedido = (p: Pick<PedidoExemplo, 'itens' | 'desconto' | 'acrescimo' | 'frete'>) =>
  r2(p.itens.reduce((s, i) => s + totalItem(i), 0) - p.desconto + p.acrescimo + p.frete);
const preco = (codigo: number, tipo: 'V' | 'C') => { const p = produtoExemplo(codigo)!; return tipo === 'V' ? precoNaTabela(p, 1)! : p.custo; };
const item = (produto: number, quantidade: number, entregue: number, tipo: 'V' | 'C', extra: Partial<ItemPedido> = {}): Omit<ItemPedido, 'item'> => ({
  produto, quantidade, entregue, valorUnitario: preco(produto, tipo), desconto: 0, dataEntrega: '', observacao: '', fases: [], ...extra,
});
const fase = (pavimento: string, fase_: string, subfase: string, quantidade: number, entregue: number): FasePedido => {
  const id = (d: string) => FASES_EXEMPLO.find((f) => f.descricao === d)?.id ?? null;
  return { pavimento: id(pavimento), fase: id(fase_), subfase: id(subfase), quantidade, entregue };
};
const BASE: Omit<PedidoExemplo, 'numero' | 'tipo' | 'status' | 'data' | 'cliente' | 'itens'> = {
  empresa: 1, dataEntrega: '', vendedor: '', natureza: null, centro: null, obra: null, numeroOrigem: '', desconto: 0, acrescimo: 0, frete: 0,
  observacoes: '', observacoesAdicionais: '', situacao: 'normal', motivoCancelamento: '', notas: [], descontoPontualidade: 0, formaModo: 'D', forma: '',
  pagamentos: [], tipoEntrega: 'E', transportador: null, modalidadeFrete: '9', placa: '', ufPlaca: '', expedicao: '', volumesQuantidade: '',
  sequenciaEntrega: '', volumesNumeracao: '', dataSaida: '', horaSaida: '', volumesEspecie: '',
};
type Montar = Partial<PedidoExemplo> & Pick<PedidoExemplo, 'numero' | 'tipo' | 'status' | 'data' | 'cliente'> & {
  linhas: Array<Omit<ItemPedido, 'item'>>;
  /** Forma de pagamento detalhada com o valor total do pedido, em partes iguais (a última leva os centavos). */
  parcelas?: { forma: string; banco: number; vezes: number };
};
function montar(m: Montar): PedidoExemplo {
  const { linhas, parcelas, ...resto } = m;
  const p: PedidoExemplo = { ...BASE, ...resto, itens: linhas.map((l, i) => ({ ...l, item: i + 1 })) };
  if (parcelas) {
    const total = valorPedido(p);
    const parte = r2(total / parcelas.vezes);
    p.pagamentos = Array.from({ length: parcelas.vezes }, (_, i) => ({
      forma: parcelas.forma, banco: parcelas.banco, valor: i === parcelas.vezes - 1 ? r2(total - parte * (parcelas.vezes - 1)) : parte,
    }));
  }
  return p;
}

const [PILAR, VIGA, LAJE, CIMENTO, ADITIVO, BRITA] = [2001, 2002, 2003, 1001, 1004, 1003];
const [CONSTRUTORA, CONDOMINIO, MARIA, AREIAL, CONCRETO, TRANSPORTES] = [1021, 1350, 1157, 1088, 1312, 1102];
const [OBRA_CENTRO, RESIDENCIAL] = [1, 2];
const [FABRICA, COMERCIAL, OBRAS] = [1, 3, 4];
const [VENDA, COMPRA_IND] = [4, 1];
const CONTA_MOVIMENTO_1 = 2;

export const PEDIDOS_EXEMPLO: PedidoExemplo[] = [
  montar({
    numero: 1201, tipo: 'V', status: 5, data: '2026-09-15', dataEntrega: '2026-10-10', cliente: CONSTRUTORA, vendedor: 'Ana Exemplo', natureza: VENDA,
    centro: OBRAS, obra: OBRA_CENTRO, numeroOrigem: 'OC-2026-097', notas: [4525],
    linhas: [item(PILAR, 10, 10, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'PILARES', 10, 10)] }), item(VIGA, 4, 4, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'VIGAS', 4, 4)] })],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 2 }, transportador: TRANSPORTES, modalidadeFrete: '0', placa: 'ABC1D23', ufPlaca: 'RS',
    volumesQuantidade: '14', volumesEspecie: 'PEÇAS', observacoes: 'Entrega em duas cargas, com o caminhão munck da obra.',
  }),
  montar({
    numero: 1210, tipo: 'C', status: 5, data: '2026-10-25', dataEntrega: '2026-11-03', cliente: AREIAL, natureza: COMPRA_IND, centro: FABRICA, notas: [77810],
    linhas: [item(BRITA, 60, 60, 'C', { valorUnitario: 164 })], formaModo: 'S', forma: 'boleto', tipoEntrega: 'E', modalidadeFrete: '0',
  }),
  montar({
    numero: 1215, tipo: 'V', status: 3, data: '2026-10-20', dataEntrega: '2026-12-15', cliente: CONSTRUTORA, vendedor: 'Ana Exemplo', natureza: VENDA,
    centro: OBRAS, obra: OBRA_CENTRO, numeroOrigem: 'OC-2026-118', desconto: 1500,
    linhas: [
      item(PILAR, 12, 6, 'V', { fases: [fase('1º PAVIMENTO', 'ESTRUTURA', 'PILARES', 6, 6), fase('COBERTURA', 'ESTRUTURA', 'PILARES', 6, 0)] }),
      item(VIGA, 6, 4, 'V', { fases: [fase('1º PAVIMENTO', 'ESTRUTURA', 'VIGAS', 4, 4), fase('COBERTURA', 'ESTRUTURA', 'VIGAS', 2, 0)] }),
      item(LAJE, 20, 12, 'V', { dataEntrega: '2026-12-15', fases: [fase('1º PAVIMENTO', 'ESTRUTURA', 'LAJES', 12, 12), fase('COBERTURA', 'ESTRUTURA', 'LAJES', 8, 0)] }),
    ],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 3 }, transportador: TRANSPORTES, modalidadeFrete: '0',
    observacoes: 'Cobertura só depois da liberação do engenheiro da obra.',
  }),
  montar({
    numero: 1219, tipo: 'V', status: 1, data: '2026-10-28', cliente: MARIA, vendedor: 'Carlos Modelo', natureza: VENDA, centro: COMERCIAL,
    situacao: 'cancelado', motivoCancelamento: 'Cliente desistiu da compra', linhas: [item(LAJE, 2, 0, 'V')], formaModo: 'S', forma: 'a_prazo', tipoEntrega: 'R',
  }),
  montar({
    numero: 1222, tipo: 'V', status: 2, data: '2026-11-10', dataEntrega: '2027-01-20', cliente: CONDOMINIO, vendedor: 'Vendas Internas', natureza: VENDA,
    centro: OBRAS, obra: RESIDENCIAL, frete: 1800,
    linhas: [item(VIGA, 2, 0, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'VIGAS', 2, 0)] }), item(LAJE, 4, 0, 'V', { fases: [fase('TÉRREO', 'ESTRUTURA', 'LAJES', 4, 0)] })],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 1 }, modalidadeFrete: '0', observacoesAdicionais: 'Acesso pela rua lateral do condomínio.',
  }),
  montar({
    numero: 1226, tipo: 'V', status: 4, data: '2026-11-18', dataEntrega: '2026-12-05', cliente: CONSTRUTORA, vendedor: 'Ana Exemplo', natureza: VENDA,
    centro: OBRAS, obra: OBRA_CENTRO, numeroOrigem: 'OC-2026-131', linhas: [item(PILAR, 2, 0, 'V', { fases: [fase('COBERTURA', 'ESTRUTURA', 'PILARES', 2, 0)] })],
    parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 1 }, transportador: TRANSPORTES, modalidadeFrete: '0',
  }),
  montar({
    numero: 1228, tipo: 'C', status: 2, data: '2026-11-24', dataEntrega: '2026-12-10', cliente: CONCRETO, natureza: COMPRA_IND, centro: FABRICA,
    linhas: [item(CIMENTO, 20000, 0, 'C')], parcelas: { forma: 'boleto', banco: CONTA_MOVIMENTO_1, vezes: 2 }, modalidadeFrete: '0',
  }),
  montar({
    numero: 1231, tipo: 'C', status: 1, data: '2026-11-30', cliente: CONCRETO, natureza: COMPRA_IND, centro: FABRICA, linhas: [item(ADITIVO, 1000, 0, 'C')],
    formaModo: 'S', forma: 'boleto', observacoes: 'Cotação: confirmar o prazo de entrega.',
  }),
];
export const pedidoExemplo = (numero: string | number | undefined) => PEDIDOS_EXEMPLO.find((p) => String(p.numero) === String(numero)) ?? null;
/** O número do pedido novo: a numeração é separada para venda e compra, como no ERP do Samuel. */
export const proximoNumeroPedido = (tipo: string) => Math.max(0, ...PEDIDOS_EXEMPLO.filter((p) => p.tipo === tipo).map((p) => p.numero)) + 1;

export const pendente = (p: PedidoExemplo) => p.itens.some((i) => i.entregue < i.quantidade);
/** "Faturados" do Elevor, como no ERP do Samuel: tem nota ligada ou já foi todo entregue. */
export const faturado = (p: PedidoExemplo) => p.notas.length > 0 || !pendente(p);
export const pessoaDoPedido = (p: Pick<PedidoExemplo, 'cliente'>) => PESSOAS_EXEMPLO.find((x) => x.codigo === p.cliente) ?? null;
export const obraDoPedido = (p: Pick<PedidoExemplo, 'obra'>) => OBRAS_EXEMPLO.find((o) => o.id === p.obra) ?? null;

// ---------------- Consulta de Pedidos (CL_Pedidos) ----------------

export const FILTRO_PEDIDOS = {
  empresa: '', numero: '', numeroOrigem: '', cliente: '', vendedor: '', status: '', de: '', ate: '', periodo: 'data', tipo: 'V', situacao: 'normal',
  opcao: 'pendentes', uf: '', cidade: '', observacao: '', grupo: '', produto: '', centro: '', natureza: '', compras: '', vendas: '',
  /** Pelas expedições do pedido: o número da carga e o transportador dela. */
  expedicao: '', transportador: '',
};
export type FiltroPedidos = typeof FILTRO_PEDIDOS;

/** A consulta do ERP do Samuel (GET /api/erp/pedidos) sobre os pedidos de exemplo, do número maior para o menor. */
export function filtrarPedidos(f: FiltroPedidos) {
  const contem = (texto: string, parte: string) => semAcento(texto).includes(semAcento(parte.trim()));
  return PEDIDOS_EXEMPLO.filter((p) => {
    const c = pessoaDoPedido(p);
    const n = p.natureza ? naturezaExemplo(p.natureza) : undefined;
    const data = f.periodo === 'entrega' ? p.dataEntrega : p.data;
    const produtos = p.itens.map((i) => produtoExemplo(i.produto)!);
    return (!f.empresa || p.empresa === Number(f.empresa)) && (!f.numero.trim() || String(p.numero) === f.numero.trim())
      && (!f.numeroOrigem.trim() || contem(p.numeroOrigem, f.numeroOrigem))
      && (!f.cliente.trim() || (!!c && (contem(c.nome, f.cliente) || contem(c.fantasia, f.cliente))))
      && (!f.vendedor || p.vendedor === f.vendedor) && (!f.status || p.status === Number(f.status)) && (!f.tipo || p.tipo === f.tipo)
      && (!f.situacao || p.situacao === f.situacao)
      && (f.opcao !== 'pendentes' || pendente(p)) && (f.opcao !== 'faturados' || faturado(p))
      && (!f.uf || c?.uf === f.uf) && (!f.cidade.trim() || (!!c && contem(c.cidade, f.cidade)))
      && (!f.observacao.trim() || contem(p.observacoes, f.observacao))
      && (!f.grupo || produtos.some((x) => x.grupo === f.grupo))
      && (!f.produto.trim() || produtos.some((x) => String(x.codigo) === f.produto.trim() || contem(x.descricao, f.produto)))
      && (!f.centro || p.centro === Number(f.centro)) && (!f.natureza || p.natureza === Number(f.natureza))
      && (!(f.compras && !f.vendas) || !!n?.compra) && (!(f.vendas && !f.compras) || !!n?.venda)
      && (!f.de || (!!data && data >= f.de)) && (!f.ate || (!!data && data <= f.ate))
      && (!f.expedicao.trim() || expedicoesDoPedido(p.numero).some((x) => String(x.numero) === f.expedicao.trim()))
      && (!f.transportador || expedicoesDoPedido(p.numero).some((x) => x.transportador === Number(f.transportador)));
  }).sort((a, b) => b.numero - a.numero);
}

// ---------------- Painel de Pedidos (CL_PedidosPainel) ----------------

/** Uma coluna por status marcado "Mostrar Painel" (pela descrição) e um cartão por pedido não cancelado nesses status. */
export function painelPedidos(f: { empresa: string; vendedor: string; centro: string }, dia = hoje()) {
  const colunas = STATUS_PEDIDO.filter((s) => s.marcas.includes(PAINEL)).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
  const cartoes = PEDIDOS_EXEMPLO.filter((p) => p.situacao === 'normal' && colunas.some((s) => s.id === p.status)
    && (!f.empresa || p.empresa === Number(f.empresa)) && (!f.vendedor || p.vendedor === f.vendedor) && (!f.centro || p.centro === Number(f.centro)))
    .sort((a, b) => b.numero - a.numero)
    .map((p) => ({ pedido: p, cliente: pessoaDoPedido(p)?.nome ?? '', obra: obraDoPedido(p)?.nome ?? '', valor: valorPedido(p), dias: dias(p.data, dia) }));
  return { colunas, cartoes };
}

// ---------------- ficha (Novo Pedido) ----------------

/** "Estoque:" e "Disponível:" do produto na linha de inclusão: o saldo da empresa e o saldo menos a carteira que reserva estoque. */
export function saldoParaPedido(produto: number, empresa: number) {
  const estoque = saldoEm(empresa, 1, produto);
  const reservado = PEDIDOS_EXEMPLO.filter((p) => p.tipo === 'V' && p.situacao === 'normal' && p.empresa === empresa && statusPedido(p.status)?.marcas.includes(RESERVA))
    .flatMap((p) => p.itens).filter((i) => i.produto === produto).reduce((s, i) => s + Math.max(i.quantidade - i.entregue, 0), 0);
  return { estoque, disponivel: estoque - reservado };
}

/** Número digitado como no ERP: "1.234,5" ou "1234.5". */
export const lerValor = (s: string) => Number(String(s).trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
const vazio = (s: string | undefined) => !s || !s.trim();
const mil = (v: number) => v.toLocaleString('pt-BR');

export type FormPedido = {
  cab: Record<string, string>;
  itens: Array<{ item?: number; quantidade: string; valorUnitario: string; desconto: string; entregue?: number; fases: Array<{ quantidade: string }> }>;
  pags: Array<{ valor: string }>;
};
/** Conferência do Gravar, na ordem e com as mensagens do ERP do Samuel (rotas_pedidos.ts: cabeçalho, itens, extras e pagamentos). */
export function conferirPedido(f: FormPedido): string {
  const numero = (v: string, rotulo: string, o: { min?: number; padrao?: true } = {}) => {
    if (vazio(v)) return o.padrao ? '' : `Preencha ${rotulo}.`;
    const n = lerValor(v);
    if (!Number.isFinite(n)) return `${rotulo}: número inválido.`;
    if (o.min !== undefined && n < o.min) return `${rotulo}: no mínimo ${mil(o.min)}.`;
    return '';
  };
  const c = f.cab;
  if (vazio(c.empresa)) return 'Escolha a empresa.';
  if (vazio(c.status)) return 'Escolha o status.';
  if (vazio(c.cliente)) return c.tipo === 'C' ? 'Escolha o fornecedor.' : 'Escolha o cliente.';
  for (const [k, r] of [['desconto', 'Desconto'], ['acrescimo', 'Acréscimo'], ['frete', 'Valor Frete']]) {
    const e = numero(c[k] ?? '', r, { min: 0, padrao: true });
    if (e) return e;
  }
  if (!f.itens.length) return 'O pedido precisa de pelo menos um produto.';
  for (const [n, i] of f.itens.entries()) {
    const r = `Item ${n + 1}`;
    const e = numero(i.quantidade, `${r}: quantidade`, { min: 0.0001 }) || numero(i.valorUnitario, `${r}: valor unitário`, { min: 0, padrao: true })
      || numero(i.desconto, `${r}: desconto`, { min: 0, padrao: true });
    if (e) return e;
    const quantidade = lerValor(i.quantidade);
    const bruto = r2(quantidade * (vazio(i.valorUnitario) ? 0 : lerValor(i.valorUnitario)));
    if (!vazio(i.desconto) && lerValor(i.desconto) > bruto) return `${r}: desconto maior que o valor do item.`;
    for (const [k, fs] of i.fases.entries()) {
      const ef = numero(fs.quantidade, `${r}, fase ${k + 1}: quantidade`, { min: 0.0001 });
      if (ef) return ef;
    }
    const soma = i.fases.reduce((s, fs) => s + lerValor(fs.quantidade), 0);
    if (soma > quantidade + 1e-9) return `${r}: as fases somam ${mil(soma)}, mais que a quantidade do item.`;
    if (i.entregue !== undefined && quantidade + 1e-9 < i.entregue) return `Item ${i.item}: a quantidade não pode ficar abaixo do já entregue (${mil(i.entregue)}).`;
  }
  const extras = numero(c.descontoPontualidade ?? '', 'Desconto Pontualidade', { min: 0, padrao: true })
    || numero(c.volumesQuantidade ?? '', 'Quantidade Volumes', { min: 0, padrao: true }) || numero(c.sequenciaEntrega ?? '', 'Sequencia Entrega', { min: 0, padrao: true });
  if (extras) return extras;
  if (!vazio(c.sequenciaEntrega) && !Number.isInteger(lerValor(c.sequenciaEntrega))) return 'Sequencia Entrega: número inteiro.';
  if (!vazio(c.horaSaida) && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(c.horaSaida.trim())) return 'Hora Saída inválida (use hh:mm).';
  if (c.formaModo !== 'S') {
    for (const [k, p] of f.pags.entries()) {
      const e = numero(p.valor, `Forma de Pagamento, linha ${k + 1}: valor`, { min: 0.01 });
      if (e) return e;
    }
  }
  return '';
}

// ---------------- listas das telas ----------------

export const VENDEDORES = VENDEDORES_EXEMPLO.map(([nome, , , ativo]) => ({ nome, ativo: ativo === 'Sim' }));
export const CLIENTES_PEDIDO = PESSOAS_EXEMPLO.filter((p) => p.papeis.includes('cliente'));
export const FORNECEDORES_PEDIDO = PESSOAS_EXEMPLO.filter((p) => p.papeis.includes('fornecedor'));
export const TRANSPORTADORES = PESSOAS_EXEMPLO.filter((p) => p.papeis.includes('transportador'));
export const UFS_CLIENTES = [...new Set(PESSOAS_EXEMPLO.map((p) => p.uf).filter(Boolean))].sort();
export { CENTROS_EXEMPLO as CENTROS_PEDIDO, EMPRESAS as EMPRESAS_PEDIDO, GRUPOS as GRUPOS_PEDIDO, NATUREZAS as NATUREZAS_PEDIDO, PRODUTOS_EXEMPLO as PRODUTOS_PEDIDO };
