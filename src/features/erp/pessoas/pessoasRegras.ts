import { formatarDocumento } from '../../portal-cliente/portalDominio';
import type { Valores } from '../cadastros/cadastroSimples';

// Regras puras das Pessoas do ERP (Clientes e Fornecedores com dados reais, 2026-12-08; The Manuscript, 01_FIRESTORE/COLECOES/
// erp-pessoas.md), sem Firebase, para os testes (tests/erp-pessoas.test.ts): os tipos da pessoa e do índice, o filtro da consulta,
// os valores da ficha e a pessoa que vai para a Function erpPessoaGravar. Os hooks e a gravação ficam em pessoasErp.ts.

export const AVISO_PESSOAS = 'Dados reais, vindos do Elevor (backup de 18/03/2026). Até a virada do módulo, o que for alterado aqui é teste e será substituído na puxada real. Dados pessoais: só o adm2 vê.';
export const PARTES_INDICE_PESSOAS = 2;

export type EntradaPessoa = {
  codigo: string; nome: string; fantasia: string; tipo: 'F' | 'J'; documento: string; cidade: string; uf: string; telefone: string;
  cliente: boolean; fornecedor: boolean; transportador: boolean; ativo: boolean;
};
export type PessoaErp = {
  codigo: string; tipo: 'F' | 'J'; nome: string; fantasia: string; documento: string; inscricaoEstadual: string; inscricaoMunicipal: string;
  contribuinteICMS: string; optanteSimples: string; cnae: string; atividadeFiscal: string; produtorRural: string; contribuinteCBSIBS: boolean;
  naoTransmitirNFe: boolean; cliente: boolean; fornecedor: boolean; transportador: boolean;
  cep: string; endereco: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; pontoReferencia: string;
  vendedor: string; empresaPadrao: string; observacao: string; ativo: boolean; dataCadastro: string;
  telefones: Array<{ tipo: string; numero: string; descricao: string }>; emails: Array<{ email: string; tipo: string; descricao: string }>;
  veiculos: Array<{ placa: string; uf: string; modelo: string }>;
  /** RG e nascimento cifrados ("cifra:v1:..."; decisão de 2026-12-10): a ficha só sabe se estão informados; o valor vem pela Function erpPessoaRevelar. */
  rgCifrado?: string; nascimentoCifrado?: string;
  /** As contas da pessoa (lista inteira cifrada; 2026-12-10) e quantas são, em claro. */
  dadosBancariosCifrado?: string; dadosBancariosQuantidade?: number;
};

/** Uma conta da pessoa (para pagar o fornecedor e para o débito automático). */
export type ContaPessoa = {
  numeroBanco: string; banco: string; agencia: string; digitoAgencia: string; conta: string; digitoConta: string;
  titular: string; documentoTitular: string; chavePix: string; observacao: string; ativo: boolean;
};
export const CONTA_VAZIA: ContaPessoa = {
  numeroBanco: '', banco: '', agencia: '', digitoAgencia: '', conta: '', digitoConta: '', titular: '', documentoTitular: '', chavePix: '', observacao: '', ativo: true,
};
/** As contas na ficha: a lista, se foi mexida (só então vai para a Function) e se foi revelada. */
export type EstadoContas = { contas: ContaPessoa[]; mexido: boolean; revelado: boolean };
export const CONTAS_INICIAIS: EstadoContas = { contas: [], mexido: false, revelado: false };
/** As contas que vão para a Function: sem as linhas totalmente vazias. */
export const contasDaFicha = (contas: ContaPessoa[]) => contas
  .filter((c) => Object.entries(c).some(([k, v]) => k !== 'ativo' && String(v).trim()))
  .map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as ContaPessoa);

export type CampoSensivel = 'rg' | 'nascimento';
/** Um dado sensível na ficha: o texto digitado ou revelado, se foi mexido (só então vai para a Function) e se foi revelado. */
export type EstadoSensivel = { texto: string; mexido: boolean; revelado: boolean };
export const SENSIVEIS_INICIAIS: Record<CampoSensivel, EstadoSensivel> = {
  rg: { texto: '', mexido: false, revelado: false }, nascimento: { texto: '', mexido: false, revelado: false },
};
export const informado = (cifrado: string | undefined) => typeof cifrado === 'string' && cifrado.startsWith('cifra:v1:');
/** Os dados sensíveis que vão para a Function: só os mexidos (vazio apaga); na pessoa jurídica, nenhum (a Function apaga os que houver). */
export function sensiveisDaFicha(estado: Record<CampoSensivel, EstadoSensivel>, tipo: 'F' | 'J'): Partial<Record<CampoSensivel, string>> {
  if (tipo === 'J') return {};
  return Object.fromEntries((Object.entries(estado) as Array<[CampoSensivel, EstadoSensivel]>).filter(([, e]) => e.mexido).map(([k, e]) => [k, e.texto.trim()]));
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** O código de um valor "código - texto" (ou o próprio valor). */
export const codigoDe = (valor: string) => valor.split(' - ')[0].trim();

// ---------------- Consulta

export type FiltrosPessoas = {
  busca: string; codigo: string; tipo: '' | 'F' | 'J'; papel: '' | 'cliente' | 'fornecedor' | 'transportador'; uf: string; cidade: string;
  situacao: 'ativos' | 'inativos' | 'todos';
};
export const FILTROS_PESSOAS: FiltrosPessoas = { busca: '', codigo: '', tipo: '', papel: '', uf: '', cidade: '', situacao: 'ativos' };

/**
 * A consulta, como a CL_Clientes do Elevor: Pesquisa (contém, sem acento, no nome, no nome fantasia e no CPF/CNPJ com ou sem
 * pontuação), Código exato, Tipo (física ou jurídica), Papel, UF, Cidade (contém) e Situação; em ordem do nome.
 */
export function filtrarPessoas(entradas: EntradaPessoa[], f: FiltrosPessoas): EntradaPessoa[] {
  const busca = semAcento(f.busca.trim());
  const digitos = f.busca.replace(/\D/g, '');
  const cidade = semAcento(f.cidade.trim());
  return entradas.filter((p) => (!busca || semAcento(`${p.nome} ${p.fantasia}`).includes(busca) || (digitos.length >= 3 && p.documento.includes(digitos)))
    && (!f.codigo.trim() || p.codigo === f.codigo.trim())
    && (!f.tipo || p.tipo === f.tipo)
    && (!f.papel || p[f.papel])
    && (!f.uf || p.uf === f.uf)
    && (!cidade || semAcento(p.cidade).includes(cidade))
    && (f.situacao === 'todos' || p.ativo === (f.situacao === 'ativos')))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || Number(a.codigo) - Number(b.codigo));
}

// ---------------- Ficha

/** Contribuinte do ICMS (o indIEDest da NF-e). */
export const CONTRIBUINTE_ICMS: Record<string, string> = { 1: '1 - Contribuinte', 2: '2 - Contribuinte isento', 9: '9 - Não contribuinte' };
/** Atividade fiscal (360-clientes-atividade-fiscal). */
export const ATIVIDADES_FISCAIS: Record<string, string> = { 1: '1 - Consumidor Final', 2: '2 - Revenda', 3: '3 - Indústria', 4: '4 - Transportadora' };

/** Os rótulos da ficha (o lerCampos lê pelo rótulo). */
export const R = {
  nome: 'Nome', fantasia: 'Nome Fantasia', documento: 'Documento', ie: 'Inscrição Estadual', im: 'Inscrição Municipal', contribuinte: 'Contribuinte ICMS',
  simples: 'Optante pelo Simples', cnae: 'CNAE', atividade: 'Atividade Fiscal', rural: 'Produtor Rural', cbsibs: 'Contribuinte CBS/IBS',
  naoTransmitir: 'Não transmitir a NF-e automaticamente', cliente: 'Cliente', fornecedor: 'Fornecedor', transportador: 'Transportador', ativo: 'Ativo',
  cep: 'CEP', endereco: 'Endereço', numero: 'Nº', complemento: 'Complemento', bairro: 'Bairro', cidade: 'Cidade', referencia: 'Ponto de Referência',
  vendedor: 'Vendedor', empresa: 'Empresa Padrão', observacao: 'Observação',
} as const;

const sim = (b: boolean | undefined) => (b ? 'Sim' : '');
export const opcaoCidade = (c: { codigo: string; nome: string } | undefined) => (c ? `${c.codigo} - ${c.nome}` : '');
const cepFormatado = (cep: string) => (/^\d{8}$/.test(cep) ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep);

/** Os valores da ficha (texto, pelo rótulo) de uma pessoa; na nova, os padrões (ativa, cliente). */
export function valoresDaPessoa(p: PessoaErp | null, cidades: Map<string, { codigo: string; nome: string; uf: string }>): Valores {
  if (!p) return { [R.ativo]: 'Sim', [R.cliente]: 'Sim' };
  return {
    [R.nome]: p.nome, [R.fantasia]: p.fantasia, [R.documento]: formatarDocumento(p.documento), [R.ie]: p.inscricaoEstadual, [R.im]: p.inscricaoMunicipal,
    [R.contribuinte]: CONTRIBUINTE_ICMS[p.contribuinteICMS] ?? p.contribuinteICMS, [R.simples]: p.optanteSimples, [R.cnae]: p.cnae,
    [R.atividade]: ATIVIDADES_FISCAIS[p.atividadeFiscal] ?? p.atividadeFiscal, [R.rural]: p.produtorRural, [R.cbsibs]: sim(p.contribuinteCBSIBS),
    [R.naoTransmitir]: sim(p.naoTransmitirNFe), [R.cliente]: sim(p.cliente), [R.fornecedor]: sim(p.fornecedor), [R.transportador]: sim(p.transportador),
    [R.ativo]: sim(p.ativo), [R.cep]: cepFormatado(p.cep), [R.endereco]: p.endereco, [R.numero]: p.numero, [R.complemento]: p.complemento,
    [R.bairro]: p.bairro, [R.cidade]: opcaoCidade(cidades.get(p.cidade)), [R.referencia]: p.pontoReferencia, [R.vendedor]: p.vendedor,
    [R.empresa]: p.empresaPadrao, [R.observacao]: p.observacao,
  };
}

/** A pessoa que vai para a Function, a partir dos valores da ficha e do tipo (F ou J); ou a mensagem do primeiro problema. */
export function pessoaDaFicha(v: Valores, tipo: 'F' | 'J'): Record<string, unknown> | string {
  if (!(v[R.nome] ?? '').trim()) return 'Informe o nome.';
  if (!(v[R.cidade] ?? '').trim()) return 'Informe a cidade.';
  const t = (r: string) => (v[r] ?? '').trim();
  return {
    tipo, nome: t(R.nome), fantasia: t(R.fantasia), documento: t(R.documento).replace(/\D/g, ''), inscricaoEstadual: t(R.ie), inscricaoMunicipal: t(R.im),
    contribuinteICMS: codigoDe(t(R.contribuinte)), optanteSimples: t(R.simples), cnae: t(R.cnae), atividadeFiscal: codigoDe(t(R.atividade)),
    produtorRural: t(R.rural), contribuinteCBSIBS: v[R.cbsibs] === 'Sim', naoTransmitirNFe: v[R.naoTransmitir] === 'Sim',
    cliente: v[R.cliente] === 'Sim', fornecedor: v[R.fornecedor] === 'Sim', transportador: v[R.transportador] === 'Sim', ativo: v[R.ativo] === 'Sim',
    cep: t(R.cep).replace(/\D/g, ''), endereco: t(R.endereco), numero: t(R.numero), complemento: t(R.complemento), bairro: t(R.bairro),
    cidade: codigoDe(t(R.cidade)), pontoReferencia: t(R.referencia), vendedor: t(R.vendedor), empresaPadrao: t(R.empresa), observacao: t(R.observacao),
  };
}
