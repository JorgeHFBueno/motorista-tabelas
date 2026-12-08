/* Limpeza de Condições de Pagamento, Meios de Pagamento e Bandeiras de Cartão (2026-12-08; The Manuscript,
 * 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"): 360-condicoes (+ -empresas) → erp-catalogos/condicoes-pagamento,
 * 360-meios-pagamentos (+ -formas) → erp-catalogos/meios-pagamento e 360-bandeiras-cartao (+ -empresas e as taxas de débito e de
 * crédito) → erp-catalogos/bandeiras-cartao. Funções puras: o limpar.ts lê as 360-* e grava. Cada item é um mapa de texto (o
 * catálogo não guarda lista dentro do item): as listas pequenas vão num texto com separador, explicado em cada conversão.
 * Booleanos viram '1' ou ''; números, texto com ponto decimal. Os códigos de outros cadastros (empresa, banco, plano de contas,
 * cliente) ficam como o código do Elevor. */
import type { Linha } from './bruto360';

type Item = Record<string, string>;

const texto = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const verdade = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true';
const marca = (v: unknown) => (verdade(v) ? '1' : '');
const codigoDe = (l: Linha) => texto(l.Cod ?? l.cod);
/** Número do Elevor (às vezes texto) em texto com ponto; vazio quando não vem. */
const numero = (v: unknown) => (v === null || v === undefined || texto(v) === '' ? '' : String(Number(texto(v).replace(',', '.'))));
const semSinais = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Confere código numérico sem repetir e nome sem repetir (sem acento, espaço e pontuação, como a Function), e ordena pelo código. */
function conferirLista(nome: string, itens: Item[]): Item[] {
  const codigos = new Set<string>();
  const nomes = new Map<string, string>();
  for (const i of itens) {
    if (!/^\d+$/.test(i.codigo)) throw new Error(`${nome}: Cod inválido (${i.codigo}).`);
    if (codigos.has(i.codigo)) throw new Error(`${nome}: Cod repetido (${i.codigo}).`);
    codigos.add(i.codigo);
    if (!i.descricao) throw new Error(`${nome}: ${i.codigo} sem descrição.`);
    const outro = nomes.get(semSinais(i.descricao));
    if (outro) throw new Error(`${nome}: descrição repetida (${outro} e ${i.codigo}).`);
    nomes.set(semSinais(i.descricao), i.codigo);
  }
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

/** As linhas de uma tabela filha pelo código do pai, conferindo que o pai existe. */
function filhasPor(nome: string, linhas: Linha[], campo: string, pais: Set<string>): Map<string, Linha[]> {
  const m = new Map<string, Linha[]>();
  for (const l of linhas) {
    const pai = texto(l[campo]);
    if (!pais.has(pai)) throw new Error(`${nome}: ${campo} ${pai} não existe.`);
    m.set(pai, [...(m.get(pai) ?? []), l]);
  }
  return m;
}

/** Os códigos de empresa de uma tabela de vínculo, sem repetir, em ordem, separados por '/' ('1/3'). */
const empresasDe = (linhas: Linha[]) => [...new Set(linhas.map((l) => texto(l.CodEmpresas)))].sort((a, b) => Number(a) - Number(b)).join('/');

/** Os dias de vencimento de cada parcela: a lista do intervalo ('7/15/21') ou o intervalo vezes a parcela ('30' em 3 = 30, 60, 90). */
export function vencimentosDaCondicao(parcelas: string, intervalo: string): number[] | null {
  const n = Number(parcelas);
  if (!/^\d+$/.test(parcelas) || n < 1 || !/^\d+(\/\d+)*$/.test(intervalo)) return null;
  const dias = intervalo.split('/').map(Number);
  if (dias.length === 1) return Array.from({ length: n }, (_, k) => dias[0] * (k + 1));
  if (dias.length !== n || dias.some((d, k) => k > 0 && d <= dias[k - 1])) return null;
  return dias;
}

/**
 * 360-condicoes + 360-condicoes-empresas → { codigo, descricao, parcelas, intervalo, empresas, ativo }. `intervalo` é o
 * IntervaloDias como veio: um número (a primeira parcela vence nele e as outras a cada tanto) ou os dias de cada parcela
 * separados por '/' (um por parcela, crescentes). `empresas`: os códigos das empresas separados por '/'; vazio = Geral (vale
 * para todas). Saem Carencia (0 em todas; a "Primeira Parcela" da demonstração não tem coluna no Elevor: a primeira vence no
 * intervalo), Desconto, Acrescimo, TaxaJuros e JurosFator (0 ou vazios), CodCondicoesFinanciamento (0 ou vazio) e Geral (vira
 * `empresas` vazio).
 */
export function condicoesDoElevor(condicoes: Linha[], empresas: Linha[]): Item[] {
  const porCondicao = filhasPor('Condições', empresas, 'CodCondicoes', new Set(condicoes.map(codigoDe)));
  const itens = condicoes.map((c) => {
    const codigo = codigoDe(c);
    for (const col of ['Carencia', 'Desconto', 'Acrescimo', 'TaxaJuros', 'JurosFator']) {
      if (Number(c[col] ?? 0)) throw new Error(`Condições: ${codigo} com ${col} ${String(c[col])}, que a ficha não guarda.`);
    }
    const item = {
      codigo, descricao: texto(c.Descricao), parcelas: texto(c.Parcelas), intervalo: texto(c.IntervaloDias).replace(/\s/g, ''),
      empresas: empresasDe(porCondicao.get(codigo) ?? []), ativo: marca(c.Ativo),
    };
    if (verdade(c.Geral) === Boolean(item.empresas)) throw new Error(`Condições: ${codigo} ${verdade(c.Geral) ? 'geral com' : 'sem'} empresa.`);
    if (!vencimentosDaCondicao(item.parcelas, item.intervalo)) throw new Error(`Condições: ${codigo} com ${item.parcelas} parcelas e intervalo ${item.intervalo}.`);
    return item;
  });
  return conferirLista('Condições', itens);
}

/** As formas de pagamento do Elevor (não há tabela delas: o código é fixo no sistema), pelo código de CodFormasPagamentos. */
export const FORMAS_ELEVOR: Record<string, string> = { 1: 'Dinheiro', 2: 'Cheque', 3: 'Cartão', 4: 'Boleto', 5: 'A Prazo' };

/**
 * 360-meios-pagamentos + 360-meios-pagamentos-formas → { codigo, descricao, abreviatura, forma, ativo }. `forma` é o código da
 * forma do Elevor (FORMAS_ELEVOR); a tabela de vínculo permite mais de uma por meio, mas a ficha tem uma só: mais de uma (ou
 * nenhuma) para a limpeza. Sai o CodUsuarios do vínculo (vazio).
 */
export function meiosPagamentoDoElevor(meios: Linha[], formas: Linha[]): Item[] {
  const porMeio = filhasPor('Meios de Pagamento', formas, 'CodMeiosPagamentos', new Set(meios.map(codigoDe)));
  const itens = meios.map((m) => {
    const codigo = codigoDe(m);
    const lista = [...new Set((porMeio.get(codigo) ?? []).map((f) => texto(f.CodFormasPagamentos)))];
    if (lista.length !== 1) throw new Error(`Meios de Pagamento: ${codigo} com ${lista.length} formas.`);
    if (!FORMAS_ELEVOR[lista[0]]) throw new Error(`Meios de Pagamento: ${codigo} com a forma ${lista[0]}, sem de-para.`);
    const abreviatura = texto(m.Abreviatura).toUpperCase();
    if (abreviatura.length > 6) throw new Error(`Meios de Pagamento: ${codigo} com abreviatura de mais de 6 letras.`);
    return { codigo, descricao: texto(m.Descricao), abreviatura, forma: lista[0], ativo: marca(m.Ativo) };
  });
  return conferirLista('Meios de Pagamento', itens);
}

/** Os códigos das escolhas da bandeira que a limpeza conhece (os outros param a limpeza até o de-para ser confirmado). */
export const CODIGOS_BANDEIRA = {
  situacao: ['1'], contasReceber: ['0', '1', '2'], transacao: ['1', '2', '3'], casasTaxa: ['0', '1'],
} as const;

/** As taxas de crédito por parcela no texto do item: 'parcela:taxa[:dias]' separadas por ';', pela parcela ('1:1.49:30;2:1.8'). */
export const textoDasTaxas = (taxas: Array<{ parcela: string; taxa: string; dias: string }>) =>
  [...taxas].sort((a, b) => Number(a.parcela) - Number(b.parcela)).map((t) => [t.parcela, t.taxa, ...(t.dias ? [t.dias] : [])].join(':')).join(';');

/**
 * 360-bandeiras-cartao + -empresas + -taxas-debito + -taxas-credito → { codigo, descricao, situacao, empresas, administradora,
 * gerarFinanceiroAdministradora, obrigarIdTransacao, formaPix, contasReceber, transacao, naoConsiderarDiasUteis, banco,
 * planoContasTaxas, diasDebito, taxaDebito, diasCredito, naoConsiderarPrazoMedio, casasTaxa, taxasCredito }.
 * - Códigos das escolhas como no Elevor: `situacao` (coluna Ativo: 1 Ativo), `contasReceber` (TipoContasReceber 0 Não Gerar,
 *   1 Gerar Financeiro, 2 Gerar Financeiro Quitado), `transacao` (TipoTransacaoPermitida 1 Todos, 2 Débito, 3 Crédito) e
 *   `casasTaxa` (MetodoLimitacaoCasasDecimaisTaxa 0 Arredondar, 1 Truncar); código fora de CODIGOS_BANDEIRA para a limpeza.
 * - `empresas`: códigos separados por '/'; `administradora` (CodClientes), `banco` (CodBancosVinculado) e `planoContasTaxas`
 *   (CodPlanoContasTaxas): o código do Elevor.
 * - `taxaDebito`: a % da taxa de débito; `taxasCredito`: a % de cada parcela, com os dias da faixa quando há (textoDasTaxas). As
 *   taxas do Elevor são por empresa; a ficha guarda uma lista só, e taxas de mais de uma empresa param a limpeza.
 * Saem TipoIntegrador (0: sem integrador), TipoPOS, UtilizaTEF, UtilizaPOS, IdentificacaoTef, CodigoBandeira, CodigoOperadora e
 * CodPlanoContas (vazios, falsos ou 0 nas duas) e DataUltimaAlteracao (a Function grava quem e quando alterou).
 */
export function bandeirasCartaoDoElevor(bandeiras: Linha[], empresas: Linha[], credito: Linha[], debito: Linha[]): Item[] {
  const codigos = new Set(bandeiras.map(codigoDe));
  const porEmpresa = filhasPor('Bandeiras', empresas, 'CodBandeirasCartao', codigos);
  const porCredito = filhasPor('Bandeiras', credito, 'CodBandeirasCartao', codigos);
  const porDebito = filhasPor('Bandeiras', debito, 'CodBandeirasCartao', codigos);
  const codigoOuVazio = (v: unknown) => (['', '0', '-1', 'null'].includes(texto(v)) ? '' : texto(v));
  const taxa = (v: unknown, onde: string) => {
    const t = numero(v);
    if (!t || !(Number(t) >= 0 && Number(t) <= 100)) throw new Error(`Bandeiras: ${onde} com taxa ${String(v)}.`);
    return t;
  };
  const itens = bandeiras.map((b) => {
    const codigo = codigoDe(b);
    const escolha = (campo: keyof typeof CODIGOS_BANDEIRA, v: unknown) => {
      const c = texto(v);
      if (!(CODIGOS_BANDEIRA[campo] as readonly string[]).includes(c)) throw new Error(`Bandeiras: ${codigo} com ${campo} ${c || 'vazio'}, sem de-para confirmado.`);
      return c;
    };
    if (codigoOuVazio(b.TipoIntegrador) || verdade(b.UtilizaTEF) || verdade(b.UtilizaPOS)) throw new Error(`Bandeiras: ${codigo} com integrador, TEF ou POS, que a ficha não guarda.`);
    const deb = porDebito.get(codigo) ?? [];
    const cred = porCredito.get(codigo) ?? [];
    for (const [nome, linhas] of [['débito', deb], ['crédito', cred]] as const) {
      if (new Set(linhas.map((l) => texto(l.CodEmpresas))).size > 1) throw new Error(`Bandeiras: ${codigo} com taxas de ${nome} de mais de uma empresa.`);
    }
    if (deb.length > 1) throw new Error(`Bandeiras: ${codigo} com mais de uma taxa de débito.`);
    const parcelas = cred.map((l) => ({ parcela: texto(l.Parcela), taxa: taxa(l.PercentualTaxaAdministradora, `${codigo} parcela ${texto(l.Parcela)}`), dias: numero(l.DiasRecebimentoCreditoFaixaParcela) }));
    if (parcelas.some((p) => !/^[1-9]\d?$/.test(p.parcela)) || new Set(parcelas.map((p) => p.parcela)).size !== parcelas.length) {
      throw new Error(`Bandeiras: ${codigo} com parcela inválida ou repetida nas taxas de crédito.`);
    }
    return {
      codigo, descricao: texto(b.Descricao), situacao: escolha('situacao', b.Ativo), empresas: empresasDe(porEmpresa.get(codigo) ?? []),
      administradora: codigoOuVazio(b.CodClientes), gerarFinanceiroAdministradora: marca(b.GerarFinanceiroAdministradora),
      obrigarIdTransacao: marca(b.ObrigarIDTransacaoCartao), formaPix: marca(b.FormaPIX), contasReceber: escolha('contasReceber', b.TipoContasReceber),
      transacao: escolha('transacao', b.TipoTransacaoPermitida), naoConsiderarDiasUteis: marca(b.NaoConsiderarDiasUteisGerarParcelas),
      banco: codigoOuVazio(b.CodBancosVinculado), planoContasTaxas: codigoOuVazio(b.CodPlanoContasTaxas),
      diasDebito: numero(b.DiasRecebimentoDebito), taxaDebito: deb.length ? taxa(deb[0].PercentualTaxaAdministradora, `${codigo} débito`) : '',
      diasCredito: numero(b.DiasRecebimentoCredito), naoConsiderarPrazoMedio: marca(b.NaoConsiderarCalculoPrazoMedioCredito),
      casasTaxa: escolha('casasTaxa', b.MetodoLimitacaoCasasDecimaisTaxa), taxasCredito: textoDasTaxas(parcelas),
    };
  });
  return conferirLista('Bandeiras', itens);
}
