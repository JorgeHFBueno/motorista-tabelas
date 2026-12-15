// Almoxarifado › Máquinas (2026-12-11): cada máquina do almoxarifado com as suas retiradas (quem pegou, para quê; a devolução
// fecha o mesmo registro), as manutenções de /almoxarifado/manutencoes com o mesmo número (o código do subcentro) e, ao
// inativar, "que fim levou". As máquinas, as pessoas e os gastos vêm do ERP (Function almoxarifadoMaquinasErp, Queries 113, 114
// e 54); as retiradas e o fim ainda não são gravados. Contrato: The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md.
// Regras puras (sem Firebase), para os testes.
import { quando, type ManutencaoAlmoxarifado, type PessoaRef } from './manutencoesDominio';

/** Quem pegou: uma pessoa do ERP (cod_pessoa e nome), ou um nome escrito à mão, com `id` vazio. */
export type PessoaRetirada = { id: string; nome: string };

/** Uma máquina como a Function a devolve (Query 113: cada máquina é um subcentro do centro de custo 8, MAQUINAS). */
export type MaquinaErp = {
  codigo: string;
  nome: string;
  /** situacao_subcentro do Elevor (0 = ativo). */
  situacao: number | null;
  situacaoVinculo: number | null;
  centroCusto: string;
  centrosLigados: string;
  ultimaAlteracao: string | null;
  aquisicao: { data: string | null; empresa: string | null; nota: string | null; fornecedor: string | null; valor: number | null };
  notas: { quantidade: number; primeira: string | null; ultima: string | null; gasto: number };
};
/** Uma pessoa da Query 114 (funcionários e quem retirou material nos últimos 12 meses). */
export type PessoaErp = { id: string; nome: string; funcionario: boolean; ativo: boolean; notasAlmox12m: number; ultimaNotaAlmox: string | null };
/** Uma nota da Query 54; `valor` é o resultado (negativo na despesa). */
export type GastoErp = { data: string | null; empresa: string; conta: string; contaDescricao: string; natureza: string; numeroNota: string; fornecedor: string; valor: number };

export const DESTINOS = ['Venda', 'Descarte (lixo)', 'Ferro-velho', 'Doação', 'Perda ou roubo', 'Outro'] as const;
export type Destino = typeof DESTINOS[number];

/** Que fim levou a máquina inativada. */
export type FimMaquina = { destino: Destino; descricao: string; data: string; por: PessoaRef | null };

export type Maquina = {
  id: string;
  /** O número do item (o código do subcentro no ERP): liga a máquina às manutenções de /almoxarifado/manutencoes. */
  numero: string;
  nome: string;
  /** null: não inativada aqui. */
  fim: FimMaquina | null;
  /** Os dados do ERP; ausente na máquina que só existe no registro de manutenções. */
  erp?: MaquinaErp;
  /** A máquina veio de um número do registro de manutenções que não está no ERP. */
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


export const LIMITES_MAQUINA = { nomePessoa: 200, finalidade: 500, observacao: 500, descricaoFim: 1000 } as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const limpo = (t: string) => t.trim().replace(/\s+/g, ' ');
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Número do item comparável: sem espaços nas pontas, sem diferença de maiúsculas e de zeros à esquerda ("012" = "12"). */
export const chaveNumero = (n: string) => semAcento(n.trim()).replace(/^0+(?=\d)/, '');

/** Inativa no ERP: situacao_subcentro diferente de 0. */
export const inativaNoErp = (m: Maquina) => m.erp !== undefined && m.erp.situacao !== 0;
export const ativa = (m: Maquina) => m.fim === null && !inativaNoErp(m);

/** As máquinas do ERP como máquinas da tela (id e número = código do subcentro). */
export const maquinaDoErp = (e: MaquinaErp): Maquina => ({ id: e.codigo, numero: e.codigo, nome: e.nome, fim: null, erp: e });

/** As pessoas que a retirada sugere: as ativas no ERP, por nome. */
export const pessoasDaRetirada = (pessoas: readonly PessoaErp[]): PessoaRetirada[] =>
  pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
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
  return manutencoes.filter((m) => chave && chaveNumero(m.numeroItem) === chave).sort((a, b) => quando(b).localeCompare(quando(a)));
}

/**
 * As máquinas da tela: as do ERP mais uma para cada número do item que só existe no registro de manutenções (com o nome da
 * manutenção mais recente), para essas manutenções também aparecerem.
 */
export function maquinasDaTela(doErp: readonly Maquina[], manutencoes: readonly ManutencaoAlmoxarifado[]): Maquina[] {
  const conhecidas = new Set(doErp.map((m) => chaveNumero(m.numero)));
  const extras = new Map<string, Maquina>();
  for (const m of [...manutencoes].sort((a, b) => quando(b).localeCompare(quando(a)))) {
    const chave = chaveNumero(m.numeroItem);
    if (!chave || conhecidas.has(chave) || extras.has(chave)) continue;
    extras.set(chave, { id: `manut-${chave}`, numero: m.numeroItem.trim(), nome: m.nomeItem.trim() || '(sem nome)', fim: null, doRegistroDeManutencoes: true });
  }
  return [...doErp, ...extras.values()];
}

export type Situacao = { tipo: 'disponivel' | 'em-uso' | 'inativa'; texto: string };

const doisDigitos = (n: number) => String(n).padStart(2, '0');
/** "hh:mm dd/MM". */
export const horaDia = (d: Date | null) => (d ? `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())} ${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}` : '—');
/** AAAA-MM-DD → dd/mm/aaaa. */
export const dataBr = (iso: string) => (DATA.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
/** "AAAA-MM-DD" ou "AAAA-MM-DDTHH:mm" do ERP → "dd/mm/aaaa" ou "dd/mm/aaaa hh:mm". */
export const dataErpBr = (v: string | null) => (v ? `${dataBr(v.slice(0, 10))}${v.length > 10 ? ` ${v.slice(11, 16)}` : ''}` : null);
export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const NAO_INFORMADO = 'não informado no ERP';
/** As linhas da aba Dados do ERP (Query 113). */
export function camposDoErp(e: MaquinaErp): Array<[string, string]> {
  const ou = (v: string | null) => v || NAO_INFORMADO;
  const a = e.aquisicao;
  return [
    ['Código do subcentro', e.codigo],
    ['Centro de custo', ou(e.centroCusto)],
    ['Centros ligados', ou(e.centrosLigados)],
    ['Situação no ERP', e.situacao === 0 ? 'Ativa' : e.situacao === null ? NAO_INFORMADO : `Inativa (${e.situacao})`],
    ['Situação do vínculo', e.situacaoVinculo === null ? NAO_INFORMADO : String(e.situacaoVinculo)],
    ['Última alteração no ERP', ou(dataErpBr(e.ultimaAlteracao))],
    ['Data da compra', ou(dataErpBr(a.data))],
    ['Empresa da compra', ou(a.empresa)],
    ['Nota da compra', ou(a.nota)],
    ['Fornecedor da compra', ou(a.fornecedor)],
    ['Valor da compra', a.valor === null ? NAO_INFORMADO : reais(a.valor)],
    ['Notas lançadas na máquina', String(e.notas.quantidade)],
    ['Primeira nota', ou(dataErpBr(e.notas.primeira))],
    ['Última nota', ou(dataErpBr(e.notas.ultima))],
    ['Gasto nas notas', reais(e.notas.gasto)],
  ];
}

/** Soma das notas da Query 54 (o resultado: despesa negativa). */
export const totalGastos = (gastos: readonly GastoErp[]) => Math.round(gastos.reduce((t, g) => t + g.valor, 0) * 100) / 100;

export function situacaoMaquina(maquina: Maquina, abertaDaMaquina: Retirada | undefined): Situacao {
  if (maquina.fim) return { tipo: 'inativa', texto: `Inativa · ${maquina.fim.destino}` };
  if (inativaNoErp(maquina)) return { tipo: 'inativa', texto: 'Inativa no ERP' };
  if (abertaDaMaquina) return { tipo: 'em-uso', texto: `Com ${abertaDaMaquina.pessoa.nome} desde ${horaDia(abertaDaMaquina.retiradaEm)}` };
  return { tipo: 'disponivel', texto: 'Disponível' };
}

/** Busca por número, nome ou quem está com a máquina; as inativas só com `mostrarInativas`. Em uso primeiro, depois pelo número. */
export function filtrarMaquinas(maquinas: readonly Maquina[], abertas: Map<string, Retirada>, busca: string, mostrarInativas: boolean): Maquina[] {
  const b = semAcento(busca.trim());
  const ordem = (m: Maquina) => (!ativa(m) ? 2 : abertas.has(m.id) ? 0 : 1);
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
  if (!ativa(maquina)) return { erro: 'A máquina está inativa.' };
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
