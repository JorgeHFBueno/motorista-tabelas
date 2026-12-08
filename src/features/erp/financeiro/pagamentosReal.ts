// Condições de Pagamento, Meios de Pagamento e Bandeiras de Cartão com dados reais (2026-12-08): os catálogos
// erp-catalogos/condicoes-pagamento, meios-pagamento e bandeiras-cartao (limpeza em tools/erp-elevor/limpezaFinanceiroPagamentos.ts;
// gravação pela Function erpCatalogoGravar). Aqui ficam só as regras puras das telas (filtros, conferência do Gravar e a troca
// entre os valores da ficha, pelo rótulo, e o item do catálogo, todo em texto), sem Firebase, para os testes.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type ItemCatalogo = Record<string, string>;
type Valores = Record<string, string>;

export const AVISO_PAGAMENTOS_REAL = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.';
export const CATALOGO_CONDICOES = 'condicoes-pagamento';
export const CATALOGO_MEIOS = 'meios-pagamento';
export const CATALOGO_BANDEIRAS = 'bandeiras-cartao';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const contem = (valor: string, t: string) => semAcento(valor).includes(t);
const sim = (v: string | undefined) => (v === '1' ? 'Sim' : '');
const marca = (v: string | undefined) => (v === 'Sim' ? '1' : '');
const porCodigo = (a: ItemCatalogo, b: ItemCatalogo) => Number(a.codigo) - Number(b.codigo);
const porDescricao = (a: ItemCatalogo, b: ItemCatalogo) => (a.descricao ?? '').localeCompare(b.descricao ?? '', 'pt-BR');
/** Número com vírgula para a tela ('0.99' → '0,99'); de volta, a vírgula vira ponto. */
const comVirgula = (v: string | undefined) => (v ?? '').replace(/(\d)\.(\d)/g, '$1,$2');
const comPonto = (v: string) => v.trim().replace(/(\d),(\d)/g, '$1.$2');
/** Códigos de empresa digitados com espaço, vírgula ou barra → '1/3'. */
export const normalizarEmpresas = (v: string) => v.split(/[\s,;/]+/).filter(Boolean).join('/');
const empresasValidas = (v: string) => !v || /^\d+(\/\d+)*$/.test(v);
/** O código de uma opção "código - texto" de um de-para. */
const codigoDaOpcao = (mapa: Record<string, string>, rotulo: string) => Object.keys(mapa).find((k) => mapa[k] === rotulo) ?? '';

// ---------------- Condições de Pagamento

/** Os dias de vencimento de cada parcela: a lista do intervalo ('7/15/21') ou o intervalo vezes a parcela ('30' em 3 = 30, 60, 90). */
export function vencimentosDaCondicao(parcelas: string, intervalo: string): number[] | null {
  const n = Number(parcelas);
  if (!/^\d+$/.test(parcelas) || n < 1 || !/^\d+(\/\d+)*$/.test(intervalo)) return null;
  const dias = intervalo.split('/').map(Number);
  if (dias.length === 1) return Array.from({ length: n }, (_, k) => dias[0] * (k + 1));
  if (dias.length !== n || dias.some((d, k) => k > 0 && d <= dias[k - 1])) return null;
  return dias;
}

export type FiltroCondicoesReal = { empresa: string; texto: string; situacao: 'sim' | 'nao' | '' };
export const FILTRO_CONDICOES_REAL: FiltroCondicoesReal = { empresa: '', texto: '', situacao: 'sim' };
/** As empresas que aparecem nas condições (para o filtro), pelo código. */
export const empresasDasCondicoes = (itens: ItemCatalogo[]) =>
  [...new Set(itens.flatMap((c) => (c.empresas ? c.empresas.split('/') : [])))].sort((a, b) => Number(a) - Number(b));
/** Consulta: a empresa escolhida (a condição Geral, sem empresa, vale para todas), a pesquisa na descrição e a situação, pelo código. */
export function filtrarCondicoesReal(itens: ItemCatalogo[], f: FiltroCondicoesReal): ItemCatalogo[] {
  const t = semAcento(f.texto.trim());
  return itens.filter((c) => (!f.empresa || !c.empresas || c.empresas.split('/').includes(f.empresa)) && (!t || contem(c.descricao ?? '', t))
    && (!f.situacao || (c.ativo === '1') === (f.situacao === 'sim'))).sort(porCodigo);
}

export const ROTULOS_CONDICAO = {
  codigo: 'Código', ativo: 'Ativo', descricao: 'Descrição', empresas: 'Empresas', parcelas: 'Parcelas', intervalo: 'Intervalo de Dias', vencimentos: 'Vencimentos (dias)',
} as const;
const RC = ROTULOS_CONDICAO;
/** Os valores da ficha (pelo rótulo) de uma condição, ou os padrões da condição nova (1 parcela em 30 dias, ativa). */
export function valoresCondicao(c: ItemCatalogo | null): Valores {
  const v = c ?? { ativo: '1', parcelas: '1', intervalo: '30' };
  return {
    [RC.codigo]: v.codigo ?? '', [RC.ativo]: sim(v.ativo), [RC.descricao]: v.descricao ?? '', [RC.empresas]: v.empresas ?? '',
    [RC.parcelas]: v.parcelas ?? '', [RC.intervalo]: v.intervalo ?? '', [RC.vencimentos]: vencimentosDaCondicao(v.parcelas ?? '', v.intervalo ?? '')?.join('/') ?? '',
  };
}
/** O item a gravar a partir da ficha (o código vazio na condição nova: a Function dá o seguinte). */
export const itemDaCondicao = (v: Valores): ItemCatalogo => ({
  codigo: (v[RC.codigo] ?? '').trim(), descricao: (v[RC.descricao] ?? '').trim(), parcelas: (v[RC.parcelas] ?? '').trim(),
  intervalo: (v[RC.intervalo] ?? '').replace(/\s/g, ''), empresas: normalizarEmpresas(v[RC.empresas] ?? ''), ativo: marca(v[RC.ativo]),
});
/** Conferência do Gravar (as mesmas regras da Function): Descrição; Parcelas de 1 a 360; o intervalo com um dia por parcela, crescente. */
export function conferirCondicaoReal(c: ItemCatalogo): string {
  if (!c.descricao) return 'Informe a Descrição.';
  if (c.descricao.length > 60) return 'A Descrição tem até 60 letras.';
  if (!/^\d+$/.test(c.parcelas) || Number(c.parcelas) < 1 || Number(c.parcelas) > 360) return 'Parcelas: um número de 1 a 360.';
  if (!/^\d{1,4}(\/\d{1,4})*$/.test(c.intervalo)) return 'Intervalo de Dias: os dias (30) ou os dias de cada parcela separados por / (30/60/90).';
  if (!vencimentosDaCondicao(c.parcelas, c.intervalo)) return 'Intervalo de Dias: um dia por parcela, em ordem crescente.';
  if (!empresasValidas(c.empresas)) return 'Empresas: os códigos das empresas separados por / (ex.: 1/3).';
  return '';
}

// ---------------- Meios de Pagamento

/** As formas de pagamento do Elevor pelo código (CodFormasPagamentos; o Elevor não tem tabela delas). */
export const FORMAS_ELEVOR: Record<string, string> = { 1: 'Dinheiro', 2: 'Cheque', 3: 'Cartão', 4: 'Boleto', 5: 'A Prazo' };
const opcaoForma = (codigo: string) => (FORMAS_ELEVOR[codigo] ? `${codigo} - ${FORMAS_ELEVOR[codigo]}` : codigo);
export const OPCOES_FORMA = Object.keys(FORMAS_ELEVOR).map(opcaoForma);
/** Consulta: a pesquisa na descrição ou na abreviatura, na ordem da descrição. */
export function filtrarMeiosReal(itens: ItemCatalogo[], texto: string): ItemCatalogo[] {
  const t = semAcento(texto.trim());
  return itens.filter((m) => !t || contem(m.descricao ?? '', t) || contem(m.abreviatura ?? '', t)).sort(porDescricao);
}

export const ROTULOS_MEIO = { codigo: 'Código', ativo: 'Ativo', descricao: 'Descrição', abreviatura: 'Abreviatura', forma: 'Forma de Pagamento' } as const;
const RM = ROTULOS_MEIO;
/** Os valores da ficha de um meio, ou os padrões do meio novo (Boleto, ativo). */
export function valoresMeio(m: ItemCatalogo | null): Valores {
  const v = m ?? { ativo: '1', forma: '4' };
  return { [RM.codigo]: v.codigo ?? '', [RM.ativo]: sim(v.ativo), [RM.descricao]: v.descricao ?? '', [RM.abreviatura]: v.abreviatura ?? '', [RM.forma]: opcaoForma(v.forma ?? '') };
}
export const itemDoMeio = (v: Valores): ItemCatalogo => ({
  codigo: (v[RM.codigo] ?? '').trim(), descricao: (v[RM.descricao] ?? '').trim(), abreviatura: (v[RM.abreviatura] ?? '').trim().toUpperCase(),
  forma: (v[RM.forma] ?? '').split(' - ')[0].trim(), ativo: marca(v[RM.ativo]),
});
/** Conferência do Gravar: Descrição e Forma de Pagamento obrigatórias; Abreviatura com até 6 letras. */
export function conferirMeioReal(m: ItemCatalogo): string {
  if (!m.descricao) return 'Informe a Descrição.';
  if (m.descricao.length > 60) return 'A Descrição tem até 60 letras.';
  if (m.abreviatura.length > 6) return 'A Abreviatura tem até 6 letras.';
  if (!FORMAS_ELEVOR[m.forma]) return 'Escolha a Forma de Pagamento.';
  return '';
}

// ---------------- Bandeiras de Cartão

/** Os de-paras das escolhas da bandeira (códigos do Elevor; só os que a limpeza encontrou estão confirmados nos dados). */
export const SITUACOES_BANDEIRA_REAL: Record<string, string> = {
  1: 'Ativo', 2: 'Desativar apenas para novos lançamentos', 3: 'Desativar para novos lançamentos e relatórios',
};
export const CONTAS_RECEBER_REAL: Record<string, string> = { 0: 'Não Gerar', 1: 'Gerar Financeiro', 2: 'Gerar Financeiro Quitado' };
export const TRANSACOES_REAL: Record<string, string> = { 1: 'Todos', 2: 'Débito', 3: 'Crédito' };
export const CASAS_TAXA_REAL: Record<string, string> = { 0: 'Arredondar', 1: 'Truncar no segundo dígito decimal' };

/** Consulta: a pesquisa no nome e a situação (o código; vazio = todas), na ordem do nome. */
export function filtrarBandeirasReal(itens: ItemCatalogo[], texto: string, situacao: string): ItemCatalogo[] {
  const t = semAcento(texto.trim());
  return itens.filter((b) => (!situacao || b.situacao === situacao) && (!t || contem(b.descricao ?? '', t))).sort(porDescricao);
}

/** As taxas de crédito do texto do item ('parcela:taxa[:dias]' separadas por ';'), ou null se o texto não segue o formato. */
export function lerTaxasCredito(textoTaxas: string): Array<{ parcela: number; taxa: number; dias: number | null }> | null {
  if (!textoTaxas) return [];
  const taxas = textoTaxas.split(';').map((p) => /^(\d{1,2}):(\d{1,3}(?:\.\d{1,4})?)(?::(\d{1,3}))?$/.exec(p));
  if (taxas.some((m) => !m)) return null;
  const lista = taxas.map((m) => ({ parcela: Number(m![1]), taxa: Number(m![2]), dias: m![3] === undefined ? null : Number(m![3]) }));
  if (lista.some((t, k) => t.parcela < 1 || t.taxa > 100 || (k > 0 && t.parcela <= lista[k - 1].parcela))) return null;
  return lista;
}

export const ROTULOS_BANDEIRA = {
  codigo: 'Código', situacao: 'Situação', descricao: 'Nome do Cartão', empresas: 'Empresas', administradora: 'Administradora do Cartão',
  gerarFinanceiroAdministradora: 'Gerar Financeiro para Administradora', obrigarIdTransacao: 'Obrigar ID de Transação do Cartão', formaPix: 'Forma PIX',
  contasReceber: 'Tipo de Contas a Receber', transacao: 'Tipo de Transação Permitida', naoConsiderarDiasUteis: 'Não considerar dias úteis ao gerar parcelas',
  banco: 'Banco Vinculado', planoContasTaxas: 'Plano de Contas das Taxas', diasDebito: 'Dias para Recebimento', taxaDebito: '% Taxa Adm.',
  diasCredito: 'Dias para Recebimento (Intervalo Parcelas)', naoConsiderarPrazoMedio: 'Não Considerar no Cálculo do Prazo Médio',
  casasTaxa: 'Método para Limitação de Casas Decimais da Taxa', taxasCredito: '% Taxa Adm. por Parcela',
} as const;
const RB = ROTULOS_BANDEIRA;
const MARCAS: Array<keyof typeof RB> = ['gerarFinanceiroAdministradora', 'obrigarIdTransacao', 'formaPix', 'naoConsiderarDiasUteis', 'naoConsiderarPrazoMedio'];
const CODIGOS: Array<keyof typeof RB> = ['administradora', 'banco', 'planoContasTaxas', 'diasDebito', 'diasCredito'];

/** Os valores da ficha de uma bandeira, ou os padrões da bandeira nova (Ativo, Gerar Financeiro, Todos, Truncar). */
export function valoresBandeira(b: ItemCatalogo | null): Valores {
  const v = b ?? { situacao: '1', contasReceber: '1', transacao: '1', casasTaxa: '1' };
  return {
    [RB.codigo]: v.codigo ?? '', [RB.descricao]: v.descricao ?? '', [RB.empresas]: v.empresas ?? '',
    [RB.situacao]: SITUACOES_BANDEIRA_REAL[v.situacao] ?? '', [RB.contasReceber]: CONTAS_RECEBER_REAL[v.contasReceber] ?? '',
    [RB.transacao]: TRANSACOES_REAL[v.transacao] ?? '', [RB.casasTaxa]: CASAS_TAXA_REAL[v.casasTaxa] ?? '',
    [RB.taxaDebito]: comVirgula(v.taxaDebito), [RB.taxasCredito]: comVirgula(v.taxasCredito),
    ...Object.fromEntries(MARCAS.map((k) => [RB[k], sim(v[k])])), ...Object.fromEntries(CODIGOS.map((k) => [RB[k], v[k] ?? ''])),
  };
}
export const itemDaBandeira = (v: Valores): ItemCatalogo => ({
  codigo: (v[RB.codigo] ?? '').trim(), descricao: (v[RB.descricao] ?? '').trim(), situacao: codigoDaOpcao(SITUACOES_BANDEIRA_REAL, v[RB.situacao] ?? ''),
  empresas: normalizarEmpresas(v[RB.empresas] ?? ''), contasReceber: codigoDaOpcao(CONTAS_RECEBER_REAL, v[RB.contasReceber] ?? ''),
  transacao: codigoDaOpcao(TRANSACOES_REAL, v[RB.transacao] ?? ''), casasTaxa: codigoDaOpcao(CASAS_TAXA_REAL, v[RB.casasTaxa] ?? ''),
  taxaDebito: comPonto(v[RB.taxaDebito] ?? ''), taxasCredito: comPonto(v[RB.taxasCredito] ?? '').replace(/\s/g, ''),
  ...Object.fromEntries(MARCAS.map((k) => [k, marca(v[RB[k]])])), ...Object.fromEntries(CODIGOS.map((k) => [k, (v[RB[k]] ?? '').trim()])),
});
/** Conferência do Gravar (as mesmas regras da Function): Nome e as escolhas; códigos só com números; dias de 0 a 365; taxas de 0 a 100 %. */
export function conferirBandeiraReal(b: ItemCatalogo): string {
  if (!b.descricao) return 'Informe o Nome do Cartão.';
  if (b.descricao.length > 60) return 'O Nome do Cartão tem até 60 letras.';
  if (!b.situacao) return 'Escolha a Situação.';
  if (!b.contasReceber) return 'Escolha o Tipo de Contas a Receber.';
  if (!b.transacao) return 'Escolha o Tipo de Transação Permitida.';
  if (!b.casasTaxa) return 'Escolha o Método para Limitação de Casas Decimais da Taxa.';
  if (!empresasValidas(b.empresas)) return 'Empresas: os códigos das empresas separados por / (ex.: 1/3).';
  for (const k of ['administradora', 'banco', 'planoContasTaxas'] as const) if (b[k] && !/^\d{1,10}$/.test(b[k])) return `${RB[k]}: o código, só números.`;
  for (const k of ['diasDebito', 'diasCredito'] as const) if (b[k] && !(/^\d{1,3}$/.test(b[k]) && Number(b[k]) <= 365)) return `${RB[k]}: um número de 0 a 365.`;
  if (b.taxaDebito && !(/^\d{1,3}(\.\d{1,4})?$/.test(b.taxaDebito) && Number(b.taxaDebito) <= 100)) return `${RB.taxaDebito}: uma porcentagem de 0 a 100.`;
  if (!lerTaxasCredito(b.taxasCredito)) return `${RB.taxasCredito}: parcela:taxa (e :dias, se houver), separadas por ; e em ordem de parcela (ex.: 1:1,49:30;2:1,8).`;
  return '';
}
