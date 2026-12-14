import type { Campo, Item } from '../camposFicha';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { CENTROS_CUSTO } from '../financeiro/titulosExemplo';
import { PLANOS_PROJECAO, PROJECOES_EXEMPLO } from '../financeiro/fluxoExemplo';
import { ORCAMENTO_EXEMPLO } from '../financeiro/orcamentoExemplo';
import { PLANO_CONTAS_EXEMPLO } from '../financeiro/planoContasExemplo';
import { PESSOAS_EXEMPLO, UFS } from '../pessoas/pessoasExemplo';
import { MARCAS_STATUS, STATUS_PEDIDO } from '../pedidos/pedidosExemplo';
import { STATUS_PRODUCAO } from '../producao/producaoExemplo';
import type { DefCadastro, Registro, Valores } from './cadastroSimples';

// As definições dos cadastros simples do ERP (2026-11-30), copiadas dos cadastros do ERP do Samuel (server/src/erp/cadastros/gerais.ts
// e fiscal.ts) e dos mapas do Elevor. Com dados reais (`real`, erp-catalogos): Grupos de Produtos, Unidades, Marcas, Cidades, Naturezas
// de Operação, Alíquotas Interestaduais, Motivos, Mensagens, Tabelas de Preços, Fases da Obra, Vendedores e as Regras da Conciliação. Ainda em demonstração, com
// os dados de exemplo das outras telas: os Configuradores de Status, o Orçamento e as Projeções. Máquinas saiu
// em 2026-12-08 (vazia no Elevor). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const AVISO_REAL = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.';
const AVISO = (oque: string) => `Demonstração: ${oque}, e nada é gravado. Os dados reais virão do Elevor.`;
const t = (rotulo: string, largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}): Campo => ({ rotulo, largura, ...extra });
const op = (rotulo: string, opcoes: string[], largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'opcoes', opcoes, largura, ...extra });
const rd = (rotulo: string, opcoes: string[], extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'radio', opcoes, ...extra });
const cx = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'caixa', ...extra });
const pc = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'percentual', largura: 'curto', ...extra });
const ATIVO = cx('Ativo');
const reg = (id: number, valores: Valores): Registro => ({ id, valores });
const porTexto = (campo: string) => (a: Registro, b: Registro) => (a.valores[campo] ?? '').localeCompare(b.valores[campo] ?? '', 'pt-BR');
const porId = (a: Registro, b: Registro) => Number(a.id) - Number(b.id);
const v = (campo: string) => (r: Registro) => r.valores[campo] ?? '';
const codigo = (r: Registro) => String(r.id);
const TODOS = [{ valor: '', rotulo: 'Todos' }];

// ---------------- Grupos de Produtos ----------------
// Com dados reais desde 2026-12-07: erp-catalogos/grupos-produtos, a árvore pelo código do Elevor (os produtos apontam por ele). A Família é
// o Tipo do Item do SPED (o produto herda a do grupo); o Grupo Pai vazio é o primeiro nível. O código do grupo novo vem da Function.
const FAMILIAS = ['00 - Mercadoria para Revenda', '01 - Matéria-Prima', '02 - Embalagem', '03 - Produto em Processo', '04 - Produto Acabado', '05 - Subproduto',
  '06 - Produto Intermediário', '07 - Material de Uso e Consumo', '08 - Ativo Imobilizado', '09 - Serviços', '10 - Outros insumos', '99 - Outras'];
/** O caminho de cada grupo na árvore, pelo código ("VEÍCULOS › FILTROS › AR CABINE"). */
export function caminhosDosGrupos(itens: Array<Record<string, string>>): Map<string, string> {
  const porCodigo = new Map(itens.map((i) => [i.codigo, i]));
  const caminho = (codigo: string, vistos: string[] = []): string => {
    const g = porCodigo.get(codigo);
    if (!g || vistos.includes(codigo)) return '';
    const pai = g.pai ? caminho(g.pai, [...vistos, codigo]) : '';
    return pai ? `${pai} › ${g.descricao}` : g.descricao;
  };
  return new Map(itens.filter((i) => i.codigo).map((i) => [i.codigo, caminho(i.codigo)]));
}
/** O caminho do registro: o do pai (a opção "código - caminho") e a descrição. */
const caminhoGrupo = (r: Registro) => [(r.valores['Grupo Pai'] ?? '').replace(/^\d+ - /, ''), r.valores.Descrição].filter(Boolean).join(' › ');
const gruposProdutos: DefCadastro = {
  id: 'grupos-produtos', titulo: 'Cadastro de Grupos de Produtos', tituloFicha: 'Cadastro de Grupos de Produtos', singular: 'grupo', elevor: 'CD_ProdutosGrupos',
  aviso: AVISO_REAL,
  ajuda: 'O código do grupo novo é dado ao gravar. A Família é o Tipo do Item do SPED, que o produto herda do grupo. Excluir grupo virá com Produtos no ERP, para conferir o uso.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição', 'Grupo Pai'], largura: 250 },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Grupo', valor: caminhoGrupo, link: true }, { rotulo: 'Família', valor: v('Família') }],
  campos: [t('Código', 'curto', { desabilitado: true }), t('Descrição'), op('Grupo Pai', [], 'cheio'), op('Família', FAMILIAS, 'cheio')],
  novo: {}, registros: [],
  ordem: (a, b) => caminhoGrupo(a).localeCompare(caminhoGrupo(b), 'pt-BR'), obrigatorios: ['Descrição', 'Família'], tamanhos: { Descrição: 100 },
  real: {
    catalogo: 'grupos-produtos', chave: 'Código', campos: { Código: 'codigo', Descrição: 'descricao', 'Grupo Pai': 'pai', Família: 'familia' }, codigos: ['Grupo Pai', 'Família'],
    opcoes: (itens) => {
      const caminhos = caminhosDosGrupos(itens);
      return { 'Grupo Pai': [...caminhos].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([cod, c]) => `${cod} - ${c}`) };
    },
  },
};

// ---------------- Unidades ----------------
// Dados reais desde 2026-12-07 (limpeza de 360 para erp): erp-catalogos/unidades, da ficha de limpeza aprovada pelo responsável.
const unidades: DefCadastro = {
  id: 'unidades', titulo: 'Unidades', tituloFicha: 'Cadastro de Unidades', singular: 'unidade', feminino: true,
  aviso: AVISO_REAL,
  ajuda: 'A sigla é a chave usada no cadastro de produtos: depois de gravada, não muda. Excluir unidade virá com Produtos no ERP, para conferir o uso.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Sigla', 'Descrição'] },
  colunas: [{ rotulo: 'Sigla', valor: v('Sigla'), link: true }, { rotulo: 'Descrição', valor: v('Descrição') }],
  campos: [t('Sigla', 'curto'), t('Descrição')],
  novo: {}, registros: [],
  ordem: porTexto('Sigla'), obrigatorios: ['Sigla'], tamanhos: { Sigla: 6, Descrição: 60 },
  real: { catalogo: 'unidades', chave: 'Sigla', campos: { Sigla: 'sigla', Descrição: 'descricao' } },
};

// ---------------- Marcas ----------------
// Cadastro novo (o ERP do Samuel não tinha; no Elevor, TAB_ProdutosMarcas), com dados reais desde 2026-12-07: erp-catalogos/marcas,
// só os nomes. O nome é a chave, porque o produto guarda o nome da marca.
const marcas: DefCadastro = {
  id: 'marcas', titulo: 'Marcas', tituloFicha: 'Cadastro de Marcas', singular: 'marca', feminino: true,
  aviso: AVISO_REAL,
  ajuda: 'O produto guarda o nome da marca: depois de gravado, o nome não muda. Excluir marca virá com Produtos no ERP, para conferir o uso.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição'] },
  colunas: [{ rotulo: 'Descrição', valor: v('Descrição'), link: true }],
  campos: [t('Descrição', 'cheio')],
  novo: {}, registros: [],
  ordem: porTexto('Descrição'), obrigatorios: ['Descrição'], tamanhos: { Descrição: 80 },
  real: { catalogo: 'marcas', chave: 'Descrição', campos: { Descrição: 'descricao' } },
};

// ---------------- Naturezas de Operação ----------------
// Com dados reais desde 2026-12-08: erp-catalogos/naturezas-operacao (as 67 do Elevor; limpeza em tools/erp-elevor/limpezaCadastrosBase.ts).
// Cada campo da ficha liga a uma coluna da TAB_NaturezaOperacao (o mapa NAT: rótulo → campo do item). Saíram da demonstração os campos
// sem coluna no Elevor (Não Atualiza Pedido, Considerar em Movimentações no Auxiliar de Compras, Indicador de Operação NFSe, a lista da
// Integração contábil e o Considerar Valor Total Bruto) e entraram os que têm dado no Elevor e faltavam (Atualiza Livros Fiscais, Emite
// GNRE, Emite CTe, Emite Pedido, Movimentação Física, Reter ISSQN, a aba Sped com o PIS/COFINS e as naturezas ligadas da venda futura).
// Os códigos de outro cadastro (tipo de documento, situação, banco, plano de contas, histórico, centro de custo, empresa, tabela de preço
// e a própria natureza) vêm dos catálogos reais.
const lista = (itens: string[][]) => itens.map(([c, r]) => `${c} - ${r}`);
const CST_ICMS = lista([['00', 'Tributada integralmente'], ['10', 'Tributada e com cobrança do ICMS por ST'], ['20', 'Com redução de base de cálculo'],
  ['30', 'Isenta/não tributada e com cobrança do ICMS por ST'], ['40', 'Isenta'], ['41', 'Não tributada'], ['50', 'Suspensão'], ['51', 'Diferimento'],
  ['60', 'ICMS cobrado anteriormente por ST'], ['70', 'Com redução de BC e cobrança do ICMS por ST'], ['90', 'Outras']]);
const CSOSN = lista([['101', 'Tributada com permissão de crédito'], ['102', 'Tributada sem permissão de crédito'], ['103', 'Isenção para faixa de receita bruta'],
  ['201', 'Com permissão de crédito e cobrança de ST'], ['202', 'Sem permissão de crédito e com cobrança de ST'], ['203', 'Isenção e cobrança de ST'],
  ['300', 'Imune'], ['400', 'Não tributada'], ['500', 'ICMS cobrado anteriormente por ST'], ['900', 'Outros']]);
const CST_IPI = lista([['00', 'Entrada com recuperação de crédito'], ['01', 'Entrada tributada com alíquota zero'], ['02', 'Entrada isenta'], ['03', 'Entrada não-tributada'],
  ['04', 'Entrada imune'], ['05', 'Entrada com suspensão'], ['49', 'Outras entradas'], ['50', 'Saída tributada'], ['51', 'Saída tributada com alíquota zero'],
  ['52', 'Saída isenta'], ['53', 'Saída não-tributada'], ['54', 'Saída imune'], ['55', 'Saída com suspensão'], ['99', 'Outras saídas']]);
const CST_PIS_COFINS = lista([['01', 'Operação tributável (alíquota básica)'], ['02', 'Operação tributável (alíquota diferenciada)'],
  ['03', 'Operação tributável (alíquota por unidade de medida)'], ['04', 'Operação tributável monofásica (revenda a alíquota zero)'],
  ['05', 'Operação tributável por substituição tributária'], ['06', 'Operação tributável a alíquota zero'], ['07', 'Operação isenta da contribuição'],
  ['08', 'Operação sem incidência da contribuição'], ['09', 'Operação com suspensão da contribuição'], ['49', 'Outras operações de saída'],
  ['50', 'Crédito vinculado exclusivamente a receita tributada no mercado interno'], ['51', 'Crédito vinculado exclusivamente a receita não tributada no mercado interno'],
  ['52', 'Crédito vinculado exclusivamente a receita de exportação'], ['53', 'Crédito vinculado a receitas tributadas e não-tributadas no mercado interno'],
  ['54', 'Crédito vinculado a receitas tributadas no mercado interno e de exportação'], ['55', 'Crédito vinculado a receitas não-tributadas no mercado interno e de exportação'],
  ['56', 'Crédito vinculado a receitas tributadas e não-tributadas no mercado interno e de exportação'], ['60', 'Crédito presumido - receita tributada no mercado interno'],
  ['61', 'Crédito presumido - receita não-tributada no mercado interno'], ['62', 'Crédito presumido - receita de exportação'],
  ['63', 'Crédito presumido - receitas tributadas e não-tributadas no mercado interno'], ['64', 'Crédito presumido - receitas tributadas no mercado interno e de exportação'],
  ['65', 'Crédito presumido - receitas não-tributadas no mercado interno e de exportação'],
  ['66', 'Crédito presumido - receitas tributadas e não-tributadas no mercado interno e de exportação'], ['67', 'Crédito presumido - outras operações'],
  ['70', 'Aquisição sem direito a crédito'], ['71', 'Aquisição com isenção'], ['72', 'Aquisição com suspensão'], ['73', 'Aquisição a alíquota zero'],
  ['74', 'Aquisição sem incidência da contribuição'], ['75', 'Aquisição por substituição tributária'], ['98', 'Outras operações de entrada'], ['99', 'Outras operações']]);
const PRESENCA = lista([['0', 'Não se Aplica (NF Complementar ou Ajuste)'], ['1', 'Operação presencial'], ['2', 'Operação não presencial, pela Internet'],
  ['3', 'Operação não presencial, Teleatendimento'], ['4', 'NFCe - Operação com entrega a domicílio'], ['5', 'Operação presencial, fora do estabelecimento'],
  ['9', 'Operação não presencial, outros']]);
const TIPO_OPERACAO_NFSE = lista([['0', 'Nenhum'], ['1', 'Fornecimento com pagamento posterior'], ['2', 'Recebimento do pagamento com fornecimento já realizado'],
  ['3', 'Fornecimento com pagamento já realizado'], ['4', 'Recebimento do pagamento com fornecimento posterior'], ['5', 'Fornecimento e recebimento do pagamento concomitantes']]);
/** Os códigos do Elevor nas escolhas da natureza: Finalidade e Frete são os da NF-e (finNFe e modFrete); os demais seguem a ordem da lista. */
const MAPAS_NATUREZA: Record<string, Record<string, string>> = {
  Tipo: { E: 'Entrada', S: 'Saída' },
  'Considerar IPI': { 0: 'Segue Cadastro da Empresa', 1: 'Sim', 2: 'Não' },
  'Finalidade NFe': { 1: 'NFe Normal', 2: 'NFe Complementar', 3: 'NFe de Ajuste', 4: 'NFe de Devolução/Retorno', 5: 'Crédito', 6: 'Débito' },
  'Tipo de operação com o ente governamental': { 0: 'Nenhum', 1: 'Fornecimento', 2: 'Recebimento do pagamento, conforme fato gerador do IBS/CBS definido no Art. 10 § 2º' },
  Próprio: { '+': 'Soma', '-': 'Diminui' }, Fábrica: { '+': 'Soma', '-': 'Diminui' }, Retirado: { '+': 'Soma', '-': 'Diminui' },
  'Emite Listagem Conferência': { 0: 'Não Emite', 1: 'PDF', 2: '80MM' },
  'Comissão Representante': { 0: 'Não Atualiza', 1: 'Soma Comissão', 2: 'Diminui Comissão' },
  Intermediação: { 0: 'Operação sem intermediador', 1: 'Operação em site ou plataforma de terceiros' },
  'Tipo Frete': { 0: 'Contratação do Frete por conta do Remetente (CIF)', 1: 'Contratação do Frete por conta do Destinatário (FOB)',
    2: 'Contratação do Frete por conta de Terceiros', 3: 'Transporte Próprio por conta do Remetente', 4: 'Transporte Próprio por conta do Destinatário',
    9: 'Sem Ocorrência de Transporte' },
  'Finalidade NFSe': { 0: 'Regular', 1: 'Crédito', 2: 'Débito' },
};
const NAT: Record<string, string> = {};
/** O campo da ficha e o campo do item da natureza (NAT). */
const em = <T extends Campo>(campo: string, c: T): T => { NAT[c.rotulo] = campo; return c; };
const opm = (campo: string, rotulo: string, largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}) => em(campo, op(rotulo, Object.values(MAPAS_NATUREZA[rotulo] ?? {}), largura, extra));
const caixasEm = (pares: Array<[string, string]>, secao?: string) => pares.map(([rotulo, campo], i) => em(campo, cx(rotulo, i === 0 ? (secao ? { secao } : {}) : { junto: true })));
const NAT_TOPO: Item[] = [em('codigo', t('Código', 'curto', { desabilitado: true })), em('tipo', rd('Tipo', ['Entrada', 'Saída'])), em('descricao', t('Descrição', 'cheio'))];
const NAT_FISCAIS: Item[] = [
  em('cfopDentro', t('CFOP', 'curto', { secao: 'CFOPs (Dentro Estado / Fora Estado)' })), em('cfopFora', t('CFOP fora do estado', 'curto', { anexo: '' })),
  em('cfopDentroServicos', t('CFOP Serviços', 'curto')), em('cfopForaServicos', t('CFOP serviços fora', 'curto', { anexo: '' })),
  em('cfopDentroST', t('CFOP ST', 'curto')), em('cfopForaST', t('CFOP ST fora', 'curto', { anexo: '' })),
  em('cstDentro', op('CST Dentro do Estado', CST_ICMS, 'cheio', { secao: 'Classificação Fiscal', ajuda: 'Vazio: segue a tributação do produto.' })),
  em('cstFora', op('CST Fora do Estado', CST_ICMS, 'cheio')), em('csosnDentro', op('CSOSN Dentro do Estado', CSOSN, 'cheio')),
  em('csosnFora', op('CSOSN Fora do Estado', CSOSN, 'cheio')), em('cstIPI', op('CST IPI', CST_IPI, 'cheio')),
  em('codigoEnquadramentoIPI', t('Código Enquadramento IPI', 'curto')), opm('considerarIPI', 'Considerar IPI', 'cheio'),
  opm('finalidadeNFe', 'Finalidade NFe', 'cheio'), em('indicadorPresenca', op('Indicador Presença', PRESENCA, 'cheio')),
  em('serie', t('Série', 'curto')), em('especie', t('Espécie', 'medio', { junto: true })),
  em('cstCBSIBS', t('CST CBS/IBS', 'curto', { secao: 'Reforma Tributária' })), em('classificacaoCBSIBS', t('Classificação Tributária CBS/IBS', 'medio', { junto: true })),
  opm('tipoOperacaoEnteGovernamental', 'Tipo de operação com o ente governamental'),
  ...caixasEm([['Emite Nota Fiscal', 'emiteNota'], ['Atualiza Livros Fiscais/EFD ICMS IPI', 'atualizaLivrosFiscais'], ['Incluir IPI Base ICMS NFE', 'incluirIPIBaseICMS'],
    ['Emite NFSe', 'emiteNFSe'], ['Emite CTe', 'emiteCTe'], ['Emite GNRE', 'emiteGNRE'], ['Atualiza Base Fiscal', 'atualizaBase'],
    ['Atualiza Valor Contábil', 'atualizaValorContabil'], ['Nota Complementar (ICMS/ST/IPI)', 'notaComplementar'],
    ['Importar ICMS ST como Despesas Acessórias - NF Origem', 'importarICMSSTDespesas'], ['Calcular Redução de Impostos', 'calcularReducaoImpostos'],
    ['Não Calcula IPI', 'naoCalculaIPI'], ['Informar Impostos Manualmente', 'informarImpostosManualmente'], ['Calcular Fundo de Reforma - RS', 'calcularFundoReformaRS'],
    ['Transferência de Mercadorias Tributada', 'transferenciaTributada']], 'Operações'),
  em('mensagem', t('Mensagem', 'cheio')), em('observacao', t('Observação', 'cheio')), em('mensagemNotaFiscal', { rotulo: 'Mensagem Nota Fiscal', tipo: 'longo' }),
];
const NAT_FINANCEIRO: Item[] = [
  ...caixasEm([['Permite Dinheiro', 'pagaDinheiro'], ['Permite a Prazo', 'pagaAPrazo'], ['Permite Boleto', 'pagaBoleto'], ['Permite Cheques', 'pagaCheque'],
    ['Permite Cartão', 'pagaCartao'], ['Permite Créditos/Adiant.', 'pagaCredito'], ['Permite Devolução', 'pagaDevolucao']], 'Formas de Pagamento'),
  em('tipoDocumentoReceber', op('Tipo Doc. Receber', [], 'medio', { secao: 'Outras Configurações' })), em('tipoDocumentoPagar', op('Tipo Doc. Pagar', [])),
  em('situacaoTitulos', op('Situação de Títulos', [])), em('banco', op('Banco Padrão', [])),
  em('planoContas', op('Plano de Contas', [], 'medio', { junto: true })), em('historico', op('Histórico Padrão', [])),
  em('descontoPontualidade', pc('Desconto Pontualidade (%)', { junto: true })), em('desconto', pc('Desconto(%)')),
  em('baixaTituloManual', cx('Baixa Título Manual (Devolução)', { junto: true })),
];
const NAT_ESTOQUES: Item[] = [
  opm('estoqueProprio', 'Próprio', 'curto', { secao: 'Tipos de Estoques', ajuda: 'Vazio: não atualiza o estoque.' }), opm('estoqueFabrica', 'Fábrica', 'curto', { junto: true }),
  opm('estoqueRetirado', 'Retirado', 'curto'), em('movimentacaoFisica', cx('Movimentação Física do Produto', { junto: true })),
  em('movimentaEstoqueTerceirosCanal', cx('Movimenta Estoque de Terceiros por Cliente Canal')), em('baixarEstoqueComponentes', cx('Baixar Estoque Componentes', { junto: true })),
  ...caixasEm([['Atualizar Custo', 'atualizaCusto'], ['Atualizar Custo Médio', 'atualizaCustoMedio'], ['Atualizar Custo em Dólar', 'atualizaCustoDolar'],
    ['Atualizar Custo Reposição no Cadastro do Produto', 'atualizaCustoReposicao'], ['Gravar o Custo Reposição do Produto no Custo Médio da Nota', 'gravarCustoReposicaoCustoMedio'],
    ['Não Gravar os Custos na Nota Fiscal', 'naoGravarCustosNF'], ['Considerar ST Retido para o Cálculo do Custo', 'considerarSTRetidoCusto']], 'Custos'),
];
const NAT_PARAMETROS: Item[] = [
  ...caixasEm([['Venda de Mercadorias', 'vendaMercadorias'], ['Compra de Mercadorias', 'compraMercadorias'], ['Venda Entrega Futura', 'vendaEntregaFutura'],
    ['Devolução de Mercadoria (Nota de Origem)', 'devolucaoNotaOrigem'], ['Remessa Entrega Futura', 'remessaEntregaFutura'], ['Compra Entrega Futura', 'compraEntregaFutura'],
    ['Remessa Compra Futura', 'remessaCompraFutura'], ['Devolução Remessa Compra/Venda Entrega Futura', 'devolucaoRemessaEntregaFutura'],
    ['Devolução Compra/Venda Entrega Futura', 'devolucaoEntregaFutura'], ['Prestação de Serviços', 'prestacaoServicos'], ['Aquisição de Serviços', 'aquisicaoServicos'],
    ['Bonificação / Doação ou Brinde', 'bonificacao'], ['Transferência de Mercadorias', 'transferencia'], ['Consumo Próprio', 'consumoProprio'], ['Exportação', 'exportacao'],
    ['Compra de Imobilizado', 'compraImobilizado'], ['Complemento de Preço', 'complementoPreco']], 'Tipo da Operação'),
  ...caixasEm([['Emite Pedido', 'emitePedido'], ['Emite Ordem de Entrega', 'emiteOrdemEntrega'], ['Emite Comprovante de Venda (PDF80mm)', 'emiteComprovante80mm'],
    ['Emite Autorização Desconto Folha', 'emiteAutorizacaoDescontoFolha'], ['Emite Duplicata', 'emiteDuplicata'], ['Emite Nota Promissória', 'emiteNotaPromissoria'],
    ['Emite Carnê', 'emiteCarne'], ['Emite Etiquetas', 'emiteEtiquetas'], ['Não Imprimir Referência na Danfe', 'naoImprimirReferenciaDanfe'],
    ['Transmitir Itens na NFe com quantidade zero', 'transmitirQuantidadeZero'], ['Não Imprimir Valor Aprox. dos Tributos (IBPT)', 'naoImprimirTributosIBPT']], 'Impressões'),
  opm('emiteListagemConferencia', 'Emite Listagem Conferência', 'curto'), em('emiteDocumentosAuxiliares', cx('Emite Documentos Auxiliares', { junto: true })),
  ...caixasEm([['Obrigar Veículo', 'obrigarVeiculo'], ['Obrigar Pedido', 'obrigarPedido'], ['Obrigar Transportador na Nota Fiscal', 'obrigarTransportador'],
    ['Não Validar Estoque Disponível', 'naoValidarEstoque'], ['Não Validar Limite de Crédito', 'naoValidarLimiteCredito'], ['Não Controlar Preço Mínimo', 'naoControlarPrecoMinimo'],
    ['Forçar Validação de Cliente Devedor', 'forcarValidacaoDevedor'], ['Solicita Senha de Liberação', 'solicitaSenhaLiberacao'],
    ['Não bloquear venda com Quantidade Diferente da Embalagem', 'naoBloquearQuantidadeEmbalagem'], ['Controlar Contra Notas', 'controlarContraNota'],
    ['Utilizar Controle de Entrega NF.', 'controleEntregaNF'], ['Atualiza Flex', 'atualizaFlex']], 'Validações'),
  ...caixasEm([['Solicitar Nota de Origem', 'solicitarNotaOrigem'], ['Referenciar Nota de Origem no Pedido', 'referenciarNotaOrigemPedido'],
    ['Finaliza Ordem de Serviço', 'finalizaOrdemServico'], ['Permite Adicionar Produto Sem Valor NF/OS.', 'permiteProdutoSemValor'],
    ['Utilizar Produto Transferência', 'utilizarProdutoTransferencia'], ['Listar no Lançamento de Pedidos / Ordens Serviços', 'listarEmPedidos'],
    ['Somar na Quantidade do Saldo do Pedido', 'somarSaldoPedido'], ['Solicitar agendamento de tarefa', 'solicitarAgendamentoTarefa'],
    ['Solicitar Cliente Destino Financeiro', 'solicitarClienteDestinoFinanceiro'], ['Solicitar Loja Destino', 'solicitarLojaDestino'],
    ['Não Atualiza Pré-Venda', 'naoAtualizaPreVenda'], ['Atualiza Preços', 'atualizaPrecos']], 'Adicionais'),
  opm('comissaoRepresentante', 'Comissão Representante'),
];
const NAT_OUTROS: Item[] = [
  em('naturezaTransferencia', op('Natureza Transferência', [], 'medio', { secao: 'Transferência Automática' })), em('empresaTransferencia', op('Empresa Transferência', [], 'medio', { junto: true })),
  em('clienteTransferencia', t('Cliente Transferência (código)', 'curto', { ajuda: 'O código da pessoa (em Clientes e Fornecedores).' })),
  em('transferenciaMesmoCliente', cx('Transferência para o Mesmo Cliente da Nota Original', { junto: true })),
  em('naturezaPrestacaoServico', op('Natureza Prestação de Serviço', [], 'medio')),
  em('naturezaPedidoVendaFutura', op('Natureza para Atualizar Pedido Venda Futura', [], 'medio', { secao: 'Venda Entrega Futura' })),
  em('statusPedidoVendaFutura', t('Status do Pedido (código)', 'curto', { junto: true, ajuda: 'O código do status de pedido do Elevor (o Configurador de Status de Pedidos ainda é demonstração).' })),
  em('intermediacao', rd('Intermediação', Object.values(MAPAS_NATUREZA.Intermediação), { secao: 'Detalhes de Intermediação' })),
  ...caixasEm([['Natureza de Operação Desativada (Novos Lançamentos)', 'inativo'], ['Enviar SMS/Whatsapp', 'enviarSMS'],
    ['Natureza de Operação Desativada (Relatórios)', 'inativoRelatorios'], ['Não Enviar Email', 'naoEnviarEmail']], 'Outras Configurações'),
  em('centroCusto', op('Centro de Custo', [])), em('agrupamento', t('Agrupamento', 'medio', { junto: true })),
  em('tabelaPreco', op('Tabela Preço padrão', [])), em('tabelaPrecoMinimo', op('Bloquear Vendas Abaixo da Tabela Mínima', [], 'medio', { junto: true })),
  em('codigoAcumulador', t('Código do Acumulador')), opm('tipoFrete', 'Tipo Frete', 'medio', { junto: true }),
  em('exigeDocumentosCliente', cx('Exige Documentos Obrigatórios Cliente')),
];
const NAT_CONTABILIDADE: Item[] = [em('naoIntegrarContabilidade', cx('Não Integrar Contabilidade'))];
const NAT_SPED: Item[] = [
  em('cstPis', op('CST PIS', CST_PIS_COFINS, 'cheio', { secao: 'PIS/COFINS', ajuda: 'Vazio: segue a tributação do produto.' })), em('cstCofins', op('CST COFINS', CST_PIS_COFINS, 'cheio')),
  ...caixasEm([['Calcula PIS', 'calculaPis'], ['Calcula COFINS', 'calculaCofins'], ['Atualiza SPED PIS/COFINS', 'atualizaSpedPisCofins']]),
];
const NAT_NFSE: Item[] = [
  ...caixasEm([['Calcular ISSQN', 'nfseCalcularISSQN'], ['Reter ISSQN', 'nfseReterISSQN'], ['Reter Pis/Cofins', 'nfseReterPisCofins'], ['Reter CSLL', 'nfseReterCSLL'],
    ['Reter IRRF', 'nfseReterIRRF'], ['Reter INSS', 'nfseReterINSS'], ['Não Considerar Deduções na Base de Cálculo de INSS', 'nfseSemDeducaoINSS'],
    ['Não Considerar Deduções na Base de Cálculo do IRRF', 'nfseSemDeducaoIRRF'], ['Não Considerar Deduções na Base de Cálculo do CSLL', 'nfseSemDeducaoCSLL'],
    ['Não Considerar Deduções na Base de Cálculo do ISSQN', 'nfseSemDeducaoISSQN'], ['Não Enviar Deduções XML/NFSE', 'nfseNaoEnviarDeducoes'],
    ['Solicitar Dados da Obra', 'solicitarDadosObra'], ['Solicitar Dados do Imóvel', 'solicitarDadosImovel']]),
  em('nfseBaseINSS', pc('Base de Cálculo de INSS')), em('nfsePercentualDeducao', pc('% Dedução', { junto: true })), opm('finalidadeNFSe', 'Finalidade NFSe', 'curto'),
  em('nfseNaturezaDentro', t('Natureza Operação Dentro Município', 'curto', { secao: 'Dentro Município' })),
  em('nfseNaturezaDentroDescricao', t('Descrição Natureza Operação Dentro Município', 'medio', { junto: true })),
  em('nfseNaturezaFora', t('Natureza Operação Fora Município', 'curto', { secao: 'Fora Município' })),
  em('nfseNaturezaForaDescricao', t('Descrição Natureza Operação Fora Município', 'medio', { junto: true })),
  em('tipoOperacaoNFSe', op('Tipo de operação', TIPO_OPERACAO_NFSE, 'medio', { secao: 'Reforma Tributária' })),
];
const DESATIVADA = 'Natureza de Operação Desativada (Novos Lançamentos)';
const naturezasOperacao: DefCadastro = {
  id: 'naturezas-operacao', titulo: 'Consulta de Naturezas de Operação', tituloFicha: 'Cadastro de Naturezas de Operação', singular: 'natureza de operação', feminino: true,
  elevor: 'CD_NaturezaOperacao', negrito: true, aviso: AVISO_REAL,
  ajuda: 'Define o efeito da nota: entrada ou saída, CFOP, se mexe no estoque e se gera título no financeiro. O código da natureza nova é dado ao gravar.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição', 'CFOP', 'CFOP fora do estado'] },
  filtros: [{ rotulo: 'Tipo', campo: 'Tipo', tipo: 'radio', opcoes: [...TODOS, { valor: 'Entrada', rotulo: 'Entrada' }, { valor: 'Saída', rotulo: 'Saída' }] }],
  situacao: { padrao: '', campo: DESATIVADA, ativo: '' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Tipo', valor: v('Tipo') },
    { rotulo: 'Estoque', valor: v('Próprio') }, { rotulo: 'CFOP Dentro', valor: v('CFOP') }, { rotulo: 'CFOP Fora', valor: v('CFOP fora do estado') },
    { rotulo: 'CST', valor: (r) => (r.valores['CST Dentro do Estado'] ?? '').split(' - ')[0] }],
  topo: NAT_TOPO,
  abas: [['Fiscais', NAT_FISCAIS], ['Financeiro', NAT_FINANCEIRO], ['Estoques/Custos', NAT_ESTOQUES], ['Parâmetros', NAT_PARAMETROS], ['Outros', NAT_OUTROS],
    ['Contabilidade', NAT_CONTABILIDADE], ['Sped', NAT_SPED], ['NFSe', NAT_NFSE]],
  novo: {
    Tipo: 'Saída', 'Considerar IPI': 'Segue Cadastro da Empresa', 'Finalidade NFe': 'NFe Normal', 'Indicador Presença': '1 - Operação presencial',
    'Tipo de operação com o ente governamental': 'Nenhum', 'Emite Listagem Conferência': 'Não Emite', 'Comissão Representante': 'Não Atualiza',
    Intermediação: 'Operação sem intermediador', 'Tipo de operação': '0 - Nenhum',
  },
  registros: [],
  ordem: porId, obrigatorios: ['Tipo', 'Descrição'],
  tamanhos: {
    Descrição: 100, CFOP: 5, 'CFOP fora do estado': 5, 'CFOP Serviços': 5, 'CFOP serviços fora': 5, 'CFOP ST': 5, 'CFOP ST fora': 5, Série: 3, Espécie: 10,
    'Código Enquadramento IPI': 3, 'CST CBS/IBS': 3, 'Classificação Tributária CBS/IBS': 6, Mensagem: 250, Observação: 500, 'Mensagem Nota Fiscal': 2000,
    Agrupamento: 50, 'Código do Acumulador': 10, 'Natureza Operação Dentro Município': 10, 'Natureza Operação Fora Município': 10,
    'Descrição Natureza Operação Dentro Município': 100, 'Descrição Natureza Operação Fora Município': 100,
  },
  faixas: { 'Desconto Pontualidade (%)': [0, 100], 'Desconto(%)': [0, 100], 'Base de Cálculo de INSS': [0, 100], '% Dedução': [0, 100] },
  real: {
    catalogo: 'naturezas-operacao', chave: 'Código', campos: NAT, mapas: MAPAS_NATUREZA,
    codigos: ['CST Dentro do Estado', 'CST Fora do Estado', 'CSOSN Dentro do Estado', 'CSOSN Fora do Estado', 'CST IPI', 'Indicador Presença', 'CST PIS', 'CST COFINS', 'Tipo de operação'],
    deOutros: {
      'Tipo Doc. Receber': { catalogo: 'tipos-documento', filtro: (i) => i.tipo === 'R' }, 'Tipo Doc. Pagar': { catalogo: 'tipos-documento', filtro: (i) => i.tipo === 'P' },
      'Situação de Títulos': { catalogo: 'situacoes-titulo' }, 'Banco Padrão': { catalogo: 'contas-bancarias' },
      'Plano de Contas': { catalogo: 'plano-contas', filtro: (i) => i.analitica === '1' }, 'Histórico Padrão': { catalogo: 'historicos' },
      'Centro de Custo': { catalogo: 'centros-custo' }, 'Empresa Transferência': { catalogo: 'empresas' },
      'Tabela Preço padrão': { catalogo: 'tabelas-preco' }, 'Bloquear Vendas Abaixo da Tabela Mínima': { catalogo: 'tabelas-preco' },
      'Natureza Transferência': { catalogo: 'naturezas-operacao' }, 'Natureza Prestação de Serviço': { catalogo: 'naturezas-operacao' },
      'Natureza para Atualizar Pedido Venda Futura': { catalogo: 'naturezas-operacao' },
    },
  },
};

// ---------------- Alíquotas Interestaduais ----------------
// Com dados reais desde 2026-12-08: erp-catalogos/aliquotas-interestaduais (as 27 do Elevor, TAB_ICMFora). No Elevor, a Origem está vazia
// nas 27: é a UF da empresa (RS). A Região é Sul/Sudeste ou Norte/Nordeste (o Elevor guarda verdadeiro para Norte/Nordeste, que inclui
// o Centro-Oeste e o ES, os estados dos 7 %).
const aliquotas: DefCadastro = {
  id: 'aliquotas-interestaduais', titulo: 'Aliquotas Interestaduais', tituloFicha: 'Consulta de Alíquotas', singular: 'alíquota', feminino: true, elevor: 'CD_ProdutosICMFora',
  aviso: AVISO_REAL, ajuda: 'O código da alíquota nova é dado ao gravar. Origem vazia: a UF da empresa.', pesquisa: null,
  colunas: [{ rotulo: 'Origem', valor: v('Estado Origem'), link: true }, { rotulo: 'Destino', valor: v('Estado Destino'), link: true },
    { rotulo: 'Aliq. Pessoa Física', valor: v('Aliquota Pessoa Física'), num: true }, { rotulo: 'Aliq. Pessoa Jurídica', valor: v('Aliquota Pessoa Jurídica'), num: true },
    { rotulo: 'Aliq. Interna', valor: v('Aliquota Interna'), num: true }, { rotulo: 'Regiao', valor: v('Região') }],
  campos: [t('Código', 'curto', { desabilitado: true }), op('Estado Origem', [...UFS, 'EX'], 'curto'), op('Estado Destino', [...UFS, 'EX'], 'curto'), pc('Aliquota Interna'),
    rd('Região', ['Sul/Sudeste', 'Norte/Nordeste'], { junto: true }), pc('Aliquota Pessoa Física'), cx('Conveniado Substituição Tributária', { junto: true }),
    pc('Aliquota Pessoa Jurídica'), pc('Clientes não Contribuinte ICMS', { secao: 'Aliquota Produtos Importados:' }), pc('Clientes Contribuinte ICMS', { junto: true }),
    pc('Alíquota IBS (%)', { secao: 'Reforma Tributária:' })],
  novo: {}, registros: [],
  ordem: (a, b) => porTexto('Estado Origem')(a, b) || porTexto('Estado Destino')(a, b), obrigatorios: ['Estado Destino'],
  faixas: Object.fromEntries(['Aliquota Interna', 'Aliquota Pessoa Física', 'Aliquota Pessoa Jurídica', 'Clientes não Contribuinte ICMS', 'Clientes Contribuinte ICMS',
    'Alíquota IBS (%)'].map((c) => [c, [0, 100] as [number, number]])),
  real: {
    catalogo: 'aliquotas-interestaduais', chave: 'Código',
    campos: {
      Código: 'codigo', 'Estado Origem': 'ufOrigem', 'Estado Destino': 'ufDestino', 'Aliquota Interna': 'aliquotaInterna', Região: 'regiao',
      'Aliquota Pessoa Física': 'aliquotaPF', 'Conveniado Substituição Tributária': 'conveniadoST', 'Aliquota Pessoa Jurídica': 'aliquotaPJ',
      'Clientes não Contribuinte ICMS': 'importadosNaoContribuinte', 'Clientes Contribuinte ICMS': 'importadosContribuinte', 'Alíquota IBS (%)': 'aliquotaIBS',
    },
    mapas: { Região: { S: 'Sul/Sudeste', N: 'Norte/Nordeste' } },
  },
};

// ---------------- Cidades ----------------
// Com dados reais desde 2026-12-08: erp-catalogos/cidades (as 5.573 do Elevor, um documento só). O código da cidade nova vem da Function;
// o nome fica como veio (com maiúsculas e minúsculas). Saíram da ficha o "Enviar Alíquota ISSQN" e a Alíquota IBS, sem uso no Elevor.
const cidades: DefCadastro = {
  id: 'cidades', titulo: 'Consulta de Cidades', tituloFicha: 'Cadastro de Cidades', singular: 'cidade', feminino: true, elevor: 'CD_Cidades', negrito: true,
  aviso: AVISO_REAL,
  ajuda: 'O código da cidade nova é dado ao gravar. Excluir cidade virá com Pessoas e Empresas no ERP, para conferir o uso.',
  pesquisa: null, filtroCodigo: true, emLinha: true,
  filtros: [{ rotulo: 'Descrição', campo: 'Descrição', tipo: 'texto', largura: 178 }, { rotulo: 'Estado', campo: 'Estado', tipo: 'opcoes', opcoes: [...UFS, 'EX'].map((u) => ({ valor: u, rotulo: u })), largura: 80 },
    { rotulo: 'CEP', campo: 'CEP', tipo: 'texto', largura: 110 }],
  colunas: [{ rotulo: 'Cod', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Estado', valor: v('Estado') },
    { rotulo: 'CEP', valor: v('CEP') }],
  campos: [t('Código', 'curto', { desabilitado: true }), t('Descrição', 'cheio'), op('Estado', [...UFS, 'EX'], 'medio'), t('CEP', 'medio', { junto: true }),
    pc('Alíquota ISSQN'), t('Código TOM', 'medio', { junto: true }), t('Código IBGE', 'medio', { secao: 'Relação com o IBGE' })],
  novo: {}, registros: [],
  ordem: porId, obrigatorios: ['Descrição', 'Estado'], tamanhos: { Descrição: 100, CEP: 9, 'Código TOM': 10 },
  faixas: { 'Alíquota ISSQN': [0, 10] },
  real: {
    catalogo: 'cidades', chave: 'Código',
    campos: { Código: 'codigo', Descrição: 'nome', Estado: 'uf', CEP: 'cep', 'Alíquota ISSQN': 'aliquotaISS', 'Código TOM': 'tom', 'Código IBGE': 'ibge' },
  },
};

// ---------------- Motivos ----------------
// Com dados reais desde 2026-12-08: erp-catalogos/motivos (os 4 do Elevor). O Tipo é o código do Elevor, na ordem da lista da tela
// CD_Motivos (Contrato = 1 ... Cancelamento Pedido = 9); o Elevor não tem Ativo no motivo.
const TIPOS_MOTIVO: Record<string, string> = {
  1: 'Contrato', 2: 'Cancelamento Pré-Venda', 3: 'Cancelamento Contrato', 4: 'Reajuste de Contrato', 5: 'Cancelamento Nota Fiscal', 6: 'Cancelamento CT-e/MDF-e',
  7: 'Tarefas CRM', 8: 'Acerto de Estoque', 9: 'Cancelamento Pedido',
};
const ordemTipoMotivo = (r: Registro) => Object.values(TIPOS_MOTIVO).indexOf(r.valores.Tipo);
const motivos: DefCadastro = {
  id: 'motivos', titulo: 'Cadastro de Motivos', tituloFicha: 'Cadastro de Motivos', singular: 'motivo', elevor: 'CD_Motivos',
  aviso: AVISO_REAL, ajuda: 'O código do motivo novo é dado ao gravar.', pesquisa: null,
  colunas: [{ rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Tipo', valor: v('Tipo') }],
  campos: [t('Código', 'curto', { desabilitado: true }), t('Descrição', 'cheio'), op('Tipo', Object.values(TIPOS_MOTIVO)),
    cx('Permite Digitar Motivo Manualmente'), cx('Obrigar Observação Complementar', { junto: true })],
  novo: { Tipo: 'Acerto de Estoque' }, registros: [],
  ordem: (a, b) => ordemTipoMotivo(a) - ordemTipoMotivo(b) || porTexto('Descrição')(a, b),
  obrigatorios: ['Descrição', 'Tipo'], tamanhos: { Descrição: 50 },
  real: {
    catalogo: 'motivos', chave: 'Código', mapas: { Tipo: TIPOS_MOTIVO },
    campos: { Código: 'codigo', Descrição: 'descricao', Tipo: 'tipo', 'Permite Digitar Motivo Manualmente': 'digitarManualmente', 'Obrigar Observação Complementar': 'obrigarObservacao' },
  },
};

// ---------------- Mensagens ----------------
// Com dados reais desde 2026-12-08: erp-catalogos/mensagens (as 3 do Elevor, TAB_MensagensDocumentos). A Finalidade é o código do Elevor,
// na ordem da lista da tela (Configurações Fiscais = 1, Emissão de Nota Fiscal = 2); as 3 são de Configurações Fiscais (a redução de base
// de cálculo, ligada aos grupos de produtos). O texto fica como veio (sem passar para maiúsculas). O Elevor não tem Ativo na mensagem.
const FINALIDADES_MENSAGEM: Record<string, string> = { 1: 'Configurações Fiscais', 2: 'Emissão de Nota Fiscal' };
const mensagens: DefCadastro = {
  id: 'mensagens', titulo: 'Cadastro de Mensagens', tituloFicha: 'Cadastro de Mensagens', singular: 'mensagem', feminino: true, elevor: 'CD_MensagensDocumentos',
  aviso: AVISO_REAL, ajuda: 'Textos prontos para as notas fiscais e para as configurações fiscais. O código da mensagem nova é dado ao gravar.', pesquisa: null,
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: (r) => (r.valores.Descrição ?? '').slice(0, 80), link: true },
    { rotulo: 'Finalidade', valor: v('Finalidade') }],
  campos: [t('Código', 'curto', { desabilitado: true }), { rotulo: 'Descrição', tipo: 'longo' }, op('Finalidade', Object.values(FINALIDADES_MENSAGEM)),
    t('Código GIA VA', 'curto'), t('Código GIA VB', 'curto', { junto: true })],
  novo: { Finalidade: 'Emissão de Nota Fiscal' }, registros: [],
  ordem: (a, b) => Number(b.id) - Number(a.id), obrigatorios: ['Descrição', 'Finalidade'], tamanhos: { Descrição: 2000, 'Código GIA VA': 3, 'Código GIA VB': 3 },
  real: {
    catalogo: 'mensagens', chave: 'Código', mapas: { Finalidade: FINALIDADES_MENSAGEM },
    campos: { Código: 'codigo', Descrição: 'descricao', Finalidade: 'finalidade', 'Código GIA VA': 'giaVA', 'Código GIA VB': 'giaVB' },
  },
};

// ---------------- Tabelas de Preços ----------------
// Com dados reais desde 2026-12-08: erp-catalogos/tabelas-preco (a TAB_ProdutosPrecosTipos do Elevor: só a 1, Preço Venda). As bases do
// próprio Elevor (97 [Custo Bruto], 98 [Custo Médio], 99 [Custo], 99998 [Valor Comercial], 99999 [Custo Reposição]) não são tabelas
// de preço: ficam fora do catálogo e entram como opções fixas do Preço Mínimo e do Preço Máximo. A Empresa saiu (o Elevor não tem a coluna).
const PRECO_BASES = ['97 - [Custo Bruto]', '98 - [Custo Médio]', '99 - [Custo]', '99998 - [Valor Comercial]', '99999 - [Custo Reposição]'];
const MESES: Record<string, string> = Object.fromEntries(['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro',
  'Dezembro'].map((m, i) => [String(i + 1), m]));
const tabelasPreco: DefCadastro = {
  id: 'tabelas-preco', titulo: 'Tabelas de Preços', tituloFicha: 'Tabelas de Preços', singular: 'tabela de preço', feminino: true, elevor: 'CD_ProdutosPrecosTipos', negrito: true,
  aviso: AVISO_REAL, ajuda: 'O preço de cada produto em cada tabela é lançado na aba Preços do Cadastro de Produtos. O código da tabela nova é dado ao gravar.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição'], largura: 817 }, situacao: { padrao: '' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }],
  campos: [
    t('Código', 'curto', { desabilitado: true }), cx('Ativo'), t('Descrição', 'cheio'), rd('Origem', ['Custo', 'Custo Médio']),
    pc('Percentual'), pc('Desconto Máximo (%)', { junto: true }),
    t('Prazo Máx. (Dias)', 'curto', { tipo: 'numero' }), t('Prazo Máx. (Data)', 'curto', { tipo: 'data', junto: true }),
    op('Preço Mínimo', PRECO_BASES, 200), op('Preço Máximo', PRECO_BASES, 200, { junto: true }), op('Mês Referência', Object.values(MESES), 200),
    t('Data Base do Preço', 'curto', { tipo: 'data', junto: true }),
    cx('Tabela Exclusiva para Clientes Vinculados - APP'), cx('Utilizar Preço Corrigido', { junto: true }),
  ],
  novo: { Ativo: 'Sim', Origem: 'Custo' }, registros: [],
  ordem: porId, obrigatorios: ['Descrição'], tamanhos: { Descrição: 60 },
  faixas: { Percentual: [-100], 'Desconto Máximo (%)': [0, 100], 'Prazo Máx. (Dias)': [0, 3650] },
  real: {
    catalogo: 'tabelas-preco', chave: 'Código', mapas: { Origem: { 1: 'Custo', 2: 'Custo Médio' }, 'Mês Referência': MESES }, codigos: ['Preço Mínimo', 'Preço Máximo'],
    opcoes: (itens) => {
      const tabelas = [...itens].sort((a, b) => Number(a.codigo) - Number(b.codigo)).map((i) => `${i.codigo} - ${i.descricao}`);
      return { 'Preço Mínimo': [...tabelas, ...PRECO_BASES], 'Preço Máximo': [...tabelas, ...PRECO_BASES] };
    },
    campos: {
      Código: 'codigo', Ativo: 'ativo', Descrição: 'descricao', Origem: 'origem', Percentual: 'percentual', 'Desconto Máximo (%)': 'descontoMaximo',
      'Prazo Máx. (Dias)': 'prazoMaximo', 'Prazo Máx. (Data)': 'prazoMaximoData', 'Preço Mínimo': 'precoMinimo', 'Preço Máximo': 'precoMaximo',
      'Mês Referência': 'mesReferencia', 'Data Base do Preço': 'dataBase', 'Tabela Exclusiva para Clientes Vinculados - APP': 'exclusivaApp',
      'Utilizar Preço Corrigido': 'precoCorrigido',
    },
  },
};

// ---------------- Fases da Obra (2026-12-08) ----------------
// O cadastro "fases_obra" do ERP do Samuel, com dados reais: erp-catalogos/fases-obra (as 7 da TAB_ConfiguradorFasesObra do Elevor, todas
// Pavimento). O Tipo é o código do Elevor (1 Pavimento, 2 Fase, 3 SubFase, como o importador do Samuel); o Elevor não tem Ativo na fase.
// Substitui as telas próprias /erp/fases-obra.
const TIPOS_FASE_OBRA: Record<string, string> = { 1: 'Pavimento', 2: 'Fase', 3: 'SubFase' };
const ordemTipoFase = (r: Registro) => Object.values(TIPOS_FASE_OBRA).indexOf(r.valores.Tipo);
const fasesObra: DefCadastro = {
  id: 'fases-obra', titulo: 'Fases da Obra', tituloFicha: 'Cadastro de Fases da Obra', singular: 'fase', feminino: true, elevor: 'TAB_ConfiguradorFasesObra',
  aviso: AVISO_REAL, ajuda: 'Pavimentos, fases e subfases usados para dividir os itens do pedido e montar as cargas. O código da fase nova é dado ao gravar.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição'] },
  filtros: [{ rotulo: 'Tipo', campo: 'Tipo', tipo: 'radio', opcoes: [...TODOS, ...Object.values(TIPOS_FASE_OBRA).map((x) => ({ valor: x, rotulo: x }))] }],
  colunas: [{ rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Tipo', valor: v('Tipo') }],
  campos: [t('Código', 'curto', { desabilitado: true }), t('Descrição', 'medio'), rd('Tipo', Object.values(TIPOS_FASE_OBRA))],
  novo: { Tipo: 'Pavimento' }, registros: [],
  ordem: (a, b) => ordemTipoFase(a) - ordemTipoFase(b) || porTexto('Descrição')(a, b), obrigatorios: ['Descrição', 'Tipo'], tamanhos: { Descrição: 60 },
  real: { catalogo: 'fases-obra', chave: 'Código', mapas: { Tipo: TIPOS_FASE_OBRA }, campos: { Código: 'codigo', Descrição: 'descricao', Tipo: 'tipo' } },
};

// ---------------- Vendedores (2026-12-08) ----------------
// O cadastro "vendedores" do ERP do Samuel, com dados reais: erp-catalogos/vendedores (os 13 da TAB_Funcionarios do Elevor: no Elevor o
// vendedor é um funcionário). Só o necessário para pedido e comissão: CPF, CNH, telefone, endereço, admissão, banco, senha e observações
// ficam fora do ERP (nem são decifrados). Substitui a tela própria /erp/vendedores.
const vendedores: DefCadastro = {
  id: 'vendedores', titulo: 'Consulta de Vendedores', tituloFicha: 'Cadastro de Vendedores', singular: 'vendedor', elevor: 'CD_Funcionarios',
  aviso: AVISO_REAL,
  ajuda: 'No Elevor o vendedor é um funcionário. Só o necessário para pedido e comissão: CPF, endereço, telefone e banco não ficam no ERP. O código do vendedor novo é dado ao gravar.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Nome', 'Nome Reduzido', 'E-mail'] }, situacao: { padrao: 'sim' },
  colunas: [{ rotulo: 'Cod', valor: codigo, num: true, link: true }, { rotulo: 'Nome', valor: v('Nome'), link: true }, { rotulo: 'Cargo', valor: v('Cargo') },
    { rotulo: 'Comissão (%)', valor: v('Comissão (%)'), num: true }],
  campos: [t('Código', 'curto', { desabilitado: true }), cx('Ativo'), cx('Não Realiza Vendas', { junto: true }), t('Nome', 'cheio'), t('Nome Reduzido', 'medio'),
    t('E-mail', 'cheio'), t('Cargo', 'medio'), op('Empresa', [], 'medio', { junto: true }), pc('Comissão (%)')],
  novo: { Ativo: 'Sim' }, registros: [],
  ordem: porTexto('Nome'), obrigatorios: ['Nome'], tamanhos: { Nome: 100, 'Nome Reduzido': 20, 'E-mail': 200, Cargo: 50 }, faixas: { 'Comissão (%)': [0, 100] },
  real: {
    catalogo: 'vendedores', chave: 'Código', deOutros: { Empresa: { catalogo: 'empresas' } },
    campos: {
      Código: 'codigo', Ativo: 'ativo', 'Não Realiza Vendas': 'naoRealizaVendas', Nome: 'nome', 'Nome Reduzido': 'nomeReduzido', 'E-mail': 'email',
      Cargo: 'cargo', Empresa: 'empresa', 'Comissão (%)': 'comissao',
    },
  },
};

// ---------------- Configurador de Status de Pedidos (2026-12-02) ----------------
// O status_pedido do ERP do Samuel (cadastros/comercial.ts; CL_PedidosStatus do Elevor): Descrição, Texto, Situação e Mensagem Pedidos no
// alto e as abas Configurações Gerais, Financeiro, Validações e Controle de Status, com os status de exemplo dos pedidos.
const TIPOS_CONTROLE = ['Status Cadastrado', 'Comando SQL'];
const pares = (rotulos: string[]) => rotulos.map((r, i) => cx(r, i % 2 ? { junto: true } : {}));
const listaStatus = (rotulo: string, inicial: string) => ({
  lista: rotulo, inicial, botao: 'Incluir', semCabecalho: true as const, colunas: [{ rotulo: 'Código' }, { rotulo: 'Status', opcoes: STATUS_PEDIDO.map((s) => s.descricao) }],
});
const SQL_GUARDADO = 'Só vale com o tipo "Comando SQL". O ERP guarda o comando, mas ainda não o executa.';
const linhasStatus = (ids: number[]) => ids.map((i) => [String(i), STATUS_PEDIDO.find((s) => s.id === i)?.descricao ?? '']);
const statusPedido: DefCadastro = {
  id: 'status-pedido', titulo: 'Configurador Status de Pedidos', tituloFicha: 'Configurador Status de Pedidos', singular: 'status', elevor: 'CL_PedidosStatus',
  negrito: true, aviso: AVISO('os status são os dos pedidos de exemplo'),
  ajuda: 'A ordem dos status segue a descrição: comece com número (01-, 02-...) para o painel ficar na ordem do processo.',
  pesquisa: { rotulo: 'Pesquisar:', campos: ['Descrição', 'Texto'], largura: 642 }, situacao: { padrao: 'sim', campo: 'Situação', ativo: 'Ativo' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Texto', valor: v('Texto') }],
  topo: [t('Descrição', 'cheio'), { rotulo: 'Texto', tipo: 'longo' }, rd('Situação', ['Ativo', 'Inativo']), { rotulo: 'Mensagem Pedidos', tipo: 'longo' }],
  abas: [
    ['Configurações Gerais', pares(MARCAS_STATUS.gerais)],
    ['Financeiro', MARCAS_STATUS.financeiro.map((r) => cx(r))],
    ['Validações', MARCAS_STATUS.validacoes.map((r) => cx(r))],
    ['Controle de Status', [
      rd('Tipo do Status Anterior', TIPOS_CONTROLE, { secao: 'Status Anterior' }), listaStatus('Status Anterior', 'anteriores'),
      { rotulo: 'Comando SQL do Status Anterior', tipo: 'longo', ajuda: SQL_GUARDADO },
      rd('Tipo do Status Posterior', TIPOS_CONTROLE, { secao: 'Status Posterior' }), listaStatus('Status Posterior', 'posteriores'),
      { rotulo: 'Comando SQL do Status Posterior', tipo: 'longo', ajuda: SQL_GUARDADO },
    ]],
  ],
  novo: { Situação: 'Ativo', 'Tipo do Status Anterior': TIPOS_CONTROLE[0], 'Tipo do Status Posterior': TIPOS_CONTROLE[0] },
  registros: STATUS_PEDIDO.map((s) => ({
    id: s.id, listas: { anteriores: linhasStatus(s.anteriores), posteriores: linhasStatus(s.posteriores) },
    valores: {
      Descrição: s.descricao, Texto: s.texto, Situação: s.ativo ? 'Ativo' : 'Inativo', 'Mensagem Pedidos': s.mensagem,
      'Tipo do Status Anterior': TIPOS_CONTROLE[0], 'Tipo do Status Posterior': TIPOS_CONTROLE[0], ...Object.fromEntries(s.marcas.map((m) => [m, 'Sim'])),
    },
  })),
  ordem: porId, obrigatorios: ['Descrição', 'Tipo do Status Anterior', 'Tipo do Status Posterior'],
  tamanhos: { Descrição: 60, Texto: 1000, 'Mensagem Pedidos': 2000, 'Comando SQL do Status Anterior': 4000, 'Comando SQL do Status Posterior': 4000 },
};

// ---------------- Configurador de Status de Produção (2026-12-02) ----------------
// O status_producao do ERP do Samuel (cadastros/comercial.ts; CD_ProducoesStatus do Elevor): só Novo na consulta, sem pesquisa nem situação;
// a OP nova começa no primeiro status (pela sequência) que não finaliza nem atualiza estoque.
const statusProducaoDef: DefCadastro = {
  id: 'status-producao', titulo: 'Configurador de Status', tituloFicha: 'Configurador de Status', singular: 'status', elevor: 'CD_ProducoesStatus',
  aviso: AVISO('os status são os das ordens de produção de exemplo'),
  ajuda: 'Ao entrar num status que "atualiza estoque", a OP dá saída nos componentes e entrada no produto (uma vez só); ao sair dele, estorna.',
  pesquisa: null, colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }],
  campos: [t('Descrição', 'cheio'), t('Sequência', 'curto', { tipo: 'numero' }), cx('Atualiza estoque'), cx('Finaliza a OP'), cx('Listar no Painel de Produções'), ATIVO],
  novo: { Ativo: 'Sim' },
  registros: STATUS_PRODUCAO.map((s) => reg(s.id, {
    Descrição: s.descricao, Sequência: String(s.sequencia), 'Atualiza estoque': s.atualizaEstoque ? 'Sim' : '', 'Finaliza a OP': s.finalizado ? 'Sim' : '',
    'Listar no Painel de Produções': s.painel ? 'Sim' : '', Ativo: s.ativo ? 'Sim' : '',
  })),
  ordem: (a, b) => Number(a.valores.Sequência || 999) - Number(b.valores.Sequência || 999) || porTexto('Descrição')(a, b),
  obrigatorios: ['Descrição'], tamanhos: { Descrição: 60 }, faixas: { Sequência: [0, 999] },
};

// ---------------- Lançamentos do Orçamento (2026-12-02) ----------------
// O cadastro "orcamento" do ERP do Samuel (cadastros/financeiro.ts): a consulta dos lançamentos que a matriz do Orçamento Financeiro soma
// (o link Lançamentos daquela tela), com o orçado de exemplo.
const MESES_NUM = Array.from({ length: 12 }, (_, i) => String(i + 1));
const contaOrc = (id: number) => { const c = PLANO_CONTAS_EXEMPLO.find((x) => x.id === id); return c ? `${c.classificacao} - ${c.descricao}` : ''; };
const orcamento: DefCadastro = {
  id: 'orcamento', titulo: 'Orçamento Financeiro', tituloFicha: 'Orçamento Financeiro', singular: 'linha do orçamento', feminino: true, elevor: 'FN_Orcamento',
  aviso: AVISO('os lançamentos são o orçado de exemplo da tela do Orçamento'),
  ajuda: 'Valor orçado por mês e conta (despesa negativa não precisa: informe o valor positivo). Compare no relatório Orçado × Realizado.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Ano'], largura: 120 },
  colunas: [{ rotulo: 'Ano', valor: v('Ano'), num: true, link: true }, { rotulo: 'Mês', valor: v('Mês'), num: true }, { rotulo: 'Empresa', valor: v('Empresa') },
    { rotulo: 'Plano de contas', valor: v('Plano de contas'), link: true }, { rotulo: 'Centro de custo', valor: v('Centro de custo') },
    { rotulo: 'Valor orçado', valor: (r) => Number(r.valores['Valor orçado']).toLocaleString('pt-BR', { minimumFractionDigits: 2 }), num: true }],
  campos: [
    t('Ano', 'curto', { tipo: 'numero' }), op('Mês', MESES_NUM, 'curto', { junto: true }), op('Empresa', EMPRESAS.map((e) => e.nome), 'cheio', { ajuda: 'vazio = grupo todo' }),
    op('Plano de contas', PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`), 'cheio'),
    op('Centro de custo', CENTROS_CUSTO, 'medio'), { rotulo: 'Valor orçado', tipo: 'moeda', largura: 'curto' },
  ],
  novo: {},
  registros: ORCAMENTO_EXEMPLO.map((l, i) => reg(i + 1, {
    Ano: String(l.ano), Mês: String(l.mes), Empresa: l.empresa ? EMPRESAS.find((e) => e.id === l.empresa)?.nome ?? '' : '', 'Plano de contas': contaOrc(l.conta),
    'Centro de custo': l.centro ?? '', 'Valor orçado': String(l.valor),
  })),
  ordem: (a, b) => Number(b.valores.Ano) - Number(a.valores.Ano) || Number(a.valores.Mês) - Number(b.valores.Mês)
    || a.valores['Plano de contas'].localeCompare(b.valores['Plano de contas'], 'pt-BR', { numeric: true }),
  obrigatorios: ['Ano', 'Mês', 'Plano de contas', 'Valor orçado'], faixas: { Ano: [2000, 2100], Mês: [1, 12], 'Valor orçado': [0] },
};

// ---------------- Regras da Conciliação Bancária e Projeções (2026-12-03) ----------------
// Os três que no ERP do Samuel são "operação do Financeiro" no formato de cadastro (server/src/erp/cadastros/financeiro.ts):
// regras_conciliacao, regras_conciliacao_ignorar (abertas pela aba Configurações para Lançamentos Automáticos da Conciliação) e
// projecoes (a ficha Lançamento de Projeções; a consulta é a tela própria /erp/financeiro/projecoes). As regras têm dados reais desde
// 2026-12-14: erp-catalogos/regras-conciliacao (as 21 do Elevor, TAB_FinanceiroBancosCaixaExtratosConfig) e regras-conciliacao-ignorar
// (vazia no Elevor). Quem as usa é a grade da Conciliação (conciliacaoRegras.ts).
const VALE_PARA = { A: 'Entradas e saídas', E: 'Só entradas', S: 'Só saídas' };
const FILTRO_EXTRATO: Campo[] = [
  t('Código', 'curto', { desabilitado: true }), t('Texto do histórico (contém)', 'cheio', { ajuda: 'ex.: TARIFA PACOTE' }),
  t('Documento', 'medio', { ajuda: 'igual ao do extrato; vazio = qualquer documento' }), op('Conta', [], 'cheio', { ajuda: 'vazio = todas as contas' }),
];
const FAIXAS_EXTRATO: Campo[] = [
  { rotulo: 'Valor de', tipo: 'moeda' }, { rotulo: 'Valor até', tipo: 'moeda', junto: true, ajuda: 'sem sinal; vazio = qualquer valor' },
  { rotulo: 'Data de', tipo: 'data' }, { rotulo: 'Data até', tipo: 'data', junto: true, ajuda: 'vazio = qualquer dia' }, ATIVO,
];
const CAMPOS_EXTRATO = {
  Código: 'codigo', 'Texto do histórico (contém)': 'texto', Documento: 'documento', Conta: 'conta', 'Valor de': 'valorDe', 'Valor até': 'valorAte',
  'Data de': 'dataDe', 'Data até': 'dataAte', Ativo: 'ativo',
};
/** A faixa como texto na consulta ("1,80", "de 1 a 5", "até 5"). */
const faixa = (de: string, ate: string, f = (x: string) => x) => (r: Registro) => {
  const [a, b] = [r.valores[de] ?? '', r.valores[ate] ?? ''];
  return a && a === b ? f(a) : [a && `de ${f(a)}`, b && `até ${f(b)}`].filter(Boolean).join(' ');
};
const diaBr = (d: string) => d.split('-').reverse().join('/');
const TAMANHOS_EXTRATO = { 'Texto do histórico (contém)': 80, Documento: 40 };
const regrasConciliacao: DefCadastro = {
  id: 'regras-conciliacao', titulo: 'Regras de Lançamento Automático', tituloFicha: 'Regras de Lançamento Automático', singular: 'regra', feminino: true,
  elevor: 'FN_ConciliacaoBancaria (Configurações para Lançamentos Automáticos)', aviso: AVISO_REAL,
  ajuda: 'A linha do extrato que casa com tudo o que estiver preenchido ganha a proposta deste lançamento na Conciliação (Lançar). Informe o texto do histórico ou o documento. '
    + 'Se mais de uma regra casar, vale a de menor código. Use só para tarifa, aplicação, resgate, IOF e consórcio — nunca para título.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Texto do histórico (contém)', 'Documento', 'Histórico do lançamento'] }, situacao: { padrao: 'sim' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Texto do histórico (contém)', valor: v('Texto do histórico (contém)'), link: true },
    { rotulo: 'Documento', valor: v('Documento') }, { rotulo: 'Conta', valor: v('Conta') }, { rotulo: 'Valor', valor: faixa('Valor de', 'Valor até') },
    { rotulo: 'Vale para', valor: v('Vale para') }, { rotulo: 'Plano de contas', valor: v('Plano de contas') }],
  campos: [
    ...FILTRO_EXTRATO, op('Vale para', [], 'medio'), op('Plano de contas', [], 'cheio'), op('Centro de custo', [], 'medio'),
    t('Histórico do lançamento', 'cheio', { ajuda: 'vazio = o histórico do extrato' }), ...FAIXAS_EXTRATO,
  ],
  novo: { 'Vale para': VALE_PARA.A, Ativo: 'Sim' }, registros: [],
  ordem: porId, obrigatorios: ['Vale para', 'Plano de contas'], tamanhos: { ...TAMANHOS_EXTRATO, 'Histórico do lançamento': 200 }, faixas: { 'Valor de': [0], 'Valor até': [0] },
  real: {
    catalogo: 'regras-conciliacao', chave: 'Código', mapas: { 'Vale para': VALE_PARA },
    campos: { ...CAMPOS_EXTRATO, 'Vale para': 'valePara', 'Plano de contas': 'plano', 'Centro de custo': 'centro', 'Histórico do lançamento': 'historico' },
    deOutros: {
      Conta: { catalogo: 'contas-bancarias', filtro: (i) => i.ativo === '1' }, 'Plano de contas': { catalogo: 'plano-contas', filtro: (i) => i.analitica === '1' },
      'Centro de custo': { catalogo: 'centros-custo' },
    },
  },
};
const regrasIgnorar: DefCadastro = {
  id: 'regras-conciliacao-ignorar', titulo: 'Ignorar Lançamentos Automáticos', tituloFicha: 'Ignorar Lançamentos Automáticos', singular: 'regra', feminino: true,
  elevor: 'FN_ConciliacaoBancaria (Ignorar Lançamentos Automáticos)', aviso: AVISO_REAL,
  ajuda: 'A linha do extrato que casa com tudo o que for preenchido aqui não recebe proposta das regras de lançamento automático. Informe o texto do histórico ou o documento.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Texto do histórico (contém)', 'Documento'] }, situacao: { padrao: 'sim' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Texto do histórico (contém)', valor: v('Texto do histórico (contém)'), link: true },
    { rotulo: 'Documento', valor: v('Documento') }, { rotulo: 'Conta', valor: v('Conta') }, { rotulo: 'Valor', valor: faixa('Valor de', 'Valor até') },
    { rotulo: 'Data', valor: faixa('Data de', 'Data até', diaBr) }],
  campos: [...FILTRO_EXTRATO, ...FAIXAS_EXTRATO],
  novo: { Ativo: 'Sim' }, registros: [],
  ordem: porId, obrigatorios: [], tamanhos: TAMANHOS_EXTRATO, faixas: { 'Valor de': [0], 'Valor até': [0] },
  real: { catalogo: 'regras-conciliacao-ignorar', chave: 'Código', campos: CAMPOS_EXTRATO, deOutros: { Conta: { catalogo: 'contas-bancarias', filtro: (i) => i.ativo === '1' } } },
};
const PESSOAS_PROJECAO = [...new Set([...PESSOAS_EXEMPLO.map((p) => p.nome), ...PROJECOES_EXEMPLO.map((x) => x.pessoa).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const projecoes: DefCadastro = {
  id: 'projecoes', titulo: 'Projeções Fluxo de Caixa', tituloFicha: 'Lançamento de Projeções', singular: 'projeção', feminino: true, elevor: 'FN_Projecoes',
  aviso: AVISO('as projeções são as de exemplo do Fluxo de Caixa'), negrito: true, consulta: '/erp/financeiro/projecoes',
  ajuda: 'Valores previstos que ainda não são título (ex.: folha, impostos do mês). Entram no Fluxo de Caixa; "Gerar Títulos" transforma em título.',
  pesquisa: null,
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Cliente', valor: v('Cliente') }, { rotulo: 'Número', valor: v('Número') },
    { rotulo: 'Seq.', valor: v('Seq.') }, { rotulo: 'Data', valor: v('Período') }, { rotulo: 'Conta', valor: v('Conta') }, { rotulo: 'Valor', valor: v('Valor'), num: true }],
  campos: [
    rd('Tipo', ['Pagar', 'Receber']), op('Empresa', EMPRESAS.map((e) => e.nome), 'cheio'), op('Cliente', PESSOAS_PROJECAO, 'cheio'),
    t('Número', 'medio'), t('Seq.', 'curto', { tipo: 'numero', junto: true }), { rotulo: 'Período', tipo: 'data' }, { rotulo: 'Valor', tipo: 'moeda', junto: true },
    op('Conta', PLANOS_PROJECAO, 'cheio'), op('Centro de Custo', CENTROS_CUSTO, 'cheio'), t('Histórico', 'cheio'), ATIVO,
  ],
  novo: { Tipo: 'Pagar', Ativo: 'Sim' },
  registros: PROJECOES_EXEMPLO.map((x) => reg(x.id, {
    Tipo: x.tipo === 'P' ? 'Pagar' : 'Receber', Empresa: EMPRESAS.find((e) => e.id === x.empresa)?.nome ?? '', Cliente: x.pessoa, Número: x.numero,
    'Seq.': x.sequencia === null ? '' : String(x.sequencia), Período: x.vencimento, Valor: String(x.valor), Conta: x.plano, 'Centro de Custo': x.centro,
    Histórico: x.descricao, Ativo: 'Sim',
  })),
  ordem: (a, b) => a.valores.Período.localeCompare(b.valores.Período) || Number(a.id) - Number(b.id),
  obrigatorios: ['Tipo', 'Empresa', 'Período', 'Valor', 'Histórico'], tamanhos: { Número: 20, Histórico: 120 }, faixas: { 'Seq.': [1, 999], Valor: [0.01] },
  acoes: [{
    rotulo: 'Gerar Títulos', esconder: (r) => Boolean(PROJECOES_EXEMPLO.find((x) => x.id === r.id)?.efetivada),
    aviso: 'Demonstração: nada foi gravado. No ERP, pergunta "Gerar o título a pagar/receber desta projeção? Ela sai do fluxo de caixa como projeção e entra como título." e abre o título gerado.',
  }],
};

export const CADASTROS_SIMPLES: DefCadastro[] = [gruposProdutos, unidades, marcas, naturezasOperacao, aliquotas, cidades, motivos, mensagens, statusPedido, tabelasPreco, fasesObra, vendedores, statusProducaoDef, orcamento, regrasConciliacao, regrasIgnorar, projecoes];
export const cadastroSimples = (id: string | undefined) => CADASTROS_SIMPLES.find((d) => d.id === id) ?? null;
