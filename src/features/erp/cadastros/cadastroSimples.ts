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
   * muda depois de gravado e aparece no lugar do Código); `campos`: o rótulo na ficha → o campo do item.
   */
  real?: { catalogo: string; chave: string; campos: Record<string, string> };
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
export function lerFicha(form: HTMLFormElement, def: DefCadastro): Valores {
  const v: Valores = {};
  for (const c of camposDe(def)) {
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

/** Os registros de um catálogo real: um por item, identificado pela chave (os rótulos da ficha a partir dos campos do item). */
export function registrosDoCatalogo(real: NonNullable<DefCadastro['real']>, itens: unknown): Registro[] {
  if (!Array.isArray(itens)) return [];
  return itens.filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object').map((i) => {
    const valores = Object.fromEntries(Object.entries(real.campos).map(([rotulo, campo]) => [rotulo, String(i[campo] ?? '')]));
    return { id: valores[real.chave], valores };
  }).filter((r) => r.id);
}

/** O item a gravar no catálogo real, a partir dos valores da ficha (rótulo → campo do item). */
export const itemDaFicha = (real: NonNullable<DefCadastro['real']>, v: Valores): Record<string, string> =>
  Object.fromEntries(Object.entries(real.campos).map(([rotulo, campo]) => [campo, (v[rotulo] ?? '').trim()]));
