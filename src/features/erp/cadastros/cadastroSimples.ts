import { ehLista, type Campo, type Item } from '../camposFicha';

// Cadastros simples do ERP em demonstração (2026-11-30): uma consulta e uma ficha guiadas por definição, como o motor de cadastros
// do ERP do Samuel (server/src/erp/cadastros/*.ts com web/src/erp/cadastros/ConsultaCadastro.tsx e FichaCadastro.tsx), para os
// cadastros que são só uma lista de campos: em /erp/cad/:cadastro e /erp/cad/:cadastro/:id. As definições (campos, filtros,
// colunas, dados de exemplo e conferência) ficam em definicoesCadastros.ts. Cada registro guarda os valores pelo rótulo do campo,
// que é o que a ficha mostra. Demonstração: Gravar confere e só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export type Valores = Record<string, string>;
/** `listas`: as linhas de cada lista da ficha, pela chave `inicial` da lista (como o Status Anterior/Posterior do Configurador de Status). */
/** `id`: o código (número) na demonstração; no catálogo real, o valor da chave (a Sigla da Unidade). */
export type Registro = { id: number | string; valores: Valores; listas?: Record<string, string[][]> };
export type OpcaoFiltro = { valor: string; rotulo: string };
/** Filtro da consulta sobre um campo: igual (rádio ou lista) ou contém (texto). */
export type FiltroDef = { rotulo: string; campo: string; tipo: 'radio' | 'opcoes' | 'texto'; opcoes?: OpcaoFiltro[]; padrao?: string; largura?: number };
export type ColunaDef = { rotulo: string; valor: (r: Registro) => string; num?: true; link?: true; negrito?: true };
export type DefCadastro = {
  /** O pedaço da rota (/erp/cad/<id>). */
  id: string;
  titulo: string; tituloFicha: string; singular: string; feminino?: true; elevor?: string; aviso: string; ajuda?: string;
  /** Caixa Pesquisa (rótulo e os campos em que procura); sem ela, null. */
  pesquisa: { rotulo: string; campos: string[]; largura?: number } | null;
  /** Filtro pelo código (Cod), exato. */
  filtroCodigo?: true;
  filtros?: FiltroDef[];
  /** Os filtros na mesma linha e os botões embaixo (Cidades, Máquinas). */
  emLinha?: true;
  /** Situação pelo campo Ativo (Todos, Ativos, Inativos); `campo`/`ativo`: outro campo e o valor que é ativo (a Situação do Configurador de Status). */
  situacao?: { padrao: '' | 'sim' | 'nao'; campo?: string; ativo?: string };
  colunas: ColunaDef[];
  negrito?: true;
  campos?: Item[];
  /** Campos acima das abas (como o Tipo e a Descrição da Natureza de Operação). */
  topo?: Item[];
  abas?: Array<[string, Item[]]>;
  /** Valores do novo (os padrões do ERP). */
  novo: Valores;
  registros: Registro[];
  ordem: (a: Registro, b: Registro) => number;
  obrigatorios: string[];
  /** Tamanho máximo (letras) por campo. */
  tamanhos?: Record<string, number>;
  /** Faixa por campo numérico ([mínimo, máximo]; sem máximo, só o mínimo, como o Percentual das Tabelas de Preços). */
  faixas?: Record<string, [number, number] | [number]>;
  /** A consulta é uma tela própria (como a das Projeções): o Consultar da ficha vai para ela e não há consulta em /erp/cad/<id>. */
  consulta?: string;
  /** Botões de ação da ficha de um registro gravado (o Gerar Títulos da projeção): na demonstração, só avisam; `esconder` some com o botão. */
  acoes?: Array<{ rotulo: string; aviso: string; esconder?: (r: Registro) => boolean }>;
  /**
   * Cadastro já com dados reais (limpeza de 360 para erp, 2026-12-07): os registros vêm do documento erp-catalogos/<catalogo>
   * (lista `itens`) e o Gravar vai para a Function erpCatalogoGravar. `chave`: o rótulo do campo que identifica o registro (não
   * muda depois de gravado e aparece no lugar do Código); `campos`: o rótulo na ficha → o campo do item. `codigos`: os campos de
   * opções "código - texto" de que o item guarda só o código (a Família do grupo); `opcoes`: as opções que vêm do próprio catálogo
   * (o Grupo Pai), pelo rótulo. `mapas`: as opções pelo código do Elevor (o item guarda o código, a ficha mostra o texto).
   * `deOutros`: opções "código - descrição" de outro catálogo (o item guarda o código; `filtro` escolhe os itens). Sem configurar:
   * a caixa vai para o item como '1' ou vazio, e a porcentagem e o valor com ponto (na ficha, com vírgula). `soConsulta`: a Function ainda
   * não grava este catálogo, e a consulta e a ficha ficam sem Novo, Gravar e Excluir.
   */
  real?: {
    catalogo: string; chave: string; campos: Record<string, string>; codigos?: string[];
    opcoes?: (itens: Array<Record<string, string>>) => Record<string, string[]>;
    mapas?: Record<string, Record<string, string>>;
    deOutros?: Record<string, { catalogo: string; filtro?: (item: Record<string, string>) => boolean }>;
    soConsulta?: true;
  };
};

export const SITUACOES_CADASTRO = [{ valor: '', rotulo: 'Todos' }, { valor: 'sim', rotulo: 'Ativos' }, { valor: 'nao', rotulo: 'Inativos' }] as const;
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const ativo = (r: Registro) => r.valores.Ativo === 'Sim';

/** Todos os campos da definição (as abas juntas), sem as listas. */
export function camposDe(def: DefCadastro): Campo[] {
  const itens: Item[] = [...(def.topo ?? []), ...(def.abas ? def.abas.flatMap(([, i]) => i) : def.campos ?? [])];
  return itens.filter((i): i is Campo => !ehLista(i));
}

export type FiltroAplicado = { texto: string; codigo: string; situacao: string; campos: Valores };
export const filtroInicial = (def: DefCadastro): FiltroAplicado => ({
  texto: '', codigo: '', situacao: def.situacao?.padrao ?? '', campos: Object.fromEntries((def.filtros ?? []).map((f) => [f.campo, f.padrao ?? ''])),
});

/** A consulta: pesquisa (contém, sem acento), código exato, filtros dos campos (texto contém; rádio/lista igual) e situação. */
export function filtrarCadastro(def: DefCadastro, f: FiltroAplicado) {
  const t = semAcento(f.texto.trim());
  return def.registros.filter((r) => (!t || (def.pesquisa?.campos ?? []).some((c) => semAcento(r.valores[c] ?? '').includes(t)))
    && (!f.codigo.trim() || String(r.id) === f.codigo.trim())
    && (def.filtros ?? []).every((fl) => {
      const v = (f.campos[fl.campo] ?? '').trim();
      if (!v) return true;
      return fl.tipo === 'texto' ? semAcento(r.valores[fl.campo] ?? '').includes(semAcento(v)) : (r.valores[fl.campo] ?? '') === v;
    })
    && (!f.situacao || (def.situacao?.campo ? r.valores[def.situacao.campo] === def.situacao.ativo : ativo(r)) === (f.situacao === 'sim'))).sort(def.ordem);
}

/** Conferência do Gravar, como o motor do ERP: obrigatórios, tamanhos e faixas numéricas ("1.234,5" ou "1234.5"). */
export function conferirCadastro(def: DefCadastro, v: Valores): string {
  for (const c of def.obrigatorios) if (!(v[c] ?? '').trim()) return `Informe ${c}.`;
  for (const [c, max] of Object.entries(def.tamanhos ?? {})) if ((v[c] ?? '').trim().length > max) return `${c}: até ${max} letras.`;
  for (const [c, [min, max]] of Object.entries(def.faixas ?? {})) {
    const s = (v[c] ?? '').trim();
    if (!s) continue;
    const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
    if (max === undefined) {
      if (!Number.isFinite(n)) return `${c}: informe um número.`;
      if (n < min) return `${c}: no mínimo ${min.toLocaleString('pt-BR')}.`;
      continue;
    }
    if (!Number.isFinite(n) || n < min || n > max) return `${c}: um número de ${min.toLocaleString('pt-BR')} a ${max.toLocaleString('pt-BR')}.`;
  }
  return '';
}

/** Lê da ficha o valor de cada campo da definição (texto/lista pelo rótulo, rádio pela opção marcada, caixa como "Sim"). */
export const lerFicha = (form: HTMLFormElement, def: DefCadastro): Valores => lerCampos(form, camposDe(def));

/** Lê da ficha o valor de cada campo (o mesmo do lerFicha, para fichas que não são cadastro simples, como a de Produtos). */
export function lerCampos(form: HTMLFormElement, campos: Campo[]): Valores {
  const v: Valores = {};
  for (const c of campos) {
    if (c.tipo === 'radio') {
      const i = [...form.querySelectorAll<HTMLInputElement>('input[type="radio"]')].filter((x) => x.name === c.rotulo).findIndex((x) => x.checked);
      v[c.rotulo] = i >= 0 ? c.opcoes?.[i] ?? '' : '';
    } else if (c.tipo === 'caixa') {
      const rotulo = [...form.querySelectorAll('label.opcao')].find((l) => l.textContent?.trim() === c.rotulo);
      v[c.rotulo] = rotulo?.querySelector('input')?.checked ? 'Sim' : '';
    } else {
      const el = [...form.querySelectorAll<HTMLInputElement>('[aria-label]')].find((x) => x.getAttribute('aria-label') === c.rotulo);
      v[c.rotulo] = el?.value ?? '';
    }
  }
  return v;
}

/** O código de um valor "código - texto" (ou o próprio valor). */
const codigoDe = (valor: string) => valor.split(' - ')[0].trim();
type ItemTexto = Record<string, string>;
const comoTexto = (lidos: unknown): ItemTexto[] => (Array.isArray(lidos) ? lidos : []).filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object')
  .map((i) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')])));
const numerico = (c: Campo | undefined) => c?.tipo === 'percentual' || c?.tipo === 'moeda';
/** A opção "código - descrição" de um item de outro catálogo. */
const opcaoDeOutro = (i: ItemTexto) => [i.codigo, i.descricao].filter(Boolean).join(' - ');

/** Os catálogos que a definição lê: o dela e os das opções de outros catálogos. */
export const catalogosDaDefinicao = (def: DefCadastro): string[] =>
  (def.real ? [...new Set([def.real.catalogo, ...Object.values(def.real.deOutros ?? {}).map((o) => o.catalogo)])] : []);

/**
 * A definição de um catálogo real com os itens do documento: as opções que vêm do catálogo (`opcoes`), dos `mapas` e dos outros
 * catálogos (`outros`, os itens lidos pelo nome do catálogo) e um registro por item, identificado pela chave (os rótulos da ficha a
 * partir dos campos do item: nos `codigos` e nos `deOutros`, a opção "código - texto" do código; nos `mapas`, o texto do código;
 * caixa 'Sim'; porcentagem e valor com vírgula). O valor que não está nas opções (um código que sumiu do outro catálogo, um código
 * fora da tabela) entra como opção, para a ficha mostrar o que está gravado e gravar de novo sem perder.
 */
export function defDoCatalogo(def: DefCadastro, lidos: unknown, outros: Record<string, unknown> = {}): DefCadastro {
  const real = def.real;
  if (!real) return def;
  const itens = comoTexto(lidos);
  const opcoes: Record<string, string[]> = {
    ...real.opcoes?.(itens),
    ...Object.fromEntries(Object.entries(real.mapas ?? {}).map(([rotulo, mapa]) => [rotulo, Object.values(mapa)])),
    ...Object.fromEntries(Object.entries(real.deOutros ?? {}).map(([rotulo, o]) => [rotulo,
      comoTexto(o.catalogo === real.catalogo ? lidos : outros[o.catalogo]).filter((i) => !o.filtro || o.filtro(i))
        .sort((a, b) => Number(a.codigo) - Number(b.codigo)).map(opcaoDeOutro)])),
  };
  const comOpcoes = <T extends Item>(lista: T[]) => lista.map((i) => (!ehLista(i) && opcoes[i.rotulo] ? { ...i, opcoes: opcoes[i.rotulo] } : i));
  const montada: DefCadastro = {
    ...def,
    campos: def.campos && comOpcoes(def.campos), topo: def.topo && comOpcoes(def.topo),
    abas: def.abas?.map(([nome, lista]) => [nome, comOpcoes(lista)] as [string, Item[]]),
  };
  const campos = new Map(camposDe(montada).map((c) => [c.rotulo, c]));
  const porCodigo = new Set([...(real.codigos ?? []), ...Object.keys(real.deOutros ?? {})]);
  const foraDaLista = new Map<string, Set<string>>();
  const registros = itens.map((i) => {
    const valores = Object.fromEntries(Object.entries(real.campos).map(([rotulo, campo]) => {
      const valor = i[campo] ?? '';
      const c = campos.get(rotulo);
      if (!valor) return [rotulo, ''];
      if (c?.tipo === 'caixa') return [rotulo, valor === '1' || valor === 'true' ? 'Sim' : ''];
      if (numerico(c)) return [rotulo, valor.replace('.', ',')];
      const mapa = real.mapas?.[rotulo];
      const texto = mapa ? mapa[valor] : porCodigo.has(rotulo) ? c?.opcoes?.find((o) => codigoDe(o) === valor) : valor;
      if (texto !== undefined) return [rotulo, texto];
      foraDaLista.set(rotulo, (foraDaLista.get(rotulo) ?? new Set<string>()).add(valor));
      return [rotulo, valor];
    }));
    return { id: valores[real.chave], valores };
  }).filter((r) => r.id);
  if (!foraDaLista.size) return { ...montada, registros };
  const comFora = <T extends Item>(lista: T[]) => lista.map((i) => (!ehLista(i) && foraDaLista.has(i.rotulo) ? { ...i, opcoes: [...(i.opcoes ?? []), ...foraDaLista.get(i.rotulo)!] } : i));
  return {
    ...montada, registros, campos: montada.campos && comFora(montada.campos), topo: montada.topo && comFora(montada.topo),
    abas: montada.abas?.map(([nome, lista]) => [nome, comFora(lista)] as [string, Item[]]),
  };
}

/**
 * O item a gravar no catálogo real, a partir dos valores da ficha (rótulo → campo do item): nos `codigos` e nos `deOutros`, só o
 * código; nos `mapas`, o código da opção (o valor fora da lista fica como está); a caixa '1' ou vazio; porcentagem e valor com ponto.
 */
export function itemDaFicha(def: DefCadastro, v: Valores): Record<string, string> {
  const real = def.real!;
  const campos = new Map(camposDe(def).map((c) => [c.rotulo, c]));
  const porCodigo = new Set([...(real.codigos ?? []), ...Object.keys(real.deOutros ?? {})]);
  return Object.fromEntries(Object.entries(real.campos).map(([rotulo, campo]) => {
    const valor = (v[rotulo] ?? '').trim();
    const c = campos.get(rotulo);
    if (c?.tipo === 'caixa') return [campo, valor === 'Sim' ? '1' : ''];
    if (numerico(c)) return [campo, valor.includes(',') ? valor.replace(/\./g, '').replace(',', '.') : valor];
    const mapa = real.mapas?.[rotulo];
    if (mapa && valor) return [campo, Object.keys(mapa).find((k) => mapa[k] === valor) ?? valor];
    return [campo, porCodigo.has(rotulo) ? codigoDe(valor) : valor];
  }));
}
