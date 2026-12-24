// Onde um item de erp-catalogos é usado (2026-12-24): a exclusão (erpCatalogoGravar) só sai quando nada aponta para ele. Três formas:
// `igual`, o campo do documento guarda o código (uma consulta de 1 documento); `cadastro`, outro catálogo aponta para ele (1 leitura);
// `dentro`, o código está numa lista do documento (rateio, itens), que o Firestore não consulta: a coleção é percorrida até o primeiro
// uso, e só quando as outras formas não acharam nada. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, unknown>;

export type Uso =
  | { rotulo: string; igual: string; campos: string[] }
  | { rotulo: string; cadastro: string; valores: (item: Item) => unknown[] }
  | { rotulo: string; dentro: string; lista: string; valores: (linha: AnyRecord) => unknown[] };

const igual = (rotulo: string, colecao: string, ...campos: string[]): Uso => ({ rotulo, igual: colecao, campos });
const cadastro = (rotulo: string, nome: string, ...campos: string[]): Uso => ({ rotulo, cadastro: nome, valores: (i) => campos.map((c) => i[c]) });
const dentro = (rotulo: string, colecao: string, lista: string, ...campos: string[]): Uso => ({ rotulo, dentro: colecao, lista, valores: (l) => campos.map((c) => l[c]) });
const codigos = (v: unknown) => String(v ?? '').split(/[,/]/).map((x) => x.trim()).filter(Boolean);
const linhas = (v: unknown): AnyRecord[] => (Array.isArray(v) ? v.filter((x): x is AnyRecord => Boolean(x) && typeof x === 'object') : []);

const naNatureza = (...campos: string[]) => cadastro('naturezas de operação', 'naturezas-operacao', ...campos);
const naEmpresa = (...campos: string[]) => cadastro('empresas', 'empresas', ...campos);
const noRateio = (campo: string): Uso[] => [
  dentro('rateio de títulos', 'erp-titulos', 'rateio', campo), dentro('rateio de movimentos do banco', 'erp-movimentos', 'rateio', campo),
];
const HISTORICOS_DO_TIPO = [...Array.from({ length: 11 }, (_, n) => `historico${n + 1}`), 'historico1CP'];
const CONTAS_DO_TIPO = [...Array.from({ length: 11 }, (_, n) => `conta${n + 1}`), 'conta1CP'];

export const USOS: Record<string, Uso[]> = {
  unidades: [igual('produtos', 'erp-produtos', 'unidadeVenda', 'unidadeCompra')],
  marcas: [igual('produtos', 'erp-produtos', 'marca')],
  'grupos-produtos': [igual('produtos', 'erp-produtos', 'grupo'), cadastro('grupos dentro dele', 'grupos-produtos', 'pai')],
  cidades: [igual('clientes e fornecedores', 'erp-pessoas', 'cidade'), igual('notas', 'erp-notas', 'cidade'), naEmpresa('cidade', 'cidadeContador')],
  empresas: [
    ...([['títulos', 'titulos'], ['recibos', 'recibos'], ['movimentos do banco', 'movimentos'], ['cheques', 'cheques'], ['notas', 'notas'], ['notas recebidas', 'notas-destinadas'],
      ['pedidos', 'pedidos'], ['expedições', 'expedicoes'], ['produções', 'producoes'], ['Kardex', 'kardex'], ['contagens', 'contagens'], ['lançamentos contábeis', 'contabilidade'],
    ] as const).map(([r, c]) => igual(r, `erp-${c}`, 'empresa')),
    igual('clientes e fornecedores', 'erp-pessoas', 'empresaPadrao'),
    { rotulo: 'bancos/caixa', cadastro: 'contas-bancarias', valores: (i) => [i.empresa, ...codigos(i.empresas)] },
    { rotulo: 'condições de pagamento', cadastro: 'condicoes-pagamento', valores: (i) => codigos(i.empresas) },
    { rotulo: 'bandeiras de cartão', cadastro: 'bandeiras-cartao', valores: (i) => codigos(i.empresas) },
    cadastro('vendedores', 'vendedores', 'empresa'), cadastro('projeções', 'projecoes', 'empresa'),
    naNatureza('empresaTransferencia'), naEmpresa('matriz', 'empresaTransferencia'),
    dentro('orçamento', 'erp-orcamento', 'itens', 'empresa'), dentro('posição de estoque dos produtos', 'erp-produtos', 'estoques', 'empresa'),
  ],
  'contas-bancarias': [
    igual('títulos', 'erp-titulos', 'banco'), igual('movimentos do banco', 'erp-movimentos', 'conta'), igual('recibos', 'erp-recibos', 'conta'), igual('cheques', 'erp-cheques', 'conta'),
    igual('extratos', 'erp-extratos', 'conta'), igual('conciliações', 'erp-conciliacoes', 'conta'), igual('notas', 'erp-notas', 'banco'), igual('pedidos', 'erp-pedidos', 'banco'),
    cadastro('regras da conciliação', 'regras-conciliacao', 'conta'), cadastro('regras da conciliação (ignorar)', 'regras-conciliacao-ignorar', 'conta'),
    cadastro('bandeiras de cartão', 'bandeiras-cartao', 'banco'), cadastro('outras contas (liquidação)', 'contas-bancarias', 'bancoLiquidacao'), naNatureza('banco'),
    naEmpresa('bancoReferencia', 'bancoChequesEmitidos', 'bancoChequesEmitidosCompensacao', 'bancoChequesRecebidos', 'bancoChequesRecebidosCompensacao'),
    dentro('formas de pagamento de pedidos', 'erp-pedidos', 'pagamentos', 'banco'), dentro('formas de pagamento de notas', 'erp-notas', 'formasPagamento', 'banco'),
  ],
  'plano-contas': [
    igual('notas', 'erp-notas', 'plano'), cadastro('bancos/caixa', 'contas-bancarias', 'planoContas', 'planoContasIntegracao'), cadastro('tipos de documentos', 'tipos-documento', ...CONTAS_DO_TIPO),
    cadastro('bandeiras de cartão', 'bandeiras-cartao', 'planoContasTaxas'), cadastro('regras da conciliação', 'regras-conciliacao', 'plano'), cadastro('projeções', 'projecoes', 'plano'),
    cadastro('contas de destino', 'plano-contas', 'destino'), naNatureza('planoContas'),
    ...['dre-financeiro', 'dre-contabil'].map((c): Uso => ({ rotulo: 'estrutura da DRE', cadastro: c, valores: (i) => linhas(i.linhas).filter((l) => l.tipo === 'conta').map((l) => l.codigo) })),
    dentro('orçamento', 'erp-orcamento', 'itens', 'plano'), ...noRateio('plano'),
  ],
  historicos: [cadastro('tipos de documentos', 'tipos-documento', ...HISTORICOS_DO_TIPO), naNatureza('historico')],
  'centros-custo': [
    igual('pedidos', 'erp-pedidos', 'centro'), cadastro('regras da conciliação', 'regras-conciliacao', 'centro'), cadastro('projeções', 'projecoes', 'centro'), naNatureza('centroCusto'),
    dentro('orçamento', 'erp-orcamento', 'itens', 'centro'), ...noRateio('centro'), dentro('rateio de notas', 'erp-notas', 'rateio', 'centro'),
  ],
  'subcentros-custo': [
    igual('pedidos', 'erp-pedidos', 'subcentro'), igual('obras', 'obras-v2', 'subcentroErp'),
    { rotulo: 'centros de custo', cadastro: 'centros-custo', valores: (i) => [...codigos(i.subcentros), ...codigos(i.subcentrosDesativados)] },
    ...noRateio('subcentro'), dentro('rateio de notas', 'erp-notas', 'rateio', 'subcentro'),
  ],
  'situacoes-titulo': [igual('títulos', 'erp-titulos', 'situacao'), naNatureza('situacaoTitulos')],
  'tipos-documento': [igual('títulos', 'erp-titulos', 'tipoDocumento'), naNatureza('tipoDocumentoReceber', 'tipoDocumentoPagar')],
  'condicoes-pagamento': [
    igual('títulos', 'erp-titulos', 'condicao'), igual('pedidos', 'erp-pedidos', 'condicao'),
    dentro('formas de pagamento de pedidos', 'erp-pedidos', 'pagamentos', 'condicao'), dentro('formas de pagamento de notas', 'erp-notas', 'formasPagamento', 'condicao'),
  ],
  'meios-pagamento': [
    igual('títulos', 'erp-titulos', 'meio'), igual('recibos', 'erp-recibos', 'meio'),
    dentro('formas de pagamento de pedidos', 'erp-pedidos', 'pagamentos', 'meio'), dentro('formas de pagamento de notas', 'erp-notas', 'formasPagamento', 'meio'),
  ],
  'bandeiras-cartao': [dentro('formas de pagamento de pedidos', 'erp-pedidos', 'pagamentos', 'codBandeirasCartao'), dentro('formas de pagamento de notas', 'erp-notas', 'formasPagamento', 'codBandeirasCartao')],
  'naturezas-operacao': [
    igual('notas', 'erp-notas', 'natureza'), igual('pedidos', 'erp-pedidos', 'natureza'), naNatureza('naturezaTransferencia', 'naturezaPrestacaoServico', 'naturezaPedidoVendaFutura'),
    { rotulo: 'empresas', cadastro: 'empresas', valores: (i) => codigos(i.naturezasBloqueadas) },
  ],
  'aliquotas-interestaduais': [], mensagens: [], 'regras-conciliacao': [], 'regras-conciliacao-ignorar': [], projecoes: [],
  motivos: [igual('notas canceladas', 'erp-notas', 'cancelamento.motivoCodigo')],
  'tabelas-preco': [
    naNatureza('tabelaPreco', 'tabelaPrecoMinimo'), naEmpresa('precoMinimo', 'tabelaPrecoPadrao'), cadastro('outras tabelas de preço', 'tabelas-preco', 'precoMinimo', 'precoMaximo'),
    dentro('itens de pedidos', 'erp-pedidos', 'itens', 'tabelaPreco'), dentro('itens de notas', 'erp-notas', 'itens', 'tabelaPreco'),
  ],
  'fases-obra': [
    { rotulo: 'itens de pedidos', dentro: 'erp-pedidos', lista: 'itens', valores: (l) => linhas(l.fases).flatMap((f) => [f.pavimento, f.fase, f.subfase]) },
    dentro('itens de expedições', 'erp-expedicoes', 'itens', 'pavimento', 'fase', 'subfase'),
  ],
  // O funcionário da OP e o da carga são do mesmo cadastro do Elevor (TAB_Funcionarios).
  vendedores: [
    igual('notas', 'erp-notas', 'vendedor'), igual('pedidos', 'erp-pedidos', 'vendedor'), igual('títulos', 'erp-titulos', 'vendedor'), igual('clientes e fornecedores', 'erp-pessoas', 'vendedor'),
    igual('produções', 'erp-producoes', 'funcionario'), igual('expedições', 'erp-expedicoes', 'funcionario'),
  ],
};

export interface LeitorDeUso {
  /** Há algum documento com o campo igual ao código? */
  temIgual(colecao: string, campo: string, codigo: string): Promise<boolean>;
  lerCadastro(catalogo: string): Promise<Item[]>;
  /** Percorre a coleção lendo só a lista, até `achou` dizer sim. */
  percorrer(colecao: string, lista: string, achou: (linhas: AnyRecord[]) => boolean): Promise<boolean>;
  /** A conta tem saldo em algum ano da contabilidade (erp-indices/contabil-AAAA)? */
  naContabilidade(plano: string): Promise<boolean>;
}

/** Onde o item é usado: os rótulos, na ordem da lista; vazio, pode sair. O uso dentro de listas para no primeiro. */
export async function procurarUso(catalogo: string, codigo: string, leitor: LeitorDeUso): Promise<string[]> {
  const usos = USOS[catalogo];
  if (!usos) throw new Error(`Sem o mapa de uso do catálogo ${catalogo}.`);
  const cadastros = new Map<string, Promise<Item[]>>();
  const ler = (nome: string) => { if (!cadastros.has(nome)) cadastros.set(nome, leitor.lerCadastro(nome)); return cadastros.get(nome)!; };
  const diretos = await Promise.all(usos.map(async (u) => {
    if ('igual' in u) return (await Promise.all(u.campos.map((c) => leitor.temIgual(u.igual, c, codigo)))).some(Boolean) ? u.rotulo : '';
    if ('cadastro' in u) return (await ler(u.cadastro)).some((i) => u.valores(i).some((v) => v === codigo)) ? u.rotulo : '';
    return '';
  }));
  if (catalogo === 'plano-contas' && await leitor.naContabilidade(codigo)) diretos.push('lançamentos contábeis');
  const achados = [...new Set(diretos.filter(Boolean))];
  if (achados.length) return achados;
  for (const u of usos) {
    if ('dentro' in u && await leitor.percorrer(u.dentro, u.lista, (l) => l.some((x) => u.valores(x).some((v) => v === codigo)))) return [u.rotulo];
  }
  return [];
}
