import { SITUACOES_CENTRO } from './centrosCustoExemplo';

// Centros de Custo, Sub Centros de Custo, Situações de Títulos e Tipos de Documentos com dados reais (2026-12-08): as telas leem
// erp-catalogos/{centros-custo | subcentros-custo | situacoes-titulo | tipos-documento} (useItensCatalogo) e gravam pela Function
// erpCatalogoGravar. Aqui ficam só as regras puras (filtros, rótulos e o vínculo centro ↔ subcentro), sem Firebase, para os testes.
// Todo valor do item é texto: marca '1' ou ''; a Situação do centro e do subcentro é o código do Elevor (0, 1 ou 2).
// The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md e 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type ItemReal = Record<string, string>;
export type SituacaoConsulta = '' | 'sim' | 'nao';

export const AVISO_REAL = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real.';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const contem = (valor: string | undefined, t: string) => semAcento(valor ?? '').includes(t);
const porCodigo = (a: ItemReal, b: ItemReal) => Number(a.codigo) - Number(b.codigo);
/** O código de um valor "código - texto" (ou o próprio valor). */
export const codigoDe = (valor: string) => valor.split(' - ')[0].trim();

// ---------------- Centros e Sub Centros de Custo

/** A Situação do Elevor (0, 1 ou 2) pelo rótulo da ficha, e o contrário. */
export const rotuloSituacaoCentro = (codigo: string) => SITUACOES_CENTRO[Number(codigo)] ?? '';
export const codigoSituacaoCentro = (rotulo: string) => { const i = SITUACOES_CENTRO.indexOf(rotulo); return i < 0 ? '' : String(i); };

/** Os códigos de uma lista guardada em texto ("10,42,43"). */
export const codigosDoTexto = (texto: string | undefined) => (texto ?? '').split(',').map((c) => c.trim()).filter(Boolean);
/** A lista em texto, sem repetir e em ordem numérica (como o catálogo guarda). */
export const textoDosCodigos = (codigos: Iterable<string>) => [...new Set(codigos)].sort((a, b) => Number(a) - Number(b)).join(',');

/**
 * Consulta de Centros (e de Sub Centros): a pesquisa na descrição ou no código e a Situação (Todos, Ativos ou Inativos; ativo é
 * só a Situação 0), pelo código. `noCentro`: só os subcentros ligados a este centro (ativos ou desativados no vínculo).
 */
export function filtrarCentrosReais(itens: ItemReal[], texto: string, situacao: SituacaoConsulta, noCentro?: ItemReal | null): ItemReal[] {
  const t = semAcento(texto.trim());
  const ligados = noCentro ? new Set([...codigosDoTexto(noCentro.subcentros), ...codigosDoTexto(noCentro.subcentrosDesativados)]) : null;
  return itens.filter((i) => (!situacao || (i.situacao === '0') === (situacao === 'sim')) && (!t || contem(i.descricao, t) || i.codigo === texto.trim())
    && (!ligados || ligados.has(i.codigo))).sort(porCodigo);
}

export type VinculoSubcentro = { codigo: string; ativo: boolean };

/** Os subcentros do centro (">> Adicionar" do Elevor), em ordem do código: os do vínculo ativo e os do desativado. */
export function vinculosDoCentro(centro: ItemReal | null): VinculoSubcentro[] {
  if (!centro) return [];
  return [...codigosDoTexto(centro.subcentros).map((codigo) => ({ codigo, ativo: true })),
    ...codigosDoTexto(centro.subcentrosDesativados).map((codigo) => ({ codigo, ativo: false }))]
    .sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

/** Os campos do centro com o vínculo: as duas listas em texto. */
export const textoDosVinculos = (vinculos: VinculoSubcentro[]) => ({
  subcentros: textoDosCodigos(vinculos.filter((v) => v.ativo).map((v) => v.codigo)),
  subcentrosDesativados: textoDosCodigos(vinculos.filter((v) => !v.ativo).map((v) => v.codigo)),
});

/** Os centros a que o subcentro pertence (a ficha do subcentro mostra; o vínculo se muda na ficha do centro). */
export function centrosDoSubcentro(centros: ItemReal[], codigo: string): Array<{ centro: ItemReal; ativo: boolean }> {
  return centros.flatMap((centro) => {
    if (codigosDoTexto(centro.subcentros).includes(codigo)) return [{ centro, ativo: true }];
    if (codigosDoTexto(centro.subcentrosDesativados).includes(codigo)) return [{ centro, ativo: false }];
    return [];
  }).sort((a, b) => porCodigo(a.centro, b.centro));
}

// ---------------- Situações de Títulos

/** Os tipos especiais da situação (Tipo do Elevor); cada especial fica numa situação só. */
export const TIPOS_SITUACAO_TITULO = [
  { codigo: '0', rotulo: 'Normal' }, { codigo: '97', rotulo: 'Liquidação duvidosa' }, { codigo: '98', rotulo: 'Título descontado' },
  { codigo: '99', rotulo: 'Crédito/adiantamento' },
];
export const rotuloTipoSituacao = (codigo: string) => TIPOS_SITUACAO_TITULO.find((t) => t.codigo === codigo)?.rotulo ?? '';

/** Consulta de Situações: a pesquisa na descrição ou na abreviatura, pelo código. */
export function filtrarSituacoesReais(itens: ItemReal[], texto: string): ItemReal[] {
  const t = semAcento(texto.trim());
  return itens.filter((s) => !t || contem(s.descricao, t) || contem(s.abreviatura, t)).sort(porCodigo);
}

/** O tipo especial já usado em outra situação (a Function recusa também); vazio se pode. */
export function conferirTipoSituacao(itens: ItemReal[], codigo: string, tipo: string): string {
  if (!tipo || tipo === '0') return '';
  const outra = itens.find((s) => s.codigo !== codigo && s.tipo === tipo);
  return outra ? `O tipo ${rotuloTipoSituacao(tipo)} já é da situação ${outra.codigo} - ${outra.descricao}.` : '';
}

// ---------------- Tipos de Documentos

/** Os valores do título na Integração Contabilidade (conta1..11, historico1..11, dc1..11 do item). */
export const ITENS_CONTABEIS_REAIS = 11;
/** Como o tipo aparece na lista do Tipo de Doc. para Adiant.: código - descrição - abreviatura. */
export const rotuloTipoDocumentoReal = (t: ItemReal) => `${t.codigo} - ${t.descricao} - ${t.abreviatura}`;
export const DEBITO_CREDITO: Record<string, string> = { D: 'Débito', C: 'Crédito' };

/** Consulta de Tipos de Documentos: o Tipo escolhido (P ou R) e a pesquisa na descrição ou na abreviatura, pelo código. */
export function filtrarTiposReais(itens: ItemReal[], tipo: 'P' | 'R', texto: string): ItemReal[] {
  const t = semAcento(texto.trim());
  return itens.filter((d) => d.tipo === tipo && (!t || contem(d.descricao, t) || contem(d.abreviatura, t))).sort(porCodigo);
}

/** A abreviatura repetida no mesmo Tipo (a Function recusa também); vazio se pode. */
export function conferirAbreviaturaTipo(itens: ItemReal[], codigo: string, tipo: string, abreviatura: string): string {
  const a = abreviatura.trim().toUpperCase();
  const outro = itens.find((d) => d.codigo !== codigo && d.tipo === tipo && d.abreviatura === a);
  return outro ? `A abreviatura ${a} já é do tipo de documento ${outro.codigo} - ${outro.descricao}.` : '';
}
