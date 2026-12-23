import { orderBy, where } from 'firebase/firestore';
import { caminhosDosGrupos } from '../cadastros/definicoesCadastros';
import { avisoCheio, buscarErp, lerItens, lerPosicaoEstoque } from '../leituraErp';
import { PARTES_INDICE_PESSOAS, type EntradaPessoa } from '../pessoas/pessoasRegras';
import { PARTES_INDICE, type EntradaProduto } from '../produtos/produtosRegras';
import { buscarAcertos, buscarKardex } from './estoquesErp';
import { LIMITE_MOVIMENTOS, nomesDeEmpresas, produtosDoTexto, SEM_POSICAO } from './estoquesRegras';
import type { LinhaRel, Valores } from './relatoriosEstoque';
import {
  relAcertos, relCurvaAbc, relGiro, relKardex, relNotas, relPosicao, relSemGiro, type ContextoEstoque, type NotaRel,
} from './relatoriosEstoqueRegras';

// A leitura de cada relatório de Estoques, ao Gerar (2026-12-23). As definições chamam daqui por import() para o relatoriosEstoque.ts
// continuar sem Firebase nos testes. Cada relatório lê no máximo 5.000 movimentos ou notas (o aviso diz quando parou); as contas ficam em
// relatoriosEstoqueRegras.ts.

type Item = Record<string, string>;
type Resultado = { linhas: LinhaRel[]; aviso?: string };

const catalogo = async (nome: string): Promise<Item[]> => (await lerItens<Record<string, unknown>>('erp-catalogos', [nome]))
  .map((i) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')])));
const porCodigo = (itens: Item[]) => new Map(itens.map((i) => [i.codigo, i]));

/** Os índices de produtos e de pessoas e os catálogos de empresas e grupos (8 leituras). */
async function contexto(): Promise<ContextoEstoque> {
  const [produtos, pessoas, empresas, grupos] = await Promise.all([
    lerItens<EntradaProduto>('erp-indices', Array.from({ length: PARTES_INDICE }, (_, n) => `produtos-${n}`)),
    lerItens<EntradaPessoa>('erp-indices', Array.from({ length: PARTES_INDICE_PESSOAS }, (_, n) => `pessoas-${n}`)),
    catalogo('empresas'), catalogo('grupos-produtos'),
  ]);
  return {
    produtos: new Map(produtos.map((p) => [p.codigo, p])), pessoas: new Map(pessoas.map((p) => [p.codigo, p])),
    empresas: nomesDeEmpresas(empresas), grupos, caminhos: caminhosDosGrupos(grupos),
  };
}

/** Os movimentos do período: de um produto só, quando o texto do filtro o indica; senão, da empresa ou de todas. */
function movimentos(ctx: ContextoEstoque, f: Valores) {
  const achados = produtosDoTexto(ctx.produtos.values(), f.produto ?? '');
  return buscarKardex({ produto: achados.length === 1 ? achados[0].codigo : '', empresa: f.empresa, de: f.de, ate: f.ate });
}
const parou = (cheio: boolean) => (cheio ? `${avisoCheio(true, LIMITE_MOVIMENTOS)} O resultado só tem o que foi lido.` : undefined);

const semPosicao = (posicao: unknown[]) => (posicao.length ? undefined : SEM_POSICAO);

/** As notas pela emissão, da mais antiga à mais nova; com o tipo, pelo índice tipo + emissão. */
const buscarNotas = (f: Valores, tipo: string) => buscarErp<NotaRel>('erp-notas', [...(tipo ? [where('tipo', '==', tipo)] : []),
  ...(f.de ? [where('emissao', '>=', f.de)] : []), ...(f.ate ? [where('emissao', '<=', f.ate)] : []), orderBy('emissao')], LIMITE_MOVIMENTOS);

export async function carregarAcertos(f: Valores): Promise<Resultado> {
  const comPosicao = f.tipo === 'sem_acerto';
  const [ctx, acertos, posicao] = await Promise.all([contexto(), buscarAcertos(), comPosicao ? lerPosicaoEstoque() : []]);
  return { linhas: relAcertos(acertos.lista, posicao, ctx, f), aviso: parou(acertos.cheio) ?? (comPosicao ? semPosicao(posicao) : undefined) };
}
export async function carregarKardex(f: Valores): Promise<Resultado> {
  const ctx = await contexto();
  const { lista, cheio } = await movimentos(ctx, f);
  return { linhas: relKardex(lista, ctx, f), aviso: parou(cheio) };
}
export async function carregarPosicao(f: Valores): Promise<Resultado> {
  const [ctx, posicao] = await Promise.all([contexto(), lerPosicaoEstoque()]);
  return { linhas: relPosicao(posicao, ctx, f), aviso: semPosicao(posicao) };
}
export async function carregarGiro(f: Valores): Promise<Resultado> {
  const [ctx, posicao] = await Promise.all([contexto(), lerPosicaoEstoque()]);
  const { lista, cheio } = await movimentos(ctx, f);
  return { linhas: relGiro(lista, posicao, ctx, f), aviso: parou(cheio) ?? semPosicao(posicao) };
}
export async function carregarSemGiro(f: Valores): Promise<Resultado> {
  const [ctx, posicao] = await Promise.all([contexto(), lerPosicaoEstoque()]);
  return { linhas: relSemGiro(posicao, ctx, f), aviso: semPosicao(posicao) };
}
export async function carregarCurvaAbc(f: Valores): Promise<Resultado> {
  const [ctx, naturezas, notas] = await Promise.all([contexto(), catalogo('naturezas-operacao'), buscarNotas(f, f.dados === 'compras' ? 'E' : 'S')]);
  return { linhas: relCurvaAbc(notas.lista, porCodigo(naturezas), ctx, f), aviso: parou(notas.cheio) };
}
export async function carregarNotas(f: Valores): Promise<Resultado> {
  const [ctx, naturezas, planos, notas] = await Promise.all([
    contexto(), catalogo('naturezas-operacao'), f.planoContas === 'true' ? catalogo('plano-contas') : [], buscarNotas(f, f.tipo === 'T' ? '' : f.tipo),
  ]);
  return { linhas: relNotas(notas.lista, porCodigo(naturezas), porCodigo(planos), ctx, f), aviso: parou(notas.cheio) };
}
