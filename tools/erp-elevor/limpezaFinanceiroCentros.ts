/* Limpeza de Centros de Custo, Sub Centros de Custo, Situações de Títulos e Tipos de Documentos (2026-12-08; The Manuscript,
 * 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para erp"): cada cadastro vira um catálogo pequeno erp-catalogos/{catálogo}
 * = { itens }, com todo valor em texto (marca: '1' ou ''), no formato que a Function erpCatalogoGravar aceita sem mudar (espaços
 * repetidos fora, maiúsculas). O código é o Cod do Elevor (o do item novo vem da Function). Funções puras: o limpar.ts lê as 360-*,
 * chama a conversão e grava. */
import type { Linha } from './bruto360';

export type ItemCatalogo = Record<string, string>;

const texto = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
const codigo = (v: unknown) => String(v ?? '').trim();
/** Código de outro cadastro: 0, vazio ou nulo é "nenhum". */
const codigoOuVazio = (v: unknown) => { const s = codigo(v); return ['', '0', 'null'].includes(s) ? '' : s; };
const marca = (v: unknown) => (v === true || v === 1 || v === '1' || v === 'true' ? '1' : '');
const porCodigo = (a: ItemCatalogo, b: ItemCatalogo) => Number(a.codigo) - Number(b.codigo);

/** Confere o código (só números, sem repetir) e a descrição de cada item. */
function conferirCodigos(nome: string, itens: ItemCatalogo[]) {
  const vistos = new Set<string>();
  for (const i of itens) {
    if (!/^\d+$/.test(i.codigo)) throw new Error(`${nome}: Cod inválido (${i.codigo}).`);
    if (vistos.has(i.codigo)) throw new Error(`${nome}: Cod repetido (${i.codigo}).`);
    vistos.add(i.codigo);
    if (!i.descricao) throw new Error(`${nome}: ${i.codigo} sem descrição.`);
  }
}

/** A Situação de três estados do Elevor (centro e subcentro): 0 Ativo, 1 desativado só para novos lançamentos, 2 também para relatórios. */
function situacao(nome: string, cod: string, v: unknown): string {
  const s = codigo(v);
  if (!/^[012]$/.test(s)) throw new Error(`${nome}: ${cod} com Situação ${s || 'vazia'}.`);
  return s;
}

/** Lista de códigos em texto, em ordem numérica e separados por vírgula (o item do catálogo só guarda texto). */
export const textoDeCodigos = (codigos: Iterable<string>) => [...codigos].sort((a, b) => Number(a) - Number(b)).join(',');

// ---------------- Sub Centros de Custo

/**
 * 360-sub-centros-custo → erp-catalogos/subcentros-custo: { codigo, descricao, situacao }. Os centros a que o subcentro pertence
 * ficam no centro (subcentros). Saem o CodAgroEmpreendimentos (nulo em todos) e a DataUltimaAlteracao (o documento tem a sua).
 */
export function subcentrosDoElevor(linhas: Linha[]): ItemCatalogo[] {
  const itens = linhas.map((l) => {
    const cod = codigo(l.Cod);
    return { codigo: cod, descricao: texto(l.Descricao), situacao: situacao('Sub Centros de Custo', cod, l.Situacao) };
  });
  conferirCodigos('Sub Centros de Custo', itens);
  return itens.sort(porCodigo);
}

// ---------------- Centros de Custo

/**
 * 360-centros-custo e o vínculo 360-centros-custo-sub-centros-custo → erp-catalogos/centros-custo:
 * { codigo, descricao, situacao, subcentros, subcentrosDesativados }. O vínculo (">> Adicionar" do Elevor) entra no centro: os
 * subcentros com o vínculo ativo (Situacao 0) e os com o vínculo desativado (Situacao 1), cada lista com os códigos separados por
 * vírgula. Um subcentro pode estar em mais de um centro (as obras são os subcentros do centro 4). Saem o CentroCustoIntegracao
 * (nulo em todos), a DataUltimaAlteracao e o Cod do vínculo. O cod do centro vem em minúsculas no Elevor.
 */
export function centrosCustoDoElevor(centros: Linha[], vinculos: Linha[], subcentros?: Linha[]): ItemCatalogo[] {
  const nome = 'Centros de Custo';
  const ativos = new Map<string, Set<string>>();
  const desativados = new Map<string, Set<string>>();
  const itens = centros.map((l) => {
    const cod = codigo(l.cod ?? l.Cod);
    ativos.set(cod, new Set());
    desativados.set(cod, new Set());
    return { codigo: cod, descricao: texto(l.Descricao), situacao: situacao(nome, cod, l.Situacao) };
  });
  conferirCodigos(nome, itens);
  const existentes = subcentros ? new Set(subcentros.map((s) => codigo(s.Cod))) : null;
  for (const v of vinculos) {
    const centro = codigo(v.CodCentrosCusto);
    const sub = codigo(v.CodSubCentrosCusto);
    if (!ativos.has(centro)) throw new Error(`${nome}: vínculo com o centro ${centro}, que não existe.`);
    if (!/^\d+$/.test(sub)) throw new Error(`${nome}: vínculo do centro ${centro} sem subcentro.`);
    if (existentes && !existentes.has(sub)) throw new Error(`${nome}: vínculo do centro ${centro} com o subcentro ${sub}, que não existe.`);
    if (ativos.get(centro)!.has(sub) || desativados.get(centro)!.has(sub)) throw new Error(`${nome}: subcentro ${sub} repetido no centro ${centro}.`);
    const s = codigo(v.Situacao);
    if (s === '0') ativos.get(centro)!.add(sub);
    else if (s === '1') desativados.get(centro)!.add(sub);
    else throw new Error(`${nome}: vínculo do centro ${centro} com o subcentro ${sub} com Situação ${s || 'vazia'}.`);
  }
  return itens.map((i) => ({ ...i, subcentros: textoDeCodigos(ativos.get(i.codigo)!), subcentrosDesativados: textoDeCodigos(desativados.get(i.codigo)!) }))
    .sort(porCodigo);
}

// ---------------- Situações de Títulos

/** Os tipos especiais da situação do título (Tipo do Elevor); 0 é a situação comum. */
export const TIPOS_SITUACAO_TITULO: Record<string, string> = {
  0: 'Normal', 97: 'Liquidação duvidosa', 98: 'Título descontado', 99: 'Crédito/adiantamento',
};

/**
 * 360-financeiro-titulos-situacao → erp-catalogos/situacoes-titulo: { codigo, descricao, abreviatura, tipo, ativo }. `tipo` é o
 * Tipo do Elevor (0, 97, 98 ou 99; cada especial numa situação só). Saem as contas de liquidação duvidosa e de títulos descontados
 * (CodBaixa/CodEnvioLiquidacaoDuvidosaC/D e CodPlanoContasTitulosDescontados, nulas em todas) e o NaoConsiderarLimiteCredito
 * (falso em todas). A "situação padrão do título novo" da demonstração não existe no Elevor.
 */
export function situacoesTituloDoElevor(linhas: Linha[]): ItemCatalogo[] {
  const nome = 'Situações de Títulos';
  const itens = linhas.map((l) => ({
    codigo: codigo(l.Cod), descricao: texto(l.Descricao), abreviatura: texto(l.Abreviatura), tipo: codigo(l.Tipo) || '0', ativo: marca(l.Ativo),
  }));
  conferirCodigos(nome, itens);
  for (const i of itens) {
    if (!(i.tipo in TIPOS_SITUACAO_TITULO)) throw new Error(`${nome}: ${i.codigo} com Tipo ${i.tipo}.`);
    if (i.abreviatura.length > 6) throw new Error(`${nome}: ${i.codigo} com abreviatura de mais de 6 letras.`);
    const outra = itens.find((o) => o !== i && o.tipo !== '0' && o.tipo === i.tipo);
    if (outra) throw new Error(`${nome}: Tipo ${i.tipo} em ${i.codigo} e ${outra.codigo}.`);
  }
  return itens.sort(porCodigo);
}

// ---------------- Tipos de Documentos

/** Quantos valores do título a Integração Contabilidade lança (CodPlanoContas1..11, CodHistoricos1..11, Tipo1..11 do Elevor). */
export const ITENS_CONTABEIS_ELEVOR = 11;

/**
 * 360-financeiro-tipo-documentos → erp-catalogos/tipos-documento: { codigo, tipo (P Pagar, R Receber), abreviatura, descricao, ativo,
 * conta1..11, historico1..11, dc1..11 (D ou C), conta1CP, historico1CP, naoGerarApropriacao, naoGerarBaixa, tipoAdiantamento }.
 * Conta e histórico são os códigos do plano de contas e dos históricos (0 do Elevor = vazio). Saem o
 * CodTipoDocumentoLivroCaixaDigitalProdutorRural e o CodFinanceiroTitulosSituacaoAdiantamento (0 em todos) e o SemDesembolso e o
 * NaoObrigaPlanoContas (nulos em todos).
 */
export function tiposDocumentoDoElevor(linhas: Linha[]): ItemCatalogo[] {
  const nome = 'Tipos de Documentos';
  const itens = linhas.map((l) => {
    const item: ItemCatalogo = {
      codigo: codigo(l.Cod), tipo: codigo(l.TipoLancamento).toUpperCase(), abreviatura: texto(l.Abreviatura), descricao: texto(l.Descricao), ativo: marca(l.Ativo),
    };
    for (let n = 1; n <= ITENS_CONTABEIS_ELEVOR; n++) {
      item[`conta${n}`] = codigoOuVazio(l[`CodPlanoContas${n}`]);
      item[`historico${n}`] = codigoOuVazio(l[`CodHistoricos${n}`]);
      item[`dc${n}`] = codigo(l[`Tipo${n}`]).toUpperCase();
    }
    item.conta1CP = codigoOuVazio(l.CodPlanoContas1CP);
    item.historico1CP = codigoOuVazio(l.CodHistoricos1CP);
    item.naoGerarApropriacao = marca(l.NaoGerarContabilidadeApropriacaoTitulo);
    item.naoGerarBaixa = marca(l.NaoGerarContabilidadeRecebimentoPagamentoTitulo);
    item.tipoAdiantamento = codigoOuVazio(l.CodFinanceiroTipoDocumentosAdiantamento);
    return item;
  });
  conferirCodigos(nome, itens);
  const codigos = new Set(itens.map((i) => i.codigo));
  for (const i of itens) {
    if (i.tipo !== 'P' && i.tipo !== 'R') throw new Error(`${nome}: ${i.codigo} com TipoLancamento ${i.tipo || 'vazio'}.`);
    if (!i.abreviatura || i.abreviatura.length > 6) throw new Error(`${nome}: ${i.codigo} sem abreviatura ou com mais de 6 letras.`);
    const outra = itens.find((o) => o !== i && o.tipo === i.tipo && o.abreviatura === i.abreviatura);
    if (outra) throw new Error(`${nome}: abreviatura ${i.abreviatura} em ${i.codigo} e ${outra.codigo}.`);
    for (const [campo, valor] of Object.entries(i)) {
      if (/^(conta|historico)/.test(campo) && valor && !/^\d+$/.test(valor)) throw new Error(`${nome}: ${i.codigo} com ${campo} ${valor}.`);
      if (campo.startsWith('dc') && valor && valor !== 'D' && valor !== 'C') throw new Error(`${nome}: ${i.codigo} com ${campo} ${valor}.`);
    }
    if (i.tipoAdiantamento === i.codigo) throw new Error(`${nome}: ${i.codigo} é o tipo de adiantamento de si mesmo.`);
    if (i.tipoAdiantamento && !codigos.has(i.tipoAdiantamento)) {
      throw new Error(`${nome}: ${i.codigo} aponta para o tipo de adiantamento ${i.tipoAdiantamento}, que não existe.`);
    }
  }
  return itens.sort(porCodigo);
}
