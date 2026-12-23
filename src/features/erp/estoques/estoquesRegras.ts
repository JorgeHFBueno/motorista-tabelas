import { DIA_DOS_DADOS } from '../diaDosDados';
import type { EntradaEstoque } from '../leituraErp';
import type { EntradaPessoa } from '../pessoas/pessoasRegras';
import { gruposDentro, TIPOS_ESTOQUE, type EntradaProduto } from '../produtos/produtosRegras';
import { hoje } from './estoquesExemplo';

// Regras puras dos Estoques do ERP com dados reais (2026-12-23; The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md), sem Firebase, para
// os testes (tests/erp-estoques-real.test.ts): o movimento do Kardex (erp-kardex), a posição (erp-indices/estoque-0..3), a contagem
// (erp-contagens) e as contas das telas. Os dos relatórios ficam em relatoriosEstoqueRegras.ts, e as leituras em estoquesErp.ts. Campo
// ausente no documento vale vazio ou zero.

/** Quantos documentos uma leitura do Kardex ou das notas traz no máximo. */
export const LIMITE_MOVIMENTOS = 5000;

type Item = Record<string, string>;
export type MovimentoKardex = {
  codigo: string; seq: number; empresa: string; produto: string; tipoEstoque: string; terceiro?: string; chave: string; data: string;
  tipo: 'E' | 'S'; quantidade?: number; saldoApos?: number; custo?: number; custoMedioApos?: number;
  origem?: { tipo?: string; codigo?: string; numero?: string }; saldoInformado?: number; pessoa?: string; observacao?: string; usuarioElevor?: string;
};
export type ContagemErp = {
  codigo: string; empresa: string; data: string; status?: string; tipoEstoque: string; terceiro?: string; usuarioElevor?: string; movimentos?: string[];
  itens?: Array<{ produto: string; quantidade?: number; data?: string }>;
};

export const r2 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 100) / 100;
export const r4 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 10000) / 10000;
export const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const contem = (valor: string | undefined, busca: string) => semAcento(valor ?? '').includes(semAcento(busca.trim()));
/** O dia, tantos meses antes (o dia 31 cai no último do mês). */
export function mesesAntes(dia: string, meses: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m - meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 - meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}
/** O nome da empresa no catálogo, ou o código. */
export const nomesDeEmpresas = (itens: Item[]) => new Map(itens.map((e) => [e.codigo, e.descricao || e.nome || e.codigo]));

// ---------------- Produto pelo texto digitado

/** Os produtos de um texto: o código (ou "código - descrição", da lista); senão, os que têm o texto na descrição, na reduzida ou na referência. */
export function produtosDoTexto(produtos: Iterable<EntradaProduto>, texto: string): EntradaProduto[] {
  const t = texto.trim();
  if (!t) return [];
  const lista = [...produtos];
  const codigo = /^(\d+)(?: - .*)?$/.exec(t)?.[1];
  const exato = codigo ? lista.find((p) => p.codigo === codigo) : undefined;
  if (exato) return [exato];
  const busca = semAcento(t);
  return lista.filter((p) => [p.descricao, p.reduzida, p.referencia].some((v) => semAcento(v ?? '').includes(busca)));
}
export const rotuloProduto = (p: Pick<EntradaProduto, 'codigo' | 'descricao'>) => `${p.codigo} - ${p.descricao}`;

/** O produto que o texto indica, ou a mensagem do problema. */
export function resolverProduto(produtos: Iterable<EntradaProduto>, texto: string): EntradaProduto | string {
  const achados = produtosDoTexto(produtos, texto);
  if (achados.length === 1) return achados[0];
  return achados.length ? `${achados.length.toLocaleString('pt-BR')} produtos têm esse texto; escolha um da lista.` : 'Produto não encontrado.';
}

/** O filtro de produto das consultas (grupo com os de dentro, marca, tipo e código ou parte da descrição), pelo código. */
export function filtroDeProdutos(produtos: Map<string, EntradaProduto>, grupos: Item[], f: { produto?: string; grupo?: string; marca?: string; tipoProduto?: string }) {
  const dentro = f.grupo ? gruposDentro(grupos, f.grupo) : null;
  const doTexto = f.produto?.trim() ? new Set(produtosDoTexto(produtos.values(), f.produto).map((p) => p.codigo)) : null;
  if (!dentro && !doTexto && !f.marca && !f.tipoProduto) return () => true;
  return (codigo: string) => {
    const p = produtos.get(codigo);
    return Boolean(p) && (!dentro || dentro.has(p!.grupo)) && (!doTexto || doTexto.has(codigo)) && (!f.marca || p!.marca === f.marca) && (!f.tipoProduto || p!.tipo === f.tipoProduto);
  };
}

// ---------------- Kardex

export type TipoMovimentoErp = 'entrada' | 'saida' | 'acerto';
export const MOVIMENTOS_ERP: Record<TipoMovimentoErp, string> = { entrada: 'Entrada', saida: 'Saída', acerto: 'Acerto' };
/** O acerto (avulso ou de contagem) é uma entrada ou saída com essa origem; a tela o mostra à parte, como o Elevor. */
export const movimentoDe = (m: MovimentoKardex): TipoMovimentoErp =>
  (m.origem?.tipo === 'acerto' || m.origem?.tipo === 'contagem' ? 'acerto' : m.tipo === 'E' ? 'entrada' : 'saida');
/** A quantidade com sinal. */
export const delta = (m: MovimentoKardex) => (m.tipo === 'E' ? 1 : -1) * (m.quantidade ?? 0) || 0;
/** O saldo da chave antes do movimento. */
export const saldoAntes = (m: MovimentoKardex) => r4((m.saldoApos ?? 0) - delta(m));
const naOrdem = (a: MovimentoKardex, b: MovimentoKardex) => a.data.localeCompare(b.data) || a.seq - b.seq;

export function origemDoMovimento(m: MovimentoKardex): string {
  switch (m.origem?.tipo) {
    case 'nota': return `Nota ${m.origem.numero || m.origem.codigo || ''}`.trim();
    case 'producao': return `Produção OP ${m.origem.codigo ?? ''}`.trim();
    case 'contagem': return 'Contagem';
    case 'acerto': return 'Acerto';
    default: return 'Lançamento manual';
  }
}
/** A tela da nota ou da OP que fez o movimento ('' quando não há). */
export const linkDaOrigem = (m: MovimentoKardex) => (!m.origem?.codigo ? '' : m.origem.tipo === 'nota' ? `/erp/notas/${m.origem.codigo}`
  : m.origem.tipo === 'producao' ? `/erp/producoes/${m.origem.codigo}` : '');

export type FiltrosKardex = { empresa: string; grupo: string; produto: string; marca: string; de: string; ate: string; tipoEstoque: string; tipo: '' | TipoMovimentoErp };
/** Os últimos 12 meses do backup. */
export const FILTROS_KARDEX: FiltrosKardex = { empresa: '', grupo: '', produto: '', marca: '', de: mesesAntes(DIA_DOS_DADOS, 12), ate: '', tipoEstoque: '1', tipo: '' };

/** O problema da pesquisa ('' quando pode): sem produto, só um período de até 3 meses (cerca de 1.500 movimentos por mês). */
export function problemaDoKardex(f: FiltrosKardex): string {
  if (f.de && f.ate && f.de > f.ate) return 'A data inicial é maior que a final.';
  if (f.produto) return '';
  return !f.de || (f.ate || hoje()) > mesesAntes(f.de, -3) ? 'Escolha o produto, ou um período de até 3 meses para ver todos os do filtro.' : '';
}

export type BlocoKardex = {
  chave: string; produto: string; empresa: string; tipoEstoque: string; terceiro: string;
  /** O saldo antes do primeiro movimento lido (o do período), mesmo quando o filtro de Tipo o esconde. */
  anterior: number; movimentos: MovimentoKardex[];
};
/**
 * Os movimentos por chave de saldo (produto, empresa, tipo de estoque e terceiro), cada uma na ordem da data e do `seq`: o saldo corre
 * dentro da chave, e nunca se misturam duas. `ordem` dá o texto que ordena os produtos (a descrição).
 */
export function blocosDoKardex(
  movimentos: MovimentoKardex[], f: { empresa?: string; tipoEstoque?: string; tipo?: string }, passa: (produto: string) => boolean = () => true,
  ordem: (produto: string) => string = (p) => p,
): BlocoKardex[] {
  const porChave = new Map<string, MovimentoKardex[]>();
  for (const m of movimentos) {
    if ((f.empresa && m.empresa !== f.empresa) || (f.tipoEstoque && m.tipoEstoque !== f.tipoEstoque) || !passa(m.produto)) continue;
    const lista = porChave.get(m.chave);
    if (lista) lista.push(m); else porChave.set(m.chave, [m]);
  }
  return [...porChave].map(([chave, lista]) => {
    lista.sort(naOrdem);
    const { produto, empresa, tipoEstoque, terceiro = '' } = lista[0];
    return { chave, produto, empresa, tipoEstoque, terceiro, anterior: saldoAntes(lista[0]), movimentos: f.tipo ? lista.filter((m) => movimentoDe(m) === f.tipo) : lista };
  }).filter((b) => b.movimentos.length)
    .sort((a, b) => ordem(a.produto).localeCompare(ordem(b.produto), 'pt-BR') || Number(a.produto) - Number(b.produto) || Number(a.empresa) - Number(b.empresa)
      || a.tipoEstoque.localeCompare(b.tipoEstoque) || Number(a.terceiro) - Number(b.terceiro));
}

export type NomesEstoque = { produtos: Map<string, EntradaProduto>; empresas: Map<string, string>; pessoas: Map<string, EntradaPessoa> };
export const nomeTerceiro = (codigo: string | undefined, pessoas: Map<string, EntradaPessoa>) => (codigo ? pessoas.get(codigo)?.nome ?? `Pessoa ${codigo}` : '');
/** "10006 - CIMENTO (KG) · LEDUR · Retirado · Cliente": de quem é o saldo. */
export function rotuloDaChave(b: Pick<BlocoKardex, 'produto' | 'empresa' | 'tipoEstoque' | 'terceiro'>, n: NomesEstoque): string {
  const p = n.produtos.get(b.produto);
  return [`${b.produto} - ${p?.descricao ?? '(fora do cadastro)'}${p?.unidade ? ` (${p.unidade})` : ''}`, n.empresas.get(b.empresa) ?? `Empresa ${b.empresa}`,
    TIPOS_ESTOQUE[b.tipoEstoque] ?? `Estoque ${b.tipoEstoque}`, nomeTerceiro(b.terceiro, n.pessoas)].filter(Boolean).join(' · ');
}

// ---------------- Posição de estoque

export const SEM_POSICAO = 'A posição de estoque ainda não foi gerada: os saldos aparecem vazios.';

export const chaveDaPosicao = (e: Pick<EntradaEstoque, 'produto' | 'empresa' | 'tipo' | 'cliente'>) => `${e.produto}|${e.empresa}|${e.tipo}|${e.tipo === '1' ? '' : e.cliente ?? ''}`;

/**
 * A posição de uma empresa no fim do dia `dia`, a partir da posição atual e dos movimentos dela depois do dia (todos): onde houve movimento,
 * vale o saldo de antes do primeiro; o resto não mudou. O custo médio é o atual. As últimas datas depois do dia ficam vazias.
 */
export function posicaoNaData(posicao: EntradaEstoque[], depois: MovimentoKardex[], empresa: string, dia: string): EntradaEstoque[] {
  const primeiro = new Map<string, MovimentoKardex>();
  const ultimo = new Map<string, MovimentoKardex>();
  for (const m of depois.filter((x) => x.empresa === empresa && x.data > dia).sort(naOrdem)) {
    if (!primeiro.has(m.chave)) primeiro.set(m.chave, m);
    ultimo.set(m.chave, m);
  }
  const ate = (d: string) => (d && d <= dia ? d : '');
  const vistas = new Set<string>();
  const linhas = posicao.filter((e) => e.empresa === empresa).map((e) => {
    const chave = chaveDaPosicao(e);
    vistas.add(chave);
    const m = primeiro.get(chave);
    return { ...e, saldo: m ? saldoAntes(m) : e.saldo, ultimaEntrada: ate(e.ultimaEntrada), ultimaSaida: ate(e.ultimaSaida), ultimaCompra: ate(e.ultimaCompra) };
  });
  for (const [chave, m] of primeiro) {
    const saldo = saldoAntes(m);
    if (vistas.has(chave) || !saldo) continue;
    const u = ultimo.get(chave)!;
    linhas.push({
      produto: m.produto, empresa, tipo: m.tipoEstoque, cliente: m.terceiro ?? '', saldo, custo: u.custo ?? 0, custoMedio: u.custoMedioApos ?? 0,
      minimo: 0, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '',
    });
  }
  return linhas;
}

export type LinhaEstoque = EntradaEstoque & { p: EntradaProduto; caminho: string };
export type FiltroTexto = 'codigo' | 'referencia' | 'descricao' | 'descricao_reduzida' | 'ncm';
export type FiltrosConferencia = Record<FiltroTexto, string> & {
  empresa: string; tipoEstoque: string; grupo: string; marca: string; produto: string; qualquer: string; componente: string; saldo: string; tipoProduto: string;
  abaixoMinimo: boolean; acimaMaximo: boolean; agrupamento: string; situacao: string; ordem: string;
};
const semCadastro = (codigo: string): EntradaProduto => ({
  codigo, descricao: '(fora do cadastro)', reduzida: '', referencia: '', ncm: '', unidade: '', grupo: '', marca: '', tipo: 'outro', ativo: true, custo: 0, preco: 0, estoque: 0,
});
const ORDENS: Record<string, (l: LinhaEstoque) => string> = {
  marca: (l) => l.p.marca, ultima_compra: (l) => l.ultimaCompra, descricao: (l) => l.p.descricao, referencia: (l) => l.p.referencia, descricao_reduzida: (l) => l.p.reduzida,
};
const passaSaldo = (v: number, s: string) => !s || (s === 'positivo' ? v > 0 : s === 'negativo' ? v < 0 : s === 'zero' ? v === 0 : v !== 0);

/**
 * As linhas da Conferência: a posição juntada com o cadastro. O índice só tem as chaves com saldo, mínimo ou máximo; por isso, o filtro
 * Zerado acrescenta os produtos sem nenhuma linha na empresa e no tipo escolhidos (menos os serviços). `usam` são os produtos do filtro Componente.
 */
export function linhasConferencia(
  posicao: EntradaEstoque[], produtos: Map<string, EntradaProduto>, grupos: Item[], caminhos: Map<string, string>, f: FiltrosConferencia, usam: Set<string> | null = null,
): LinhaEstoque[] {
  const doEscopo = posicao.filter((e) => e.tipo === f.tipoEstoque && (!f.empresa || e.empresa === f.empresa));
  if (f.saldo === 'zero') {
    const com = new Set(doEscopo.map((e) => e.produto));
    for (const p of produtos.values()) {
      if (com.has(p.codigo) || p.tipo === 'servico') continue;
      doEscopo.push({ produto: p.codigo, empresa: f.empresa, tipo: f.tipoEstoque, cliente: '', saldo: 0, custo: 0, custoMedio: 0, minimo: 0, maximo: 0, ultimaEntrada: '', ultimaSaida: '', ultimaCompra: '' });
    }
  }
  const dentro = f.grupo ? gruposDentro(grupos, f.grupo) : null;
  const passa = (l: LinhaEstoque) => {
    const { p } = l;
    const textos: Array<[string, string]> = [[f.codigo, p.codigo], [f.referencia, p.referencia], [f.descricao, p.descricao], [f.descricao_reduzida, p.reduzida], [f.ncm, p.ncm]];
    return passaSaldo(l.saldo, f.saldo) && (!dentro || dentro.has(p.grupo)) && (!f.marca || p.marca === f.marca)
      && (!f.tipoProduto || p.tipo === f.tipoProduto) && (f.situacao === 'todos' || p.ativo === (f.situacao === 'ativos')) && (!usam || usam.has(p.codigo))
      && (!f.produto.trim() || contem(p.codigo, f.produto) || contem(p.descricao, f.produto))
      && (!f.qualquer.trim() || [p.codigo, p.descricao, p.reduzida, p.referencia, p.ncm, l.caminho, p.marca].some((v) => contem(v, f.qualquer)))
      && textos.every(([busca, valor]) => !busca.trim() || contem(valor, busca))
      && (!f.abaixoMinimo || (l.minimo > 0 && l.saldo < l.minimo)) && (!f.acimaMaximo || (l.maximo > 0 && l.saldo > l.maximo));
  };
  const ordem = ORDENS[f.ordem];
  return doEscopo.map((e) => {
    const p = produtos.get(e.produto) ?? semCadastro(e.produto);
    return { ...e, p, caminho: caminhos.get(p.grupo) ?? p.grupo };
  }).filter(passa).sort((a, b) => (f.agrupamento === 'grupo' ? a.caminho.localeCompare(b.caminho, 'pt-BR') : 0)
    || (ordem ? ordem(a).localeCompare(ordem(b), 'pt-BR') : Number(a.produto) - Number(b.produto)) || a.p.descricao.localeCompare(b.p.descricao, 'pt-BR')
    || Number(a.produto) - Number(b.produto) || Number(a.empresa) - Number(b.empresa) || Number(a.cliente) - Number(b.cliente));
}

// ---------------- Contagens

/** O primeiro código dos movimentos e das contagens que nascem no ERP. */
export const PRIMEIRO_DO_ERP = 1_000_000;
export const doErp = (codigo: string) => Number(codigo) >= PRIMEIRO_DO_ERP;
/**
 * O status da contagem é um código do Elevor (3 em 14, 0 em 3). A tela dele lista Aberto, Enviado, Listado Divergentes e Estoque
 * Atualizado, o que sugere 0 = Aberto e 3 = Estoque Atualizado, mas nada confirma a ordem: nas dele, a tela mostra o código. A contagem que
 * nasce no ERP usa os mesmos dois códigos, com esse significado.
 */
export const statusDaContagem = (status: string | undefined, codigo = '') => (!status ? '' : !doErp(codigo) ? `Código ${status} do Elevor` : status === '0' ? 'Aberto' : 'Estoque Atualizado');
export const AJUDA_STATUS = 'O Elevor guarda só o código. As opções da tela dele são Aberto, Enviado, Listado Divergentes e Estoque Atualizado; a ligação de cada código com elas ainda não foi confirmada.';

export type FiltrosContagens = { empresa: string; codigo: string; de: string; ate: string; usuario: string };
export const filtrarContagens = (lista: ContagemErp[], f: FiltrosContagens) => lista.filter((c) => (!f.empresa || c.empresa === f.empresa)
  && (!f.codigo.trim() || c.codigo === f.codigo.trim()) && (!f.de || c.data >= f.de) && (!f.ate || c.data <= f.ate)
  && (!f.usuario.trim() || c.usuarioElevor === f.usuario.trim())).sort((a, b) => Number(b.codigo) - Number(a.codigo));

export const TITULO_COMPARACAO = 'comparados com a posição atual, e não com o saldo do dia da contagem';
/** O contado (somado por produto) contra a posição atual da mesma empresa e tipo de estoque. */
export function compararContagem(c: ContagemErp, posicao: EntradaEstoque[]) {
  const contado = new Map<string, number>();
  for (const i of c.itens ?? []) contado.set(i.produto, r4((contado.get(i.produto) ?? 0) + (i.quantidade ?? 0)));
  return [...contado].map(([produto, quantidade]) => {
    const sistema = r4(posicao.filter((e) => e.produto === produto && e.empresa === c.empresa && e.tipo === c.tipoEstoque).reduce((t, e) => t + e.saldo, 0));
    return { contagem: c.codigo, produto, quantidade, sistema, diferenca: r4(quantidade - sistema) };
  });
}
