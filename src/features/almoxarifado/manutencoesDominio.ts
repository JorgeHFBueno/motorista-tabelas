// Almoxarifado › Manutenções (2026-12-02): a lista das manutenções feitas nos itens do almoxarifado, digitada à mão.
// Desde 2026-12-14, a manutenção pode ser externa: o item vai a uma oficina, e o registro anda por etapas (veio da planilha
// "Monitoramento de Manutenção de Equip." do almoxarifado).
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/almoxarifado-manutencoes.md. Regras puras (sem Firebase), para os testes.
import { parsePtBrNumber } from '../../utils/bombasDomain';

export type PessoaRef = { uid: string; nome: string };

/** As etapas da manutenção externa: aguardando → enviado → reparado; lixo, de qualquer uma das duas primeiras. */
export const STATUS_EXTERNA = {
  aguardando: 'Aguardando envio', enviado: 'Enviado', reparado: 'Reparado', lixo: 'Lixo',
} as const;
export type StatusExterna = keyof typeof STATUS_EXTERNA;

/** O que só a manutenção em oficina tem. Datas AAAA-MM-DD ou ''; valores em reais ou null. */
export type Externa = {
  status: StatusExterna;
  problema: string;
  oficina: string;
  enviadoEm: string;
  orcamento: number | null;
  /** A devolução (reparado) ou o descarte (lixo). */
  concluidoEm: string;
  compradoEm: string;
  precoNovo: number | null;
};

export type ManutencaoAlmoxarifado = {
  id: string;
  numeroItem: string;
  nomeItem: string;
  /** O que foi feito; na externa, as peças trocadas ou o motivo do descarte ('' enquanto não termina). */
  descricao: string;
  /** AAAA-MM-DD: quando foi feito; na externa, quando o item foi trazido. */
  data: string;
  /** Quem está ou estava usando o item (texto livre; pode vir das sugestões do Friday). Opcional. */
  emUsoPor: string;
  /** null = feita aqui dentro. */
  externa: Externa | null;
  criadoPor: PessoaRef | null;
  atualizadoPor: PessoaRef | null;
};

/** Os valores ficam como a pessoa digita ("1.742,20") até gravar. */
export type ExternaForm = Omit<Externa, 'orcamento' | 'precoNovo'> & { orcamento: string; precoNovo: string };
type CamposComuns = { numeroItem: string; nomeItem: string; descricao: string; data: string; emUsoPor: string };
export type ManutencaoForm = CamposComuns & { externa: ExternaForm | null };

export const LIMITES = { numeroItem: 40, nomeItem: 200, descricao: 2000, emUsoPor: 200, problema: 1000, oficina: 100 } as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const pessoa = (v: unknown): PessoaRef | null => {
  const p = v as Partial<PessoaRef> | null;
  return p && typeof p.uid === 'string' && typeof p.nome === 'string' ? { uid: p.uid, nome: p.nome } : null;
};

/** Hoje em AAAA-MM-DD, no fuso de quem usa a tela. */
export function hojeIso(agora = new Date()): string {
  const d = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 10);
}

export const formVazio = (agora = new Date()): ManutencaoForm => ({ numeroItem: '', nomeItem: '', descricao: '', data: hojeIso(agora), emUsoPor: '', externa: null });

export const externaVazia = (): ExternaForm => ({
  status: 'aguardando', problema: '', oficina: '', enviadoEm: '', orcamento: '', concluidoEm: '', compradoEm: '', precoNovo: '',
});

const valorParaCampo = (v: number | null) => (v == null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export const manutencaoParaForm = (m: ManutencaoAlmoxarifado): ManutencaoForm =>
  ({
    numeroItem: m.numeroItem, nomeItem: m.nomeItem, descricao: m.descricao, data: m.data, emUsoPor: m.emUsoPor,
    externa: m.externa && { ...m.externa, orcamento: valorParaCampo(m.externa.orcamento), precoNovo: valorParaCampo(m.externa.precoNovo) },
  });

const dataLida = (v: unknown) => (DATA.test(texto(v)) ? texto(v) : '');
const valorLido = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function externaDoDocumento(v: unknown): Externa | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Record<string, unknown>;
  return {
    status: Object.keys(STATUS_EXTERNA).includes(texto(e.status)) ? e.status as StatusExterna : 'aguardando',
    problema: texto(e.problema),
    oficina: texto(e.oficina),
    enviadoEm: dataLida(e.enviadoEm),
    orcamento: valorLido(e.orcamento),
    concluidoEm: dataLida(e.concluidoEm),
    compradoEm: dataLida(e.compradoEm),
    precoNovo: valorLido(e.precoNovo),
  };
}

export function manutencaoDoDocumento(id: string, d: Record<string, unknown>): ManutencaoAlmoxarifado {
  return {
    id,
    numeroItem: texto(d.numeroItem),
    nomeItem: texto(d.nomeItem),
    descricao: texto(d.descricao),
    data: dataLida(d.data),
    emUsoPor: texto(d.emUsoPor),
    externa: externaDoDocumento(d.externa),
    criadoPor: pessoa(d.criadoPor),
    atualizadoPor: pessoa(d.atualizadoPor),
  };
}

const umaLinha = (t: string) => t.trim().replace(/\s+/g, ' ');

/** O valor digitado em reais, com duas casas: vazio = null; NaN quando não dá para ler. */
export function valorDoCampo(t: string): number | null {
  if (!t.trim()) return null;
  return Math.round(parsePtBrNumber(t) * 100) / 100;
}

/** Os campos como vão para o documento (sem espaços nas pontas; "Em uso por" vazio vai como ''; `externa` só na externa). */
export const camposDoForm = (f: ManutencaoForm): CamposComuns & { externa?: Externa } => ({
  numeroItem: f.numeroItem.trim(), nomeItem: f.nomeItem.trim(), descricao: f.descricao.trim(), data: f.data,
  emUsoPor: umaLinha(f.emUsoPor),
  ...(f.externa && {
    externa: {
      ...f.externa, problema: f.externa.problema.trim(), oficina: umaLinha(f.externa.oficina),
      orcamento: valorDoCampo(f.externa.orcamento), precoNovo: valorDoCampo(f.externa.precoNovo),
    },
  }),
});

// ---------------- etapas da externa

export const terminada = (e: Pick<Externa, 'status'>) => e.status === 'reparado' || e.status === 'lixo';

/** As próximas etapas possíveis. */
export const PROXIMAS: Record<StatusExterna, readonly StatusExterna[]> = {
  aguardando: ['enviado', 'lixo'], enviado: ['reparado', 'lixo'], reparado: [], lixo: [],
};

/** Passa o formulário para a etapa, com a data dela em hoje. */
export function avancarEtapa(e: ExternaForm, status: StatusExterna, agora = new Date()): ExternaForm {
  return status === 'enviado' ? { ...e, status, enviadoEm: hojeIso(agora) } : { ...e, status, concluidoEm: hojeIso(agora) };
}

/** Desfaz a última etapa (clique errado) e limpa só a data dela. */
export function voltarEtapa(e: ExternaForm): ExternaForm {
  if (terminada(e)) return { ...e, status: e.enviadoEm ? 'enviado' : 'aguardando', concluidoEm: '' };
  return { ...e, status: 'aguardando', enviadoEm: '' };
}

/** A data que vale na lista: na externa, a da etapa em que está. */
export const quando = (m: Pick<ManutencaoAlmoxarifado, 'data' | 'externa'>) => m.externa?.concluidoEm || m.externa?.enviadoEm || m.data;

/** O que foi feito; na externa, o problema e, terminada, o resultado na linha de baixo. */
export function textoManutencao({ descricao, externa }: Pick<ManutencaoAlmoxarifado, 'descricao' | 'externa'>): string {
  if (!externa) return descricao;
  return terminada(externa) && descricao ? `${externa.problema}\n${externa.status === 'lixo' ? 'Descarte' : 'Feito'}: ${descricao}` : externa.problema;
}

/** Quanto o orçamento é do preço de um novo, em % inteiro; null sem os dois valores. */
export function percentualDoNovo(orcamento: number | null, precoNovo: number | null): number | null {
  return orcamento != null && precoNovo ? Math.round((orcamento / precoNovo) * 100) : null;
}

const dataValida = (t: string) => DATA.test(t) && !Number.isNaN(Date.parse(`${t}T12:00:00Z`));

function validarExterna(e: ExternaForm, c: CamposComuns, hoje: string): string | null {
  const problema = e.problema.trim();
  if (!problema) return 'Informe o problema.';
  if (problema.length > LIMITES.problema) return `O problema tem no máximo ${LIMITES.problema} caracteres.`;
  if (e.compradoEm && (!dataValida(e.compradoEm) || e.compradoEm > hoje)) return 'Confira a data da compra.';
  for (const [nome, valor] of [['orçamento', e.orcamento], ['preço de um novo', e.precoNovo]]) {
    const v = valorDoCampo(valor);
    if (v !== null && !(v >= 0)) return `Confira o valor do ${nome}.`;
  }
  if (e.status === 'enviado' || e.enviadoEm) {
    if (!umaLinha(e.oficina)) return 'Informe a oficina.';
    if (!dataValida(e.enviadoEm)) return 'Informe quando foi enviado.';
    if (e.enviadoEm > hoje) return 'A data do envio não pode ser no futuro.';
    if (e.enviadoEm < c.data) return 'O envio não pode ser antes de o item ser trazido.';
  }
  if (umaLinha(e.oficina).length > LIMITES.oficina) return `A oficina tem no máximo ${LIMITES.oficina} caracteres.`;
  if (terminada(e)) {
    const nome = e.status === 'lixo' ? 'descarte' : 'devolução';
    if (!dataValida(e.concluidoEm)) return `Informe a data de ${nome}.`;
    if (e.concluidoEm > hoje) return `A data de ${nome} não pode ser no futuro.`;
    if (e.concluidoEm < (e.enviadoEm || c.data)) return `A data de ${nome} não pode ser antes da etapa anterior.`;
    if (!c.descricao) return e.status === 'lixo' ? 'Informe o motivo do descarte.' : 'Informe o que foi feito.';
  }
  return null;
}

/** O problema do formulário, ou null se pode gravar. */
export function validarManutencao(f: ManutencaoForm, agora = new Date()): string | null {
  const c = camposDoForm(f);
  if (!c.numeroItem) return 'Informe o número do item.';
  if (c.numeroItem.length > LIMITES.numeroItem) return `O número do item tem no máximo ${LIMITES.numeroItem} caracteres.`;
  if (!c.nomeItem) return 'Informe o nome do item.';
  if (c.nomeItem.length > LIMITES.nomeItem) return `O nome do item tem no máximo ${LIMITES.nomeItem} caracteres.`;
  if (!f.externa && !c.descricao) return 'Informe o que foi feito.';
  if (c.descricao.length > LIMITES.descricao) return `"O que foi feito" tem no máximo ${LIMITES.descricao} caracteres.`;
  if (!dataValida(c.data)) return f.externa ? 'Informe quando foi trazido.' : 'Informe quando foi feito.';
  if (c.data > hojeIso(agora)) return 'A data não pode ser no futuro.';
  if (c.emUsoPor.length > LIMITES.emUsoPor) return `"Em uso por" tem no máximo ${LIMITES.emUsoPor} caracteres.`;
  return f.externa ? validarExterna(f.externa, c, hojeIso(agora)) : null;
}

/** Mais recentes primeiro; no mesmo dia, pelo número do item. */
export function ordenarManutencoes(lista: readonly ManutencaoAlmoxarifado[]): ManutencaoAlmoxarifado[] {
  return [...lista].sort((a, b) => quando(b).localeCompare(quando(a))
    || a.numeroItem.localeCompare(b.numeroItem, 'pt-BR', { numeric: true }) || a.id.localeCompare(b.id));
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Status e oficina só existem na externa: escolher um deles deixa as internas de fora. */
export type Filtros = { onde: 'todas' | 'internas' | 'externas'; status: StatusExterna | ''; oficina: string };
export const SEM_FILTROS: Filtros = { onde: 'todas', status: '', oficina: '' };

const mesmaOficina = (a: string, b: string) => semAcento(umaLinha(a)) === semAcento(umaLinha(b));

/** Busca na tela (sobre o que já foi lido): número, nome, problema, o que foi feito, oficina ou quem usa; e os filtros. */
export function filtrarManutencoes(lista: readonly ManutencaoAlmoxarifado[], busca: string, f: Filtros = SEM_FILTROS): ManutencaoAlmoxarifado[] {
  const b = semAcento(busca.trim());
  return lista.filter((m) => (f.onde === 'todas' || (f.onde === 'externas') === Boolean(m.externa))
    && (!f.status || m.externa?.status === f.status)
    && (!f.oficina || (m.externa !== null && mesmaOficina(m.externa.oficina, f.oficina)))
    && (!b || semAcento(`${m.numeroItem} ${m.nomeItem} ${textoManutencao(m)} ${m.externa?.oficina ?? ''} ${m.emUsoPor}`).includes(b)));
}

/** As oficinas já usadas, uma vez cada (sem diferença de acento e maiúsculas), em ordem. */
export function oficinasUsadas(lista: readonly ManutencaoAlmoxarifado[]): string[] {
  const vistas = new Map<string, string>();
  for (const m of lista) {
    const nome = umaLinha(m.externa?.oficina ?? '');
    if (nome && !vistas.has(semAcento(nome))) vistas.set(semAcento(nome), nome);
  }
  return [...vistas.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** AAAA-MM-DD → dd/mm/aaaa. */
export const dataBr = (iso: string) => (DATA.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
