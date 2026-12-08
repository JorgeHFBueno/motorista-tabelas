import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { temCredencial } from './credenciais.js';

// Gravação dos catálogos do ERP (erp-catalogos/{catálogo}, um cadastro pequeno inteiro por documento), pela ficha de
// /erp/cad/:cadastro. O cliente não grava a coleção (Rules): esta Function confere adm2 (no começo só adm2 usa o ERP) e o item,
// e grava na transação, sem repetir a chave. Excluir não existe ainda: o item em uso pelos produtos não pode sumir, e o uso
// só pode ser conferido quando Produtos estiver no ERP. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
type AnyRecord = Record<string, unknown>;
type Item = Record<string, string>;

/**
 * `gerada`: a chave é um número que a Function dá ao item novo (o seguinte ao maior). `parecida`: o nome repetido é conferido sem
 * acento, espaço e pontuação (marca "NOBRE-TINTAS" = "NOBRE TINTAS"), só entre os itens com o mesmo valor em `entre` (os grupos
 * irmãos), quando há. `naLista`: conferência com os outros itens (o pai do grupo).
 */
type DefCatalogo = {
  chave: string; rotulo: string; gerada?: true; parecida?: { campo: string; entre?: string };
  /**
   * `invalido`: o que o campo aceita, na mensagem quando foge do `padrao`. `comoVeio`: sem passar para maiúsculas (nome de cidade).
   * `digitos`: guarda só os números (CEP). `decimal`: aceita a vírgula e guarda com ponto (alíquota).
   */
  campos: Record<string, { obrigatorio?: true; max: number; padrao?: RegExp; invalido?: string; comoVeio?: true; digitos?: true; decimal?: true }>;
  naLista?: (item: Item, itens: Item[]) => string;
};

/** O pai do grupo existe e o grupo não fica pai de si mesmo (nem por um neto). */
function conferirPai(item: Item, itens: Item[]): string {
  if (!item.pai) return '';
  const pais = new Map(itens.map((i) => [i.codigo, i.pai]));
  if (!pais.has(item.pai)) return `Não existe o grupo pai ${item.pai}.`;
  pais.set(item.codigo, item.pai);
  for (let p: string | undefined = item.pai, passos = 0; p; p = pais.get(p)) {
    if (p === item.codigo || ++passos > pais.size) return 'O grupo não pode ficar dentro dele mesmo.';
  }
  return '';
}

/**
 * Plano de Contas: a conta (classificação) não se repete; a árvore sai dela: a conta acima mais próxima existe (fora do primeiro
 * grau) e é sintética; conta com contas abaixo não fica analítica nem muda de classificação; o destino é uma conta que existe.
 */
function conferirConta(item: Item, itens: Item[]): string {
  const outras = itens.filter((i) => i.codigo !== item.codigo);
  const igual = outras.find((i) => i.conta === item.conta);
  if (igual) return `A conta ${item.conta} já existe (${igual.codigo} - ${igual.descricao}).`;
  const partes = item.conta.split('.');
  let acima: Item | undefined;
  for (let n = partes.length - 1; n > 0 && !acima; n--) acima = outras.find((i) => i.conta === partes.slice(0, n).join('.'));
  if (partes.length > 1 && !acima) return `Não existe a conta ${partes[0]}, acima da ${item.conta}.`;
  if (acima?.analitica) return `A conta ${acima.conta} é analítica: não pode ter contas abaixo.`;
  const abaixo = (conta: string) => outras.some((i) => i.conta.startsWith(`${conta}.`));
  const antes = itens.find((i) => i.codigo === item.codigo);
  if (antes && antes.conta !== item.conta && abaixo(antes.conta)) return `A conta ${antes.conta} tem contas abaixo: a classificação não muda.`;
  if (item.analitica && abaixo(item.conta)) return `A conta ${item.conta} tem contas abaixo: fica sintética.`;
  if (item.destino && !outras.some((i) => i.codigo === item.destino)) return `Não existe a conta de destino ${item.destino}.`;
  return '';
}

/** Uma marca (caixa) do catálogo: '1' ou vazio. */
const MARCA: DefCatalogo['campos'][string] = { max: 1, padrao: /^1$/, invalido: "'1' ou vazio" };

/** Lista de códigos guardada em texto ("10,42,43"). */
const codigosDoTexto = (texto: string) => (texto ? texto.split(',') : []);
const LISTA_DE_CODIGOS: DefCatalogo['campos'][string] = { max: 2000, padrao: /^\d+(,\d+)*$/, invalido: 'códigos separados por vírgula' };

/** Centros de Custo: o subcentro não se repete no centro (nem fica ativo e desativado ao mesmo tempo). */
function conferirSubcentrosDoCentro(item: Item): string {
  const todos = [...codigosDoTexto(item.subcentros), ...codigosDoTexto(item.subcentrosDesativados)];
  const repetido = todos.find((c, i) => todos.indexOf(c) !== i);
  return repetido ? `O subcentro ${repetido} está repetido no centro.` : '';
}

/** Situações de Títulos: cada tipo especial (97, 98, 99) fica numa situação só. */
function conferirTipoDaSituacao(item: Item, itens: Item[]): string {
  if (item.tipo === '0') return '';
  const outra = itens.find((i) => i.codigo !== item.codigo && i.tipo === item.tipo);
  return outra ? `O tipo ${item.tipo} já é da situação ${outra.codigo}.` : '';
}

/** Tipos de Documentos: a abreviatura não se repete no mesmo Tipo (Pagar ou Receber), e o tipo para adiantamento existe e é outro. */
function conferirTipoDocumento(item: Item, itens: Item[]): string {
  const outro = itens.find((i) => i.codigo !== item.codigo && i.tipo === item.tipo && i.abreviatura === item.abreviatura);
  if (outro) return `A abreviatura ${item.abreviatura} já é do tipo de documento ${outro.codigo}.`;
  if (!item.tipoAdiantamento) return '';
  if (item.tipoAdiantamento === item.codigo) return 'O tipo de documento não pode ser o tipo para adiantamento dele mesmo.';
  return itens.some((i) => i.codigo === item.tipoAdiantamento) ? '' : `Não existe o tipo de documento ${item.tipoAdiantamento}.`;
}

/** Condições de Pagamento: o intervalo com um dia por parcela, em ordem crescente, quando é lista ('7/15/21'). */
function conferirCondicaoPagamento(item: Item): string {
  const dias = item.intervalo.split('/').map(Number);
  if (dias.length > 1 && (dias.length !== Number(item.parcelas) || dias.some((d, k) => k > 0 && d <= dias[k - 1]))) return 'Intervalo de Dias: um dia por parcela, em ordem crescente.';
  return '';
}

/** Bandeiras de Cartão: as taxas de crédito ('parcela:taxa[:dias]' separadas por ';') em ordem de parcela, sem repetir, até 100 %. */
function conferirTaxasCredito(item: Item): string {
  const taxas = item.taxasCredito ? item.taxasCredito.split(';').map((t) => t.split(':').map(Number)) : [];
  if (taxas.some(([p, t], k) => p < 1 || t > 100 || (k > 0 && p <= taxas[k - 1][0]))) return 'Taxas de crédito: em ordem de parcela, sem repetir, até 100 %.';
  return '';
}

const DIAS_ATE_365: DefCatalogo['campos'][string] = { max: 3, padrao: /^(36[0-5]|3[0-5]\d|[12]\d\d|\d{1,2})$/, invalido: 'de 0 a 365' };
const EMPRESAS: DefCatalogo['campos'][string] = { max: 60, padrao: /^\d+(\/\d+)*$/, invalido: 'códigos de empresa separados por /' };

/** Os 11 valores do título na Integração Contabilidade do tipo de documento: conta, histórico e D/C de cada um. */
const CAMPOS_CONTABEIS = Object.fromEntries(Array.from({ length: 11 }, (_, k) => k + 1).flatMap((n) => [
  [`conta${n}`, { max: 10, padrao: /^\d+$/, invalido: 'o código da conta' }],
  [`historico${n}`, { max: 10, padrao: /^\d+$/, invalido: 'o código do histórico' }],
  [`dc${n}`, { max: 1, padrao: /^[DC]$/, invalido: 'D ou C' }],
] as Array<[string, DefCatalogo['campos'][string]]>));

/** Os catálogos que já estão no ERP de verdade, com os campos de cada item (texto em maiúsculas, como no Elevor). */
export const CATALOGOS: Record<string, DefCatalogo> = {
  // Plano de Contas (2026-12-08): o código do Elevor (o da conta nova vem da Function); a árvore sai da classificação (conferirConta);
  // descrição como veio (o Elevor tem minúsculas, como "DCTFWeb"); Tipo Despesa é o código do Elevor; marcas '1' ou ''.
  'plano-contas': {
    chave: 'codigo', rotulo: 'a conta', gerada: true, naLista: conferirConta,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' },
      conta: { obrigatorio: true, max: 11, padrao: /^\d(\.\d(\.\d(\.\d{2}(\.\d{2})?)?)?)?$/, invalido: 'a classificação na máscara 9.9.9.99.99' },
      descricao: { obrigatorio: true, max: 100, comoVeio: true },
      analitica: MARCA,
      tipoConta: { max: 2, padrao: /^0[1-6]$/, invalido: 'um código de 01 a 06' },
      natureza: { obrigatorio: true, max: 1, padrao: /^[DC]$/, invalido: 'D (Devedora) ou C (Credora)' },
      tipoDespesa: { obrigatorio: true, max: 1, padrao: /^\d$/, invalido: 'um código de 0 a 9' },
      especifico: { obrigatorio: true, max: 1, padrao: /^[NCB]$/, invalido: 'N, C ou B' },
      destino: { max: 10, padrao: /^\d+$/, invalido: 'o código da conta de destino' },
      bloquearFinanceiro: MARCA, bloquearContabilidade: MARCA, foraFluxoCaixa: MARCA, foraAnaliseDespesas: MARCA,
      foraPainelFinanceiro: MARCA, foraOrcamento: MARCA, foraLivroCaixa: MARCA, foraECD: MARCA,
    },
  },
  // Históricos (2026-12-08): o código do Elevor (o do histórico novo vem da Function), a descrição (até 200, como no ERP do Samuel) e o
  // Ativo do ERP ('1' ou ''; o Elevor não tem, todos vieram ativos).
  historicos: {
    chave: 'codigo', rotulo: 'o histórico', gerada: true, parecida: { campo: 'descricao' },
    campos: { codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 200 }, ativo: MARCA },
  },
  // Centros de Custo (2026-12-08): código do Elevor, descrição, Situação (0 Ativo, 1 desativado para novos lançamentos, 2 também
  // para relatórios) e os subcentros ligados (">> Adicionar" do Elevor), em duas listas de códigos: vínculo ativo e desativado.
  // A Function não confere se os códigos existem em subcentros-custo (a ficha só oferece os que existem).
  'centros-custo': {
    chave: 'codigo', rotulo: 'o centro de custo', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirSubcentrosDoCentro,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50 },
      situacao: { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: '0, 1 ou 2' },
      subcentros: LISTA_DE_CODIGOS, subcentrosDesativados: LISTA_DE_CODIGOS,
    },
  },
  // Sub Centros de Custo (2026-12-08): código do Elevor, descrição e Situação (a do centro); os centros ficam no centro. Sem a
  // recusa de nome parecido: os nomes são de obras, e o Elevor tem parecidos (166 "TQY2C44" e 173 "TQY-2C44") que precisam continuar
  // gravando.
  'subcentros-custo': {
    chave: 'codigo', rotulo: 'o subcentro de custo', gerada: true,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50 },
      situacao: { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: '0, 1 ou 2' },
    },
  },
  // Situações de Títulos (2026-12-08): código do Elevor, descrição, abreviatura, Tipo (0 normal; 97 liquidação duvidosa, 98 título
  // descontado e 99 crédito/adiantamento, cada um numa situação só) e ativo.
  'situacoes-titulo': {
    chave: 'codigo', rotulo: 'a situação', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirTipoDaSituacao,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 50 }, abreviatura: { max: 6 },
      tipo: { obrigatorio: true, max: 2, padrao: /^(0|97|98|99)$/, invalido: '0, 97, 98 ou 99' }, ativo: MARCA,
    },
  },
  // Tipos de Documentos (2026-12-08): código do Elevor, Tipo (P Pagar, R Receber), abreviatura, descrição, ativo, a Integração
  // Contabilidade (conta e histórico pelo código, D/C) dos 11 valores do título e a conta 1CP, as duas marcas "Não Gerar
  // Contabilidade…" e o tipo de documento para adiantamento.
  'tipos-documento': {
    chave: 'codigo', rotulo: 'o tipo de documento', gerada: true, naLista: conferirTipoDocumento,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, tipo: { obrigatorio: true, max: 1, padrao: /^[PR]$/, invalido: 'P ou R' },
      abreviatura: { obrigatorio: true, max: 6 }, descricao: { obrigatorio: true, max: 50 }, ativo: MARCA,
      ...CAMPOS_CONTABEIS,
      conta1CP: { max: 10, padrao: /^\d+$/, invalido: 'o código da conta' }, historico1CP: { max: 10, padrao: /^\d+$/, invalido: 'o código do histórico' },
      naoGerarApropriacao: MARCA, naoGerarBaixa: MARCA,
      tipoAdiantamento: { max: 10, padrao: /^\d+$/, invalido: 'o código do tipo de documento' },
    },
  },
  // Condições de Pagamento (2026-12-08): código do Elevor; intervalo em dias ('30') ou um dia por parcela ('7/15/21'); empresas
  // pelos códigos separados por '/' (vazio = Geral, vale para todas).
  'condicoes-pagamento': {
    chave: 'codigo', rotulo: 'a condição', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirCondicaoPagamento,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      parcelas: { obrigatorio: true, max: 3, padrao: /^(360|3[0-5]\d|[12]\d\d|[1-9]\d?)$/, invalido: 'de 1 a 360' },
      intervalo: { obrigatorio: true, max: 300, padrao: /^\d{1,4}(\/\d{1,4})*$/, invalido: 'os dias (30) ou os dias de cada parcela separados por / (30/60/90)' },
      empresas: EMPRESAS, ativo: MARCA,
    },
  },
  // Meios de Pagamento (2026-12-08): forma pelo código fixo do Elevor (1 Dinheiro, 2 Cheque, 3 Cartão, 4 Boleto, 5 A Prazo; o 5 a
  // confirmar, usado por Depósito e Débito em conta).
  'meios-pagamento': {
    chave: 'codigo', rotulo: 'o meio de pagamento', gerada: true, parecida: { campo: 'descricao' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      abreviatura: { max: 6 }, forma: { obrigatorio: true, max: 1, padrao: /^[1-5]$/, invalido: 'uma forma da lista' }, ativo: MARCA,
    },
  },
  // Bandeiras de Cartão (2026-12-08): escolhas pelos códigos do Elevor; administradora, banco e plano de contas pelo código; taxas de
  // crédito por parcela em 'parcela:taxa[:dias]' separadas por ';' (o Elevor tem uma taxa por parcela; a demonstração tinha um % só).
  'bandeiras-cartao': {
    chave: 'codigo', rotulo: 'a bandeira', gerada: true, parecida: { campo: 'descricao' }, naLista: conferirTaxasCredito,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 60, comoVeio: true },
      situacao: { obrigatorio: true, max: 1, padrao: /^[123]$/, invalido: 'uma situação da lista' }, empresas: EMPRESAS,
      administradora: { max: 10, padrao: /^\d+$/, invalido: 'o código do cliente' },
      gerarFinanceiroAdministradora: MARCA, obrigarIdTransacao: MARCA, formaPix: MARCA,
      contasReceber: { obrigatorio: true, max: 1, padrao: /^[012]$/, invalido: 'um tipo da lista' },
      transacao: { obrigatorio: true, max: 1, padrao: /^[123]$/, invalido: 'um tipo da lista' },
      naoConsiderarDiasUteis: MARCA,
      banco: { max: 10, padrao: /^\d+$/, invalido: 'o código do banco' }, planoContasTaxas: { max: 10, padrao: /^\d+$/, invalido: 'o código da conta' },
      diasDebito: DIAS_ATE_365, taxaDebito: { max: 8, padrao: /^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/, invalido: 'de 0 a 100', decimal: true },
      diasCredito: DIAS_ATE_365, naoConsiderarPrazoMedio: MARCA,
      casasTaxa: { obrigatorio: true, max: 1, padrao: /^[01]$/, invalido: 'um método da lista' },
      taxasCredito: { max: 1000, padrao: /^\d{1,2}:\d{1,3}(\.\d{1,4})?(:\d{1,3})?(;\d{1,2}:\d{1,3}(\.\d{1,4})?(:\d{1,3})?)*$/, invalido: 'parcela:taxa[:dias] separadas por ; (ex.: 1:1.49:30;2:1.8)' },
    },
  },
  unidades: { chave: 'sigla', rotulo: 'sigla', campos: { sigla: { obrigatorio: true, max: 6, padrao: /^[A-Z0-9]+$/ }, descricao: { max: 60 } } },
  // Marcas (2026-12-07): só o nome, que é a chave; os produtos guardam o nome.
  marcas: { chave: 'descricao', rotulo: 'a marca', parecida: { campo: 'descricao' }, campos: { descricao: { obrigatorio: true, max: 80 } } },
  // Grupos de Produtos (2026-12-07): a árvore pelo código (o Cod do Elevor; os produtos apontam por ele), `pai` vazio no primeiro
  // nível; Família é o Tipo do Item do SPED, que o produto herda.
  // Cidades (2026-12-08): o código do Elevor (o da cidade nova vem da Function), nome (como veio, sem maiúsculas), UF, IBGE, CEP,
  // código TOM e alíquota do ISS; nome parecido só é recusado na mesma UF.
  cidades: {
    chave: 'codigo', rotulo: 'a cidade', gerada: true, parecida: { campo: 'nome', entre: 'uf' },
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, nome: { obrigatorio: true, max: 100, comoVeio: true },
      uf: { obrigatorio: true, max: 2, padrao: /^[A-Z]{2}$/, invalido: 'a sigla do estado' },
      ibge: { max: 7, padrao: /^\d{7}$/, invalido: '7 números', digitos: true }, cep: { max: 8, padrao: /^\d{8}$/, invalido: '8 números', digitos: true },
      tom: { max: 10, padrao: /^\d+$/, invalido: 'só números', digitos: true },
      aliquotaISS: { max: 6, padrao: /^(10|\d)(\.\d{1,2})?$/, invalido: 'de 0 a 10', decimal: true },
    },
  },
  'grupos-produtos': {
    chave: 'codigo', rotulo: 'o grupo', gerada: true, parecida: { campo: 'descricao', entre: 'pai' }, naLista: conferirPai,
    campos: {
      codigo: { max: 10, padrao: /^\d+$/, invalido: 'só números' }, descricao: { obrigatorio: true, max: 100 },
      pai: { max: 10, padrao: /^\d+$/, invalido: 'o código do grupo pai' },
      familia: { obrigatorio: true, max: 2, padrao: /^(0\d|10|99)$/, invalido: 'um código da lista de famílias' },
    },
  },
};

const semSinais = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Confere e normaliza o item (espaços fora, maiúsculas); devolve o item ou a mensagem do problema. */
export function conferirItem(def: DefCatalogo, entrada: unknown): Item | string {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Item inválido.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !(k in def.campos))) return 'Campo desconhecido no item.';
  const item: Item = {};
  for (const [campo, regra] of Object.entries(def.campos)) {
    const valor = bruto[campo] ?? '';
    if (typeof valor !== 'string') return `${campo}: texto.`;
    const espacos = valor.trim().replace(/\s+/g, ' ');
    const limpo = regra.digitos ? espacos.replace(/\D/g, '') : regra.decimal ? espacos.replace(',', '.') : regra.comoVeio ? espacos : espacos.toUpperCase();
    if (regra.obrigatorio && !limpo) return `Informe ${campo}.`;
    if (limpo.length > regra.max) return `${campo}: até ${regra.max} letras.`;
    if (limpo && regra.padrao && !regra.padrao.test(limpo)) return `${campo}: ${regra.invalido ?? 'só letras e números, sem espaço'}.`;
    item[campo] = limpo;
  }
  return item;
}

export interface ErpCatalogosStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  /** Lê os itens do catálogo e grava a lista nova na mesma transação. */
  atualizar(catalogo: string, uid: string, mudar: (itens: Item[]) => Item[]): Promise<void>;
}

export function createErpCatalogosService(store: ErpCatalogosStore) {
  return async (uid: string | undefined, data: unknown): Promise<{ item: Item }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!temCredencial(await store.getEmployee(uid), 'adm2')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const { catalogo, novo, item: entrada } = (data ?? {}) as AnyRecord;
    const def = typeof catalogo === 'string' && Object.prototype.hasOwnProperty.call(CATALOGOS, catalogo) ? CATALOGOS[catalogo] : null;
    if (!def) throw new HttpsError('invalid-argument', 'Catálogo desconhecido.');
    if (typeof novo !== 'boolean') throw new HttpsError('invalid-argument', 'Informe se o item é novo.');
    const item = conferirItem(def, entrada);
    if (typeof item === 'string') throw new HttpsError('invalid-argument', item);
    if (!item[def.chave] && !(novo && def.gerada)) throw new HttpsError('invalid-argument', `Informe ${def.chave}.`);
    await store.atualizar(catalogo as string, uid, (itens) => {
      if (novo && def.gerada) item[def.chave] = String(Math.max(0, ...itens.map((i) => Number(i[def.chave]) || 0)) + 1);
      const chave = item[def.chave];
      const existe = itens.some((i) => i[def.chave] === chave);
      if (novo && existe) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${chave}.`);
      if (!novo && !existe) throw new HttpsError('not-found', `Não existe ${def.rotulo} ${chave}.`);
      if (def.parecida) {
        const { campo, entre } = def.parecida;
        const parecida = itens.find((i) => i[def.chave] !== chave && (!entre || i[entre] === item[entre]) && semSinais(i[campo]) === semSinais(item[campo]));
        if (parecida) throw new HttpsError('already-exists', `Já existe ${def.rotulo} ${parecida[campo]}${entre ? ' no mesmo grupo pai' : ''}.`);
      }
      const problema = def.naLista?.(item, itens);
      if (problema) throw new HttpsError('invalid-argument', problema);
      const lista = novo ? [...itens, item] : itens.map((i) => (i[def.chave] === chave ? item : i));
      return lista.sort((a, b) => (def.gerada ? Number(a[def.chave]) - Number(b[def.chave]) : a[def.chave].localeCompare(b[def.chave], 'pt-BR')));
    });
    return { item };
  };
}

const service = createErpCatalogosService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async atualizar(catalogo, uid, mudar) {
    const ref = db.collection('erp-catalogos').doc(catalogo);
    await db.runTransaction(async (t) => {
      const atual = await t.get(ref);
      const itens = Array.isArray(atual.get('itens')) ? (atual.get('itens') as Item[]) : [];
      t.set(ref, { itens: mudar(itens), atualizadoPor: uid, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
    });
  },
});

export const erpCatalogoGravar = onCall({ region: 'southamerica-east1' }, (request) => service(request.auth?.uid, request.data));
