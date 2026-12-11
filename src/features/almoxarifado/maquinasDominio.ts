// Almoxarifado › Máquinas (2026-12-11): esqueleto, sem gravação. Cada máquina do almoxarifado com as suas retiradas (quem
// pegou, para quê; a devolução fecha o mesmo registro), as manutenções de /almoxarifado/manutencoes com o mesmo número do
// item e, ao inativar, "que fim levou". As máquinas e quem pega virão do ERP por consulta (o Samuel termina); até lá, dados
// de exemplo em memória. Contrato (campos pendentes): The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md#máquinas.
// Regras puras (sem Firebase), para os testes.
import type { ManutencaoAlmoxarifado, PessoaRef } from './manutencoesDominio';

/** Quem pegou: por ora, uma pessoa do quadro do Friday (ou um nome escrito à mão, com `id` vazio). Virá do ERP. */
export type PessoaRetirada = { id: string; nome: string };

export const DESTINOS = ['Venda', 'Descarte (lixo)', 'Ferro-velho', 'Doação', 'Perda ou roubo', 'Outro'] as const;
export type Destino = typeof DESTINOS[number];

/** Que fim levou a máquina inativada. */
export type FimMaquina = { destino: Destino; descricao: string; data: string; por: PessoaRef | null };

export type Maquina = {
  id: string;
  /** O número do item: liga a máquina às manutenções de /almoxarifado/manutencoes. */
  numero: string;
  nome: string;
  /** null: ativa. */
  fim: FimMaquina | null;
  /** Só na demonstração: a máquina veio de um número do registro de manutenções, não dos exemplos. */
  doRegistroDeManutencoes?: boolean;
};

/** Uma retirada: abre ao retirar e é fechada no mesmo registro ao devolver. */
export type Retirada = {
  id: string;
  maquinaId: string;
  pessoa: PessoaRetirada;
  finalidade: string;
  retiradaEm: Date;
  retiradaPor: PessoaRef | null;
  devolvidaEm: Date | null;
  devolucaoPor: PessoaRef | null;
  /** Observação da devolução (opcional). */
  observacao: string;
};

/** Os dados da máquina que virão do ERP; no esqueleto, todos pendentes. */
export const CAMPOS_ERP = [
  'Código no ERP', 'Grupo / categoria', 'Marca', 'Modelo', 'Nº de série', 'Patrimônio', 'Data de aquisição', 'Valor de aquisição',
  'Fornecedor', 'Nota fiscal de compra', 'Localização no almoxarifado', 'Centro de custo',
] as const;

export const LIMITES_MAQUINA = { nomePessoa: 200, finalidade: 500, observacao: 500, descricaoFim: 1000 } as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const limpo = (t: string) => t.trim().replace(/\s+/g, ' ');
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Número do item comparável: sem espaços nas pontas, sem diferença de maiúsculas e de zeros à esquerda ("012" = "12"). */
export const chaveNumero = (n: string) => semAcento(n.trim()).replace(/^0+(?=\d)/, '');

export const ativa = (m: Maquina) => m.fim === null;
export const aberta = (r: Retirada) => r.devolvidaEm === null;

/** A retirada aberta de cada máquina (no máximo uma). */
export function abertasPorMaquina(retiradas: readonly Retirada[]): Map<string, Retirada> {
  const mapa = new Map<string, Retirada>();
  for (const r of retiradas) if (aberta(r)) mapa.set(r.maquinaId, r);
  return mapa;
}

/** As retiradas de uma máquina, a mais recente primeiro. */
export const retiradasDaMaquina = (retiradas: readonly Retirada[], maquinaId: string) =>
  retiradas.filter((r) => r.maquinaId === maquinaId).sort((a, b) => b.retiradaEm.getTime() - a.retiradaEm.getTime());

/** As manutenções com o mesmo número do item, a mais recente primeiro. */
export function manutencoesDaMaquina(manutencoes: readonly ManutencaoAlmoxarifado[], maquina: Maquina): ManutencaoAlmoxarifado[] {
  const chave = chaveNumero(maquina.numero);
  return manutencoes.filter((m) => chave && chaveNumero(m.numeroItem) === chave).sort((a, b) => b.data.localeCompare(a.data));
}

/**
 * As máquinas da tela: as do exemplo mais uma para cada número do item que só existe no registro de manutenções (com o nome
 * da manutenção mais recente), para as manutenções reais aparecerem no esqueleto.
 */
export function maquinasDaTela(exemplos: readonly Maquina[], manutencoes: readonly ManutencaoAlmoxarifado[]): Maquina[] {
  const conhecidas = new Set(exemplos.map((m) => chaveNumero(m.numero)));
  const extras = new Map<string, Maquina>();
  for (const m of [...manutencoes].sort((a, b) => b.data.localeCompare(a.data))) {
    const chave = chaveNumero(m.numeroItem);
    if (!chave || conhecidas.has(chave) || extras.has(chave)) continue;
    extras.set(chave, { id: `manut-${chave}`, numero: m.numeroItem.trim(), nome: m.nomeItem.trim() || '(sem nome)', fim: null, doRegistroDeManutencoes: true });
  }
  return [...exemplos, ...extras.values()];
}

export type Situacao = { tipo: 'disponivel' | 'em-uso' | 'inativa'; texto: string };

const doisDigitos = (n: number) => String(n).padStart(2, '0');
/** "hh:mm dd/MM". */
export const horaDia = (d: Date | null) => (d ? `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())} ${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}` : '—');
/** AAAA-MM-DD → dd/mm/aaaa. */
export const dataBr = (iso: string) => (DATA.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

export function situacaoMaquina(maquina: Maquina, abertaDaMaquina: Retirada | undefined): Situacao {
  if (maquina.fim) return { tipo: 'inativa', texto: `Inativa · ${maquina.fim.destino}` };
  if (abertaDaMaquina) return { tipo: 'em-uso', texto: `Com ${abertaDaMaquina.pessoa.nome} desde ${horaDia(abertaDaMaquina.retiradaEm)}` };
  return { tipo: 'disponivel', texto: 'Disponível' };
}

/** Busca por número, nome ou quem está com a máquina; as inativas só com `mostrarInativas`. Em uso primeiro, depois pelo número. */
export function filtrarMaquinas(maquinas: readonly Maquina[], abertas: Map<string, Retirada>, busca: string, mostrarInativas: boolean): Maquina[] {
  const b = semAcento(busca.trim());
  const ordem = (m: Maquina) => (m.fim ? 2 : abertas.has(m.id) ? 0 : 1);
  return maquinas
    .filter((m) => (mostrarInativas || ativa(m)) && (!b || semAcento(`${m.numero} ${m.nome} ${abertas.get(m.id)?.pessoa.nome ?? ''}`).includes(b)))
    .sort((a, c) => ordem(a) - ordem(c) || a.numero.localeCompare(c.numero, 'pt-BR', { numeric: true }) || a.id.localeCompare(c.id));
}

export function validarRetirada(pessoa: string, finalidade: string): string | null {
  const p = limpo(pessoa);
  const f = finalidade.trim();
  if (!p) return 'Informe quem está pegando a máquina.';
  if (p.length > LIMITES_MAQUINA.nomePessoa) return `O nome tem no máximo ${LIMITES_MAQUINA.nomePessoa} caracteres.`;
  if (!f) return 'Informe a finalidade.';
  if (f.length > LIMITES_MAQUINA.finalidade) return `A finalidade tem no máximo ${LIMITES_MAQUINA.finalidade} caracteres.`;
  return null;
}

export function validarDevolucao(observacao: string): string | null {
  return observacao.trim().length > LIMITES_MAQUINA.observacao ? `A observação tem no máximo ${LIMITES_MAQUINA.observacao} caracteres.` : null;
}

export function validarFim(destino: string, descricao: string, data: string, hoje: string): string | null {
  if (!(DESTINOS as readonly string[]).includes(destino)) return 'Escolha o destino da máquina.';
  const d = descricao.trim();
  if (!d) return 'Descreva que fim levou a máquina.';
  if (d.length > LIMITES_MAQUINA.descricaoFim) return `A descrição tem no máximo ${LIMITES_MAQUINA.descricaoFim} caracteres.`;
  if (!DATA.test(data) || Number.isNaN(Date.parse(`${data}T12:00:00Z`))) return 'Informe a data.';
  if (data > hoje) return 'A data não pode ser no futuro.';
  return null;
}

export type Estado = { maquinas: Maquina[]; retiradas: Retirada[] };
type Resultado = { estado: Estado } | { erro: string };

/** Abre uma retirada. Recusa máquina inativa ou já em uso. */
export function retirar(estado: Estado, dados: { id: string; maquinaId: string; pessoa: PessoaRetirada; finalidade: string; por: PessoaRef | null; agora: Date }): Resultado {
  const maquina = estado.maquinas.find((m) => m.id === dados.maquinaId);
  if (!maquina) return { erro: 'Máquina não encontrada.' };
  if (maquina.fim) return { erro: 'A máquina está inativa.' };
  if (abertasPorMaquina(estado.retiradas).has(maquina.id)) return { erro: 'A máquina já está retirada. Registre a devolução antes.' };
  const problema = validarRetirada(dados.pessoa.nome, dados.finalidade);
  if (problema) return { erro: problema };
  const retirada: Retirada = {
    id: dados.id, maquinaId: maquina.id, pessoa: { id: dados.pessoa.id, nome: limpo(dados.pessoa.nome) }, finalidade: dados.finalidade.trim(),
    retiradaEm: dados.agora, retiradaPor: dados.por, devolvidaEm: null, devolucaoPor: null, observacao: '',
  };
  return { estado: { ...estado, retiradas: [...estado.retiradas, retirada] } };
}

/** Fecha a retirada aberta, no mesmo registro. Só uma vez. */
export function devolver(estado: Estado, dados: { retiradaId: string; observacao: string; por: PessoaRef | null; agora: Date }): Resultado {
  const r = estado.retiradas.find((x) => x.id === dados.retiradaId);
  if (!r) return { erro: 'Retirada não encontrada.' };
  if (!aberta(r)) return { erro: 'Esta retirada já foi devolvida.' };
  const problema = validarDevolucao(dados.observacao);
  if (problema) return { erro: problema };
  const fechada: Retirada = { ...r, devolvidaEm: dados.agora, devolucaoPor: dados.por, observacao: dados.observacao.trim() };
  return { estado: { ...estado, retiradas: estado.retiradas.map((x) => (x.id === r.id ? fechada : x)) } };
}

/** Inativa a máquina com "que fim levou". Recusa máquina em uso ou já inativa. */
export function inativar(estado: Estado, dados: { maquinaId: string; destino: string; descricao: string; data: string; por: PessoaRef | null; hoje: string }): Resultado {
  const maquina = estado.maquinas.find((m) => m.id === dados.maquinaId);
  if (!maquina) return { erro: 'Máquina não encontrada.' };
  if (maquina.fim) return { erro: 'A máquina já está inativa.' };
  if (abertasPorMaquina(estado.retiradas).has(maquina.id)) return { erro: 'A máquina está retirada. Registre a devolução antes de inativar.' };
  const problema = validarFim(dados.destino, dados.descricao, dados.data, dados.hoje);
  if (problema) return { erro: problema };
  const fim: FimMaquina = { destino: dados.destino as Destino, descricao: dados.descricao.trim(), data: dados.data, por: dados.por };
  return { estado: { ...estado, maquinas: estado.maquinas.map((m) => (m.id === maquina.id ? { ...m, fim } : m)) } };
}

/** "Fulano pegou às hh:mm dd/MM, devolveu às hh:mm dd/MM. Finalidade: …" */
export function fraseRetirada(r: Retirada): string {
  const volta = r.devolvidaEm ? `devolveu às ${horaDia(r.devolvidaEm)}` : 'ainda não devolveu';
  return `${r.pessoa.nome} pegou às ${horaDia(r.retiradaEm)}, ${volta}. Finalidade: ${r.finalidade}`;
}
