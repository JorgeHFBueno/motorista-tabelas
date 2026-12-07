import { cols, type Campo, type Item } from '../camposFicha';
import { EMPRESAS, MOTIVOS_ACERTO, TABELAS_PRECO } from '../estoques/estoquesExemplo';
import { BANCOS, CENTROS_CUSTO } from '../financeiro/titulosExemplo';
import { REGRAS_IGNORAR, REGRAS_LANCAMENTO } from '../financeiro/conciliacaoExemplo';
import { CONTAS_BANCO, HISTORICOS_PADRAO, PLANOS_PROJECAO, PROJECOES_EXEMPLO } from '../financeiro/fluxoExemplo';
import { ORCAMENTO_EXEMPLO } from '../financeiro/orcamentoExemplo';
import { PLANO_CONTAS_EXEMPLO } from '../financeiro/planoContasExemplo';
import { SITUACOES_TITULO_EXEMPLO } from '../financeiro/situacoesTituloExemplo';
import { rotuloTipoDocumento, TIPOS_DOCUMENTO_EXEMPLO } from '../financeiro/tiposDocumentoExemplo';
import { NATUREZAS } from '../notas/notasExemplo';
import { PESSOAS_EXEMPLO, UFS } from '../pessoas/pessoasExemplo';
import { MARCAS_STATUS, STATUS_PEDIDO } from '../pedidos/pedidosExemplo';
import { STATUS_PRODUCAO } from '../producao/producaoExemplo';
import type { DefCadastro, Registro, Valores } from './cadastroSimples';

// As definições dos cadastros simples do ERP em demonstração (2026-11-30), copiadas dos cadastros do ERP do Samuel (server/src/erp/
// cadastros/gerais.ts e fiscal.ts) e dos mapas do Elevor: Grupos de Produtos, Embalagens, Unidades (Cadastros > Produtos),
// Naturezas de Operação e Alíquotas Interestaduais (Cadastros > Fiscal), Cidades, Máquinas (Cadastros > Produção), Motivos e
// Mensagens. Os dados de exemplo saem do que as outras telas já usam (grupos e unidades dos produtos, cidades dos clientes,
// naturezas das notas, motivos dos acertos). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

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
function caminhosDosGrupos(itens: Array<Record<string, string>>): Map<string, string> {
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
  aviso: 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.',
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

// ---------------- Embalagens ----------------
const embalagens: DefCadastro = {
  id: 'embalagens', titulo: 'Cadastro de Embalagens', tituloFicha: 'Cadastro de Embalagens', singular: 'embalagem', feminino: true, elevor: 'CD_Embalagens',
  aviso: AVISO('as embalagens são exemplos'), pesquisa: null,
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true },
    { rotulo: 'Quantidade (Kg)', valor: v('Quantidade (Kg)'), num: true }, { rotulo: 'Ativo', valor: (r) => (r.valores.Ativo ? 'Sim' : 'Não') }],
  campos: [ATIVO, t('Descrição', 250), t('Quantidade (Kg)', 250)],
  novo: { Ativo: 'Sim' },
  registros: [reg(1, { Descrição: 'SACO 50 KG', 'Quantidade (Kg)': '50', Ativo: 'Sim' }), reg(2, { Descrição: 'SACO 25 KG', 'Quantidade (Kg)': '25', Ativo: 'Sim' }),
    reg(3, { Descrição: 'BIG BAG 1 T', 'Quantidade (Kg)': '1.000', Ativo: 'Sim' }), reg(4, { Descrição: 'TAMBOR 200 L', 'Quantidade (Kg)': '180', Ativo: '' })],
  ordem: porId, obrigatorios: ['Descrição'], tamanhos: { Descrição: 60 }, faixas: { 'Quantidade (Kg)': [0, 1e9] },
};

// ---------------- Unidades ----------------
// Dados reais desde 2026-12-07 (limpeza de 360 para erp): erp-catalogos/unidades, da ficha de limpeza aprovada pelo responsável.
const unidades: DefCadastro = {
  id: 'unidades', titulo: 'Unidades', tituloFicha: 'Cadastro de Unidades', singular: 'unidade', feminino: true,
  aviso: 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.',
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
  aviso: 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.',
  ajuda: 'O produto guarda o nome da marca: depois de gravado, o nome não muda. Excluir marca virá com Produtos no ERP, para conferir o uso.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição'] },
  colunas: [{ rotulo: 'Descrição', valor: v('Descrição'), link: true }],
  campos: [t('Descrição', 'cheio')],
  novo: {}, registros: [],
  ordem: porTexto('Descrição'), obrigatorios: ['Descrição'], tamanhos: { Descrição: 80 },
  real: { catalogo: 'marcas', chave: 'Descrição', campos: { Descrição: 'descricao' } },
};

// ---------------- Naturezas de Operação ----------------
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
const PRESENCA = lista([['0', 'Não se Aplica (NF Complementar ou Ajuste)'], ['1', 'Operação presencial'], ['2', 'Operação não presencial, pela Internet'],
  ['3', 'Operação não presencial, Teleatendimento'], ['4', 'NFCe - Operação com entrega a domicílio'], ['5', 'Operação presencial, fora do estabelecimento'],
  ['9', 'Operação não presencial, outros']]);
const ESTOQUE = ['Não Atualiza', 'Soma', 'Diminui'];
const VALORES_CONTABEIS = ['Valor Total Nota', 'Valor Produtos', 'Valor Produtos (Líquido)', 'Valor Produtos (Custo Médio)', 'Valor Desconto', 'Valor Frete', 'Valor Despesa',
  'Valor Despesa Importação', 'Valor Abatimento', 'Valor ICMS', 'Valor ICMS ST', 'Valor IPI', 'Valor Acréscimo', 'Valor Serviço', 'Valor IRRF/IRRF Retido',
  'Valor INSS/INSS Retido', 'Valor ISS', 'Valor ISSQN Retido', 'Valor Pis', 'Valor Cofins', 'Valor CSLL Retido', 'Valor PIS Retido', 'Valor COFINS Retido',
  'Base de Cálculo ISSQN', 'Valor Outras Deduções NFSe', 'Valor Diferencial Aliquota UF Origem', 'Valor Diferencial Aliquota UF Destino', 'Valor Dif. Alíquota',
  'Valor FCP ICMS', 'Valor FCP ICMS ST', 'Valor FCP Difal', 'Valor Seguro', 'Valor ICMS ST Retido', 'Valor ICMS Substituto', 'Valor Imposto Importação (II)'];
const caixas = (rotulos: string[], secao?: string) => rotulos.map((r, i) => cx(r, i === 0 ? (secao ? { secao } : {}) : { junto: true }));
const NAT_FISCAIS: Item[] = [
  t('CFOP', 'curto', { secao: 'CFOPs (Dentro Estado / Fora Estado)' }), t('CFOP fora do estado', 'curto', { anexo: '' }),
  t('CFOP Serviços', 'curto'), t('CFOP serviços fora', 'curto', { anexo: '' }), t('CFOP ST', 'curto'), t('CFOP ST fora', 'curto', { anexo: '' }),
  op('CST Dentro do Estado', CST_ICMS, 'cheio', { secao: 'Classificação Fiscal' }), op('CST Fora do Estado', CST_ICMS, 'cheio'),
  op('CSOSN Dentro do Estado', CSOSN, 'cheio'), op('CSOSN Fora do Estado', CSOSN, 'cheio'), op('CST IPI', CST_IPI, 'cheio'),
  t('Código Enquadramento IPI', 'curto'), op('Considerar IPI', ['Segue Cadastro da Empresa', 'Sim', 'Não'], 'cheio'),
  op('Finalidade NFe', ['NFe Normal', 'NFe Complementar', 'NFe de Ajuste', 'NFe de Devolução/Retorno'], 'cheio'), op('Indicador Presença', PRESENCA, 'cheio'),
  t('Série', 'curto'), t('Espécie', 'medio', { junto: true }),
  t('CST CBS/IBS', 'curto', { secao: 'Reforma Tributária' }), t('Classificação Tributária CBS/IBS', 'medio', { junto: true }),
  op('Tipo de operação com o ente governamental', ['Nenhum', 'Fornecimento', 'Recebimento do pagamento, conforme fato gerador do IBS/CBS definido no Art. 10 § 2º'], 'medio'),
  ...caixas(['Emite Nota Fiscal', 'Incluir IPI Base ICMS NFE', 'Emite NFSe', 'Atualiza Base Fiscal', 'Atualiza Valor Contábil', 'Nota Complementar (ICMS/ST/IPI)',
    'Importar ICMS ST como Despesas Acessórias - NF Origem', 'Calcular Redução de Impostos', 'Não Calcula IPI', 'Informar Impostos Manualmente',
    'Calcular Fundo de Reforma - RS', 'Transferência de Mercadorias Tributada'], 'Operações'),
  t('Mensagem', 'cheio'), t('Observação', 'cheio'), { rotulo: 'Mensagem Nota Fiscal', tipo: 'longo' }, ATIVO,
];
const NAT_FINANCEIRO: Item[] = [
  ...caixas(['Permite Dinheiro', 'Permite a Prazo', 'Permite Boleto', 'Permite Cheques', 'Permite Cartão', 'Permite Créditos/Adiant.', 'Permite Devolução'], 'Formas de Pagamento'),
  op('Tipo Doc. Receber', TIPOS_DOCUMENTO_EXEMPLO.filter((d) => d.tipo === 'R').map(rotuloTipoDocumento), 'medio', { secao: 'Outras Configurações' }),
  op('Tipo Doc. Pagar', TIPOS_DOCUMENTO_EXEMPLO.filter((d) => d.tipo === 'P').map(rotuloTipoDocumento)),
  op('Situação de Títulos', SITUACOES_TITULO_EXEMPLO.map((s) => s.descricao)), op('Banco Padrão', BANCOS),
  op('Plano de Contas', PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`), 'medio', { junto: true }),
  op('Histórico Padrão', HISTORICOS_PADRAO), pc('Desconto Pontualidade (%)', { junto: true }), pc('Desconto(%)'), cx('Baixa Título Manual (Devolução)', { junto: true }),
];
const NAT_ESTOQUES: Item[] = [
  op('Próprio', ESTOQUE, 'curto', { secao: 'Tipos de Estoques' }), op('Fábrica', ESTOQUE, 'curto', { junto: true }), op('Retirado', ESTOQUE, 'curto'),
  cx('Movimenta Estoque de Terceiros por Cliente Canal'), cx('Baixar Estoque Componentes', { junto: true }),
  ...caixas(['Atualizar Custo e Custo Médio', 'Atualizar Custo Reposição no Cadastro do Produto', 'Gravar o Custo Reposição do Produto no Custo Médio da Nota',
    'Não Gravar os Custos na Nota Fiscal', 'Considerar ST Retido para o Cálculo do Custo'], 'Custos'),
];
const NAT_PARAMETROS: Item[] = [
  ...caixas(['Venda de Mercadorias', 'Compra de Mercadorias', 'Venda Entrega Futura', 'Devolução de Mercadoria (Compra/Venda)', 'Remessa Entrega Futura', 'Compra Entrega Futura',
    'Remessa Compra Futura', 'Devolução Remessa Compra/Venda Entrega Futura', 'Devolução Compra/Venda Entrega Futura', 'Prestação de Serviços', 'Aquisição de Serviços',
    'Bonificação / Doação ou Brinde', 'Transferência de Mercadorias', 'Consumo Próprio', 'Exportação', 'Compra de Imobilizado', 'Complemento de Preço'], 'Tipo da Operação'),
  ...caixas(['Emite Ordem de Entrega', 'Emite Comprovante de Venda (PDF80mm)', 'Emite Autorização Desconto Folha', 'Emite Duplicata', 'Emite Nota Promissória', 'Emite Carnê',
    'Emite Etiquetas', 'Não Imprimir Referência na Danfe', 'Transmitir Itens na NFe com quantidade zero', 'Não Imprimir Valor Aprox. dos Tributos (IBPT)'], 'Impressões'),
  op('Emite Listagem Conferência', ['Não Emite', 'PDF', '80MM'], 'curto'), cx('Emite Documentos Auxiliares', { junto: true }),
  ...caixas(['Obrigar Veículo', 'Obrigar Pedido', 'Obrigar Transportador na Nota Fiscal', 'Não Validar Estoque Disponível', 'Não Validar Limite de Crédito',
    'Não Controlar Preço Mínimo', 'Forçar Validação de Cliente Devedor', 'Solicita Senha de Liberação', 'Não bloquear venda com Quantidade Diferente da Embalagem',
    'Controlar Contra Notas', 'Utilizar Controle de Entrega NF.', 'Atualiza Flex'], 'Validações'),
  ...caixas(['Solicitar Nota de Origem', 'Finaliza Ordem de Serviço', 'Permite Adicionar Produto Sem Valor NF/OS.', 'Utilizar Produto Transferência',
    'Listar no Lançamento de Pedidos / Ordens Serviços', 'Somar na Quantidade do Saldo do Pedido', 'Solicitar agendamento de tarefa', 'Solicitar Cliente Destino Financeiro',
    'Não Atualiza Pré-Venda', 'Não Atualiza Pedido', 'Considerar em Movimentações no Auxiliar de Compras', 'Atualiza Preços'], 'Adicionais'),
  op('Comissão Representante', ['Não Atualiza', 'Soma Comissão', 'Diminui Comissão']),
];
const NAT_OUTROS: Item[] = [
  op('Natureza Transferência', NATUREZAS.map((n) => `${n.codigo} - ${n.descricao}`), 'medio', { secao: 'Transferência Automática' }),
  op('Empresa Transferência', EMPRESAS.map((e) => e.nome), 'medio', { junto: true }),
  op('Cliente Transferência', [...PESSOAS_EXEMPLO].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => p.nome)),
  rd('Intermediação', ['Operação sem intermediador', 'Operação em site ou plataforma de terceiros'], { secao: 'Detalhes de Intermediação' }),
  ...caixas(['Natureza de Operação Desativada (Novos Lançamentos)', 'Enviar SMS/Whatsapp', 'Natureza de Operação Desativada (Relatórios)', 'Não Enviar Email'], 'Outras Configurações'),
  { lista: 'Centros de Custo', colunas: [{ rotulo: 'Centro de Custo', opcoes: CENTROS_CUSTO }] },
  t('Agrupamento'), t('Tabela Preço padrão', 'medio', { junto: true, desabilitado: true, ajuda: 'As tabelas de preço ainda não estão no ERP (campo só leitura).' }),
  t('Bloquear Vendas Abaixo da Tabela Mínima', 'medio', { desabilitado: true, ajuda: 'As tabelas de preço ainda não estão no ERP (campo só leitura).' }),
  t('Código do Acumulador'),
  op('Tipo Frete', ['Contratação do Frete por conta do Remetente (CIF)', 'Contratação do Frete por conta do Destinatário (FOB)', 'Contratação do Frete por conta de Terceiros',
    'Transporte Próprio por conta do Remetente', 'Transporte Próprio por conta do Destinatário', 'Sem Ocorrência de Transporte'], 'medio', { junto: true }),
  cx('Exige Documentos Obrigatórios Cliente'),
];
const NAT_CONTABILIDADE: Item[] = [
  cx('Não Integrar Contabilidade'),
  { lista: 'Integração contábil', colunas: [{ rotulo: 'Valor', opcoes: VALORES_CONTABEIS }, ...cols('Débito', 'Crédito', 'Histórico')] },
  cx('Considerar Valor Total Bruto ao integrar via Plano de Contas da Nota'),
];
const NAT_NFSE: Item[] = [
  ...caixas(['Calcular ISSQN', 'Reter Pis/Cofins', 'Reter CSLL', 'Reter IRRF', 'Reter INSS', 'Não Considerar Deduções na Base de Cálculo de INSS',
    'Não Considerar Deduções na Base de Cálculo do IRRF', 'Não Considerar Deduções na Base de Cálculo do CSLL', 'Não Considerar Deduções na Base de Cálculo do ISSQN',
    'Não Enviar Deduções XML/NFSE', 'Solicitar Dados da Obra', 'Solicitar Dados do Imóvel']),
  pc('Base de Cálculo de INSS'), pc('% Dedução', { junto: true }),
  op('Finalidade NFSe', ['Regular', 'Crédito', 'Débito'], 'curto'), t('Indicador de Operação NFSe', 'curto', { junto: true }),
  t('Natureza Operação Dentro Município', 'curto', { secao: 'Dentro Município' }), t('Descrição Natureza Operação Dentro Município', 'medio', { junto: true }),
  t('Natureza Operação Fora Município', 'curto', { secao: 'Fora Município' }), t('Descrição Natureza Operação Fora Município', 'medio', { junto: true }),
  op('Tipo de operação', ['0 - Nenhum', '1 - Fornecimento com pagamento posterior', '2 - Recebimento do pagamento com fornecimento já realizado',
    '3 - Fornecimento com pagamento já realizado', '4 - Recebimento do pagamento com fornecimento posterior', '5 - Fornecimento e recebimento do pagamento concomitantes'],
  'medio', { secao: 'Reforma Tributária' }),
];
/** CFOP fora do estado: o mesmo, trocando o primeiro dígito (1→2 na entrada, 5→6 na saída). */
const cfopFora = (cfop: string) => ({ 1: '2', 5: '6' } as Record<string, string>)[cfop[0]] + cfop.slice(1);
const naturezasOperacao: DefCadastro = {
  id: 'naturezas-operacao', titulo: 'Consulta de Naturezas de Operação', tituloFicha: 'Cadastro de Naturezas de Operação', singular: 'natureza de operação', feminino: true,
  elevor: 'CD_NaturezaOperacao', negrito: true, aviso: AVISO('as naturezas são as das notas de exemplo'),
  ajuda: 'Define o efeito da nota: entrada ou saída, CFOP, se mexe no estoque e se gera título no financeiro.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição', 'CFOP', 'CFOP fora do estado'] },
  filtros: [{ rotulo: 'Tipo', campo: 'Tipo', tipo: 'radio', opcoes: [...TODOS, { valor: 'Entrada', rotulo: 'Entrada' }, { valor: 'Saída', rotulo: 'Saída' }] }],
  situacao: { padrao: '' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Tipo', valor: v('Tipo') },
    { rotulo: 'Estoque', valor: v('Próprio') }, { rotulo: 'CFOP Dentro', valor: v('CFOP') }, { rotulo: 'CFOP Fora', valor: v('CFOP fora do estado') },
    { rotulo: 'CST', valor: (r) => (r.valores['CST Dentro do Estado'] ?? '').split(' - ')[0] }],
  topo: [rd('Tipo', ['Entrada', 'Saída']), t('Descrição', 'cheio')],
  abas: [['Fiscais', NAT_FISCAIS], ['Financeiro', NAT_FINANCEIRO], ['Estoques/Custos', NAT_ESTOQUES], ['Parâmetros', NAT_PARAMETROS], ['Outros', NAT_OUTROS],
    ['Contabilidade', NAT_CONTABILIDADE], ['NFSe', NAT_NFSE]],
  novo: { Tipo: 'Saída', 'Considerar IPI': 'Segue Cadastro da Empresa', 'Tipo de operação com o ente governamental': 'Nenhum', Intermediação: 'Operação sem intermediador', Ativo: 'Sim' },
  registros: NATUREZAS.map((n) => reg(n.codigo, {
    Tipo: n.tipo === 'E' ? 'Entrada' : 'Saída', Descrição: n.descricao, CFOP: n.cfop, 'CFOP fora do estado': cfopFora(n.cfop),
    'Considerar IPI': 'Segue Cadastro da Empresa', 'Tipo de operação com o ente governamental': 'Nenhum', Intermediação: 'Operação sem intermediador', Ativo: 'Sim',
    Próprio: n.compra ? 'Soma' : n.tipo === 'S' ? 'Diminui' : 'Não Atualiza',
    ...(n.tipo === 'S' ? { 'Emite Nota Fiscal': 'Sim' } : {}), ...(n.venda ? { 'Venda de Mercadorias': 'Sim', 'Permite Boleto': 'Sim', 'Permite a Prazo': 'Sim' } : {}),
    ...(n.compra ? { 'Compra de Mercadorias': 'Sim', 'Atualizar Custo e Custo Médio': 'Sim' } : {}),
  })),
  ordem: porId, obrigatorios: ['Tipo', 'Descrição'], tamanhos: { Descrição: 120, CFOP: 5, 'CFOP fora do estado': 5, Série: 3 },
  faixas: { 'Desconto Pontualidade (%)': [0, 100], 'Desconto(%)': [0, 100], 'Base de Cálculo de INSS': [0, 100], '% Dedução': [0, 100] },
};

// ---------------- Alíquotas Interestaduais ----------------
const aliquota = (id: number, origem: string, destino: string, regiao: string, interna: string, pf: string, pj: string): Registro =>
  reg(id, { 'Estado Origem': origem, 'Estado Destino': destino, Região: regiao, 'Aliquota Interna': interna, 'Aliquota Pessoa Física': pf, 'Aliquota Pessoa Jurídica': pj });
const aliquotas: DefCadastro = {
  id: 'aliquotas-interestaduais', titulo: 'Aliquotas Interestaduais', tituloFicha: 'Consulta de Alíquotas', singular: 'alíquota', feminino: true, elevor: 'CD_ProdutosICMFora',
  aviso: AVISO('as alíquotas são exemplos (confira as vigentes antes de usar)'), pesquisa: null,
  colunas: [{ rotulo: 'Origem', valor: v('Estado Origem'), link: true }, { rotulo: 'Destino', valor: v('Estado Destino'), link: true },
    { rotulo: 'Aliq. Pessoa Física', valor: v('Aliquota Pessoa Física'), num: true }, { rotulo: 'Aliq. Pessoa Jurídica', valor: v('Aliquota Pessoa Jurídica'), num: true },
    { rotulo: 'Aliq. Interna', valor: v('Aliquota Interna'), num: true }, { rotulo: 'Regiao', valor: v('Região') }],
  campos: [op('Estado Origem', UFS, 'curto'), op('Estado Destino', UFS, 'curto'), pc('Aliquota Interna'), rd('Região', ['Sul/Sudeste', 'Norte/Nordeste'], { junto: true }),
    pc('Aliquota Pessoa Física'), cx('Conveniado Substituição Tributária', { junto: true }), pc('Aliquota Pessoa Jurídica'),
    pc('Clientes não Contribuinte ICMS', { secao: 'Aliquota Produtos Importados:' }), pc('Clientes Contribuinte ICMS', { junto: true }),
    pc('Alíquota IBS (%)', { secao: 'Reforma Tributária:' })],
  novo: {},
  registros: [aliquota(1, 'RS', 'RS', 'Sul/Sudeste', '17', '17', '17'), aliquota(2, 'RS', 'SC', 'Sul/Sudeste', '17', '17', '12'),
    aliquota(3, 'RS', 'PR', 'Sul/Sudeste', '19,5', '19,5', '12'), aliquota(4, 'RS', 'BA', 'Norte/Nordeste', '20,5', '20,5', '7')],
  ordem: (a, b) => porTexto('Estado Origem')(a, b) || porTexto('Estado Destino')(a, b), obrigatorios: ['Estado Origem', 'Estado Destino'],
  faixas: Object.fromEntries(['Aliquota Interna', 'Aliquota Pessoa Física', 'Aliquota Pessoa Jurídica', 'Clientes não Contribuinte ICMS', 'Clientes Contribuinte ICMS',
    'Alíquota IBS (%)'].map((c) => [c, [0, 100] as [number, number]])),
};

// ---------------- Cidades ----------------
const CIDADES = [...new Map(PESSOAS_EXEMPLO.filter((p) => p.cidade).map((p) => [`${p.cidade}-${p.uf}`, p])).values()]
  .sort((a, b) => a.cidade.localeCompare(b.cidade, 'pt-BR'));
const cidades: DefCadastro = {
  id: 'cidades', titulo: 'Consulta de Cidades', tituloFicha: 'Cadastro de Cidades', singular: 'cidade', feminino: true, elevor: 'CD_Cidades', negrito: true,
  aviso: AVISO('as cidades são as dos clientes e fornecedores de exemplo'), pesquisa: null, filtroCodigo: true, emLinha: true,
  filtros: [{ rotulo: 'Descrição', campo: 'Descrição', tipo: 'texto', largura: 178 }, { rotulo: 'Estado', campo: 'Estado', tipo: 'opcoes', opcoes: UFS.map((u) => ({ valor: u, rotulo: u })), largura: 80 },
    { rotulo: 'CEP', campo: 'CEP', tipo: 'texto', largura: 110 }],
  colunas: [{ rotulo: 'Cod', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Estado', valor: v('Estado') },
    { rotulo: 'CEP', valor: v('CEP') }],
  campos: [t('Descrição', 'cheio'), op('Estado', UFS, 'medio'), t('CEP', 'medio', { junto: true }), pc('Alíquota ISSQN'), cx('Enviar Alíquota ISSQN', { junto: true }),
    t('Código TOM', 'cheio'), t('Código IBGE', 'medio', { secao: 'Relação com o IBGE' }), pc('Alíquota IBS (%)', { secao: 'Reforma Tributária' })],
  novo: {}, registros: CIDADES.map((p, i) => reg(i + 1, { Descrição: p.cidade, Estado: p.uf, CEP: p.cep })),
  ordem: porId, obrigatorios: ['Descrição', 'Estado'], tamanhos: { Descrição: 80, CEP: 9, 'Código TOM': 10 },
  faixas: { 'Alíquota ISSQN': [0, 10], 'Alíquota IBS (%)': [0, 100], 'Código IBGE': [0, 9999999] },
};

// ---------------- Máquinas ----------------
const maquinas: DefCadastro = {
  id: 'maquinas', titulo: 'Consulta de Máquinas', tituloFicha: 'Cadastro de Máquinas', singular: 'máquina', feminino: true, elevor: 'CL_maquinas',
  aviso: AVISO('as máquinas são exemplos'), pesquisa: null, filtroCodigo: true, emLinha: true,
  filtros: [{ rotulo: 'Descrição', campo: 'Descrição', tipo: 'texto', largura: 178 }],
  colunas: [{ rotulo: 'Cod', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }],
  campos: [t('Descrição'), ATIVO], novo: { Ativo: 'Sim' },
  registros: ['PONTE ROLANTE 1', 'PONTE ROLANTE 2', 'CAMINHÃO MUNCK', 'BETONEIRA 1', 'VIBRADOR DE IMERSÃO'].map((d, i) => reg(i + 1, { Descrição: d, Ativo: i === 4 ? '' : 'Sim' })),
  ordem: porId, obrigatorios: ['Descrição'], tamanhos: { Descrição: 80 },
};

// ---------------- Motivos ----------------
const TIPOS_MOTIVO = ['Cancelamento Pedido', 'Acerto de Estoque', 'Cancelamento Nota Fiscal', 'Cancelamento Produção', 'Contrato', 'Outros'];
const motivos: DefCadastro = {
  id: 'motivos', titulo: 'Cadastro de Motivos', tituloFicha: 'Cadastro de Motivos', singular: 'motivo', elevor: 'CD_Motivos',
  aviso: AVISO('os motivos de acerto são os do Acerto de Estoque de exemplo'), pesquisa: null,
  colunas: [{ rotulo: 'Descrição', valor: v('Descrição'), link: true }, { rotulo: 'Tipo', valor: v('Tipo') }],
  campos: [t('Descrição', 'cheio'), op('Tipo', TIPOS_MOTIVO), ATIVO], novo: { Tipo: 'Acerto de Estoque', Ativo: 'Sim' },
  registros: [...MOTIVOS_ACERTO.map((m) => ({ Descrição: m, Tipo: 'Acerto de Estoque' })), { Descrição: 'Cliente desistiu da compra', Tipo: 'Cancelamento Pedido' },
    { Descrição: 'Nota emitida com dados errados', Tipo: 'Cancelamento Nota Fiscal' }].map((x, i) => reg(i + 1, { ...x, Ativo: 'Sim' })),
  ordem: (a, b) => TIPOS_MOTIVO.indexOf(a.valores.Tipo) - TIPOS_MOTIVO.indexOf(b.valores.Tipo) || porTexto('Descrição')(a, b),
  obrigatorios: ['Descrição', 'Tipo'], tamanhos: { Descrição: 120 },
};

// ---------------- Mensagens ----------------
const mensagens: DefCadastro = {
  id: 'mensagens', titulo: 'Cadastro de Mensagens', tituloFicha: 'Cadastro de Mensagens', singular: 'mensagem', feminino: true, elevor: 'CD_MensagensDocumentos',
  aviso: AVISO('as mensagens são exemplos'), ajuda: 'Textos prontos para a observação das notas fiscais.', pesquisa: null,
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: (r) => (r.valores.Descrição ?? '').slice(0, 80), link: true },
    { rotulo: 'Finalidade', valor: v('Finalidade') }],
  campos: [{ rotulo: 'Descrição', tipo: 'longo' }, op('Finalidade', ['Emissão de Nota Fiscal', 'Configurações Fiscais']), ATIVO],
  novo: { Finalidade: 'Emissão de Nota Fiscal', Ativo: 'Sim' },
  registros: [reg(1, { Descrição: 'Peças pré-fabricadas conforme projeto aprovado pelo cliente.', Finalidade: 'Emissão de Nota Fiscal', Ativo: 'Sim' }),
    reg(2, { Descrição: 'Entrega na obra conforme a programação da expedição. Conferir as peças na descarga.', Finalidade: 'Emissão de Nota Fiscal', Ativo: 'Sim' })],
  ordem: (a, b) => Number(b.id) - Number(a.id), obrigatorios: ['Descrição', 'Finalidade'], tamanhos: { Descrição: 2000 },
};

// ---------------- Tabelas de Preços (2026-12-02) ----------------
// O tabelas_preco do ERP do Samuel (cadastros/comercial.ts; CD_ProdutosPrecosTipos do Elevor), com as tabelas de preço de exemplo dos
// produtos (o preço de cada produto é o custo mais o percentual da tabela, lançado na aba Preços do Cadastro de Produtos).
const PRECO_BASE = ['Preço Venda', '[Custo]', '[Custo Médio]', '[Custo Reposição]'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const tabelasPreco: DefCadastro = {
  id: 'tabelas-preco', titulo: 'Tabelas de Preços', tituloFicha: 'Tabelas de Preços', singular: 'tabela de preço', feminino: true, elevor: 'CD_ProdutosPrecosTipos', negrito: true,
  aviso: AVISO('as tabelas são as dos preços dos produtos de exemplo'), ajuda: 'O preço de cada produto em cada tabela é lançado na aba Preços do Cadastro de Produtos.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Descrição'], largura: 817 }, situacao: { padrao: '' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Descrição', valor: v('Descrição'), link: true }],
  campos: [
    cx('Ativo'), t('Descrição', 'cheio'), op('Empresa', EMPRESAS.map((e) => e.nome), 'cheio'), rd('Origem', ['Custo', 'Custo Médio']),
    pc('Percentual'), pc('Desconto Máximo (%)', { junto: true }),
    t('Prazo Máx. (Dias)', 'curto', { tipo: 'numero' }), t('Prazo Máx. (Data)', 'curto', { tipo: 'data', junto: true }),
    op('Preço Mínimo', PRECO_BASE, 200), op('Preço Máximo', PRECO_BASE, 200, { junto: true }), op('Mês Referência', MESES, 200),
    cx('Tabela Exclusiva para Clientes Vinculados - APP'), cx('Utilizar Preço Corrigido', { junto: true }),
  ],
  novo: { Ativo: 'Sim' },
  registros: TABELAS_PRECO.map((tb) => reg(tb.codigo, { Ativo: 'Sim', Descrição: tb.descricao, Origem: 'Custo', Percentual: String(tb.percentual) })),
  ordem: porId, obrigatorios: ['Descrição'], tamanhos: { Descrição: 60 },
  faixas: { Percentual: [-100], 'Desconto Máximo (%)': [0, 100], 'Prazo Máx. (Dias)': [0, 3650] },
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
// projecoes (a ficha Lançamento de Projeções; a consulta é a tela própria /erp/financeiro/projecoes).
const CONTAS_CONC = CONTAS_BANCO.map((c) => c.conta);
const PLANOS_ANALITICOS = PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`);
const VALE_PARA = ['Entradas e saídas', 'Só entradas', 'Só saídas'];
const regrasConciliacao: DefCadastro = {
  id: 'regras-conciliacao', titulo: 'Regras de Lançamento Automático', tituloFicha: 'Regras de Lançamento Automático', singular: 'regra', feminino: true,
  elevor: 'FN_ConciliacaoBancaria (Configurações para Lançamentos Automáticos)', aviso: AVISO('as regras são as da Conciliação Bancária de exemplo'),
  ajuda: 'Linha do extrato cujo histórico contém o texto vira lançamento com este plano de contas e já fica conciliada. Use só para tarifa, rendimento e IOF — nunca para título.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Texto do histórico (contém)', 'Histórico do lançamento'] }, situacao: { padrao: 'sim' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Texto do histórico (contém)', valor: v('Texto do histórico (contém)'), link: true },
    { rotulo: 'Conta', valor: v('Conta') }, { rotulo: 'Vale para', valor: v('Vale para') }, { rotulo: 'Plano de contas', valor: v('Plano de contas') }],
  campos: [
    t('Texto do histórico (contém)', 'cheio', { ajuda: 'ex.: TARIFA PACOTE' }), op('Conta', CONTAS_CONC, 'cheio', { ajuda: 'vazio = todas as contas' }),
    op('Vale para', VALE_PARA, 'medio'), op('Plano de contas', PLANOS_ANALITICOS, 'cheio'), op('Centro de custo', CENTROS_CUSTO, 'medio'),
    t('Histórico do lançamento', 'cheio', { ajuda: 'vazio = o histórico do extrato' }), t('Documento', 'medio', { ajuda: 'vazio = qualquer documento' }),
    { rotulo: 'Data', tipo: 'data', ajuda: 'vazio = qualquer dia' }, { rotulo: 'Valor', tipo: 'moeda', ajuda: 'vazio = qualquer valor (vale para entrada e saída do mesmo valor)' }, ATIVO,
  ],
  novo: { 'Vale para': VALE_PARA[0], Ativo: 'Sim' },
  registros: REGRAS_LANCAMENTO.map((r) => reg(r.id, {
    'Texto do histórico (contém)': r.texto, 'Vale para': VALE_PARA[0], 'Plano de contas': r.plano, 'Centro de custo': r.centro, 'Histórico do lançamento': r.historico,
    Documento: r.documento, Ativo: 'Sim',
  })),
  ordem: porTexto('Texto do histórico (contém)'), obrigatorios: ['Texto do histórico (contém)', 'Vale para', 'Plano de contas'],
  tamanhos: { 'Texto do histórico (contém)': 80, 'Histórico do lançamento': 200, Documento: 40 },
};
const regrasIgnorar: DefCadastro = {
  id: 'regras-conciliacao-ignorar', titulo: 'Ignorar Lançamentos Automáticos', tituloFicha: 'Ignorar Lançamentos Automáticos', singular: 'regra', feminino: true,
  elevor: 'FN_ConciliacaoBancaria (Ignorar Lançamentos Automáticos)', aviso: AVISO('as regras são as da Conciliação Bancária de exemplo'),
  ajuda: 'Linha do extrato que casa com tudo o que for preenchido aqui não vira lançamento pelas regras de lançamento automático.',
  pesquisa: { rotulo: 'Pesquisa:', campos: ['Histórico (contém)', 'Documento'] }, situacao: { padrao: 'sim' },
  colunas: [{ rotulo: 'Código', valor: codigo, num: true, link: true }, { rotulo: 'Conta', valor: v('Conta') }, { rotulo: 'Documento', valor: v('Documento') },
    { rotulo: 'Data', valor: (r) => (r.valores.Data ? r.valores.Data.split('-').reverse().join('/') : '') }, { rotulo: 'Valor', valor: v('Valor'), num: true },
    { rotulo: 'Histórico (contém)', valor: v('Histórico (contém)'), link: true }],
  campos: [
    op('Conta', CONTAS_CONC, 'cheio', { ajuda: 'vazio = todas as contas' }), t('Documento', 'medio'), { rotulo: 'Data', tipo: 'data' }, { rotulo: 'Valor', tipo: 'moeda' },
    t('Histórico (contém)', 'cheio', { ajuda: 'ex.: APLICACAO AUTOMATICA' }), ATIVO,
  ],
  novo: { Ativo: 'Sim' },
  registros: REGRAS_IGNORAR.map((r) => reg(r.id, { Documento: r.documento, 'Histórico (contém)': r.texto, Ativo: 'Sim' })),
  ordem: porId, obrigatorios: ['Histórico (contém)'], tamanhos: { Documento: 40, 'Histórico (contém)': 80 },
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

export const CADASTROS_SIMPLES: DefCadastro[] = [gruposProdutos, embalagens, unidades, marcas, naturezasOperacao, aliquotas, cidades, maquinas, motivos, mensagens, statusPedido, tabelasPreco, statusProducaoDef, orcamento, regrasConciliacao, regrasIgnorar, projecoes];
export const cadastroSimples = (id: string | undefined) => CADASTROS_SIMPLES.find((d) => d.id === id) ?? null;
