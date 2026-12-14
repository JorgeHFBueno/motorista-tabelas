/* Limpeza de Pessoas (Clientes e Fornecedores) e Cidades (ficha de 2026-12-08; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md,
 * "Limpeza de 360 para erp"): 360-clientes e as filhas que vivem dentro da pessoa (telefones, e-mails e veículos) → erp-pessoas/{codigo},
 * o índice compacto erp-indices/pessoas-0..1 e o contador erp-contadores/pessoas; 360-cidades → erp-catalogos/cidades. Funções puras:
 * o limpar.ts lê as 360-*, busca a chave dos dados (só na memória) e grava. Dados pessoais pelos níveis aprovados em 2026-12-07:
 * CPF, nome, endereço, telefone e e-mail em claro, protegidos pelas Rules (só adm2). RG e nascimento (decisão de 2026-12-10) ficam
 * cifrados: decifrados só na memória para limpar (o vazio fica vazio) e cifrados de novo com a mesma chave, em rgCifrado e
 * nascimentoCifrado. Sexo, filiação, renda, profissão, estado civil, dados do trabalho e certificado digital ficam fora (nem são decifrados). */
import type { Linha } from './bruto360';
import { consertarTexto } from './limpezaFinanceiro';
import { textoDoHtml } from './limpezaProdutos';

export const PARTES_INDICE_PESSOAS = 2;
export const parteDoIndicePessoas = (codigo: string) => `pessoas-${Number(codigo) % PARTES_INDICE_PESSOAS}`;

// ---------------- Cidades

export type ItemCidade = { codigo: string; nome: string; uf: string; ibge: string; cep: string; tom: string; aliquotaISS: string };

/** 360-cidades → erp-catalogos/cidades: a lista inteira (5.573, cerca de 450 KB) num documento, em ordem do código. */
export function cidadesDoElevor(linhas: Linha[]): ItemCidade[] {
  const itens = linhas.map((c) => ({
    codigo: String(c.Cod ?? '').trim(), nome: String(c.Descricao ?? '').trim().replace(/\s+/g, ' '), uf: String(c.Estado ?? '').trim().toUpperCase(),
    ibge: String(c.CodCidadeIBGE ?? '').replace(/\D/g, ''), cep: String(c.CEP ?? '').replace(/\D/g, ''), tom: String(c.CodigoTOM ?? '').trim(),
    aliquotaISS: Number(c.AliquotaISSQN ?? 0) ? String(Number(c.AliquotaISSQN)) : '',
  }));
  if (itens.some((c) => !/^\d+$/.test(c.codigo) || !c.nome || !/^[A-Z]{2}$/.test(c.uf))) throw new Error('Cidades: cidade sem código, nome ou UF.');
  if (new Set(itens.map((c) => c.codigo)).size !== itens.length) throw new Error('Cidades: código repetido.');
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

// ---------------- Pessoas

export type TelefonePessoa = { tipo: string; numero: string; descricao: string };
export type EmailPessoa = { email: string; tipo: string; descricao: string };
export type VeiculoPessoa = { placa: string; uf: string; modelo: string };
export type PessoaErp = {
  codigo: string; tipo: 'F' | 'J'; nome: string; fantasia: string; documento: string; inscricaoEstadual: string; inscricaoMunicipal: string;
  contribuinteICMS: string; optanteSimples: string; cnae: string; atividadeFiscal: string; produtorRural: string; contribuinteCBSIBS: boolean;
  naoTransmitirNFe: boolean; cliente: boolean; fornecedor: boolean; transportador: boolean;
  cep: string; endereco: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; pontoReferencia: string;
  vendedor: string; empresaPadrao: string; observacao: string; ativo: boolean; dataCadastro: string;
  telefones: TelefonePessoa[]; emails: EmailPessoa[]; veiculos: VeiculoPessoa[];
  /** RG e nascimento cifrados ("cifra:v1:..."), ou vazio quando não informado ou na pessoa jurídica. */
  rgCifrado: string; nascimentoCifrado: string;
  /** As contas da pessoa, a lista inteira cifrada (ou vazio), e quantas são. */
  dadosBancariosCifrado: string; dadosBancariosQuantidade: number;
};
export type EntradaIndicePessoa = {
  codigo: string; nome: string; fantasia: string; tipo: 'F' | 'J'; documento: string; cidade: string; uf: string; telefone: string;
  cliente: boolean; fornecedor: boolean; transportador: boolean; ativo: boolean;
};

const texto = (v: unknown) => consertarTexto(String(v ?? '')).trim().replace(/\s+/g, ' ');
const verdade = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true';
const codigoOuVazio = (v: unknown) => { const s = String(v ?? '').trim(); return ['', '0', '-1', 'null'].includes(s) ? '' : s; };
const porCodigo = (linhas: Linha[], campo: string) => {
  const m = new Map<string, Linha[]>();
  for (const l of linhas) m.set(String(l[campo]), [...(m.get(String(l[campo])) ?? []), l]);
  return m;
};

/** Pessoa que é só funcionário (sem ser cliente, fornecedor nem transportador): fica fora (os funcionários são do RH/SCI). */
export const soFuncionario = (c: Linha) => verdade(c.Funcionario) && !verdade(c.Cliente) && !verdade(c.Fornecedor) && !verdade(c.Transportador);

/** Os telefones da pessoa: o Telefone da ficha e os da TAB_Telefones (Tabela = TAB_Clientes), sem repetir o número. */
export function telefonesDe(principal: unknown, linhas: Linha[], tipos: Map<string, string>): TelefonePessoa[] {
  const lista: TelefonePessoa[] = [];
  const vistos = new Set<string>();
  const por = (numero: string, tipo: string, descricao: string) => {
    const digitos = numero.replace(/\D/g, '');
    if (!digitos || vistos.has(digitos)) return;
    vistos.add(digitos);
    lista.push({ tipo, numero: texto(numero), descricao: texto(descricao) });
  };
  for (const parte of String(principal ?? '').split(/[/;]/)) por(parte, '', '');
  for (const l of linhas) por(String(l.Descricao ?? ''), tipos.get(String(l.CodTelefonesTipos)) ?? '', String(l.DescricaoTelefone ?? ''));
  return lista;
}

/** Os e-mails da pessoa: o E-mail da ficha (um ou vários, separados por ; ou ,) e os da TAB_ClientesEmail, sem repetir. */
export function emailsDe(principal: unknown, linhas: Linha[]): EmailPessoa[] {
  const lista: EmailPessoa[] = [];
  const vistos = new Set<string>();
  const por = (email: string, tipo: string, descricao: string) => {
    const e = email.trim().toLowerCase();
    if (!e || vistos.has(e)) return;
    vistos.add(e);
    lista.push({ email: e, tipo, descricao: textoDoHtml(descricao).replace(/\s+/g, ' ').trim() });
  };
  for (const parte of String(principal ?? '').split(/[;,\s]+/)) por(parte, '', '');
  for (const l of linhas) por(String(l.Email ?? ''), codigoOuVazio(l.Tipo), String(l.Descricao ?? ''));
  return lista;
}

export type FontesPessoas = {
  clientes: Linha[]; telefones: Linha[]; tiposTelefone: Linha[]; emails: Linha[]; veiculos: Linha[]; cidades: Linha[];
  /** 360-clientes-dados-bancarios (vazia no backup de março; cifrada, menos os códigos e o banco). */
  dadosBancarios?: Linha[];
};

/** Uma conta da pessoa, no formato da Function erpPessoaGravar (functions/erpPessoas.ts, ContaPessoa). */
export type ContaPessoa = {
  numeroBanco: string; banco: string; agencia: string; digitoAgencia: string; conta: string; digitoConta: string;
  titular: string; documentoTitular: string; chavePix: string; observacao: string; ativo: boolean;
};

/**
 * As contas de uma pessoa a partir da TAB_ClientesDadosBancarios, com as colunas já decifradas por `abrir`: só as que têm conta ou
 * chave PIX; números sem pontuação, banco e titular em maiúsculas. Ficam fora as colunas de referência para crédito (telefone, cartão,
 * limite e gerente).
 */
export function contasDaPessoa(linhas: Linha[], abrir: (v: unknown) => unknown): ContaPessoa[] {
  const t = (v: unknown) => String(abrir(v) ?? '').trim().replace(/\s+/g, ' ');
  const digitos = (v: unknown) => t(v).replace(/\D/g, '');
  return linhas.map((l) => ({
    numeroBanco: digitos(l.NumeroBanco).padStart(3, '0').replace(/^000$/, ''), banco: t(l.Banco).toUpperCase(), agencia: digitos(l.Agencia),
    digitoAgencia: t(l.DigitoAgencia).toUpperCase(), conta: digitos(l.Conta), digitoConta: t(l.DigitoConta).toUpperCase(), titular: t(l.NomeTitular).toUpperCase(),
    documentoTitular: digitos(l.CpfCnpjTitular), chavePix: t(l.ChavePix), observacao: t(l.ObservacoesBancarias), ativo: l.Ativo !== false,
  })).filter((c) => c.conta || c.chavePix).slice(0, 10);
}

/** Uma pessoa do Elevor no formato do ERP. `cpf` é o CPF já decifrado; `rgCifrado` e `nascimentoCifrado` já cifrados de novo (ou vazios). */
export function pessoaDoElevor(c: Linha, ctx: {
  cpf: string; rgCifrado: string; nascimentoCifrado: string; dadosBancariosCifrado: string; dadosBancariosQuantidade: number; cidades: Map<string, ItemCidade>; telefones: Linha[]; tiposTelefone: Map<string, string>; emails: Linha[]; veiculos: Linha[];
}): PessoaErp {
  const tipo = verdade(c.TipoPessoa) ? 'J' : 'F';
  const cidade = ctx.cidades.get(String(c.CodCidades ?? ''));
  return {
    codigo: String(c.Cod), tipo, nome: texto(c.Descricao), fantasia: texto(c.NomeFantasia),
    documento: tipo === 'J' ? String(c.CNPJ ?? '').replace(/\D/g, '') : ctx.cpf.replace(/\D/g, ''),
    inscricaoEstadual: texto(c.InscricaoEstadual).toUpperCase(), inscricaoMunicipal: texto(c.InscricaoMunicipal),
    contribuinteICMS: codigoOuVazio(c.ContribuinteICMS), optanteSimples: codigoOuVazio(c.OptantePeloSimples), cnae: texto(c.CNAE),
    atividadeFiscal: codigoOuVazio(c.CodClientesAtividadeFiscal), produtorRural: codigoOuVazio(c.IndicativoAquisicaoProdutorRural),
    contribuinteCBSIBS: verdade(c.ContribuinteCBSIBS), naoTransmitirNFe: verdade(c.NaoTransmitirAutomaticamenteNFeSefaz),
    cliente: verdade(c.Cliente), fornecedor: verdade(c.Fornecedor), transportador: verdade(c.Transportador),
    cep: String(c.CEP ?? '').replace(/\D/g, ''), endereco: texto(c.Endereco), numero: texto(c.EnderecoNumero), complemento: texto(c.EnderecoComplemento),
    bairro: texto(c.Bairro), cidade: cidade?.codigo ?? '', uf: cidade?.uf ?? '', pontoReferencia: texto(c.PontoReferencia),
    vendedor: codigoOuVazio(c.CodVendedores), empresaPadrao: codigoOuVazio(c.CodEmpresasPadrao), observacao: String(c.Observacao ?? '').trim(),
    ativo: c.Ativo !== false, dataCadastro: String(c.DataCadastro ?? '').slice(0, 10),
    telefones: telefonesDe(c.Telefone, ctx.telefones, ctx.tiposTelefone),
    emails: emailsDe(c.Email, ctx.emails),
    veiculos: ctx.veiculos.filter((v) => v.Ativo !== false).map((v) => ({ placa: texto(v.Placa).toUpperCase().replace(/[^A-Z0-9]/g, ''), uf: texto(v.UF).toUpperCase(), modelo: texto(v.DescricaoVeiculos ?? v.Modelo) }))
      .filter((v, i, todos) => v.placa && todos.findIndex((x) => x.placa === v.placa) === i),
    rgCifrado: tipo === 'F' ? ctx.rgCifrado : '', nascimentoCifrado: tipo === 'F' ? ctx.nascimentoCifrado : '',
    dadosBancariosCifrado: ctx.dadosBancariosCifrado, dadosBancariosQuantidade: ctx.dadosBancariosQuantidade,
  };
}

/** O RG limpo: sem espaços sobrando, em maiúsculas (vazio fica vazio). */
export const rgLimpo = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
/** A data de nascimento AAAA-MM-DD (de 1900 até `hoje`), ou vazio. */
export function nascimentoLimpo(v: unknown, hoje: string): string {
  const d = String(v ?? '').trim().slice(0, 10);
  const dia = new Date(`${d}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === d && d >= '1900-01-01' && d <= hoje ? d : '';
}

/** A entrada da pessoa no índice compacto (a Function erpPessoaGravar monta a mesma). `cidade` é o nome, para a consulta. */
export const entradaIndicePessoa = (p: PessoaErp, cidades: Map<string, ItemCidade>): EntradaIndicePessoa => ({
  codigo: p.codigo, nome: p.nome, fantasia: p.fantasia, tipo: p.tipo, documento: p.documento, cidade: cidades.get(p.cidade)?.nome ?? '', uf: p.uf,
  telefone: p.telefones[0]?.numero ?? '', cliente: p.cliente, fornecedor: p.fornecedor, transportador: p.transportador, ativo: p.ativo,
});

/**
 * 360-clientes (e filhas) → os documentos do ERP: erp-pessoas/{codigo}, erp-indices/pessoas-0..1 ({ itens }, em ordem do código) e
 * erp-contadores/pessoas ({ proximo }: o código seguinte ao maior; o código de pessoa não tem dígito verificador). `cifra.decifrar`
 * recebe o valor cifrado da 360 e devolve o valor (CPF, RG, nascimento); `cifra.cifrar` cifra o RG e o nascimento limpos.
 */
export function pessoasDoElevor(f: FontesPessoas, cifra: { decifrar: (cifrado: unknown) => unknown; cifrar: (valor: unknown) => string },
  hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)): Record<string, Record<string, unknown>> {
  const cidades = new Map(cidadesDoElevor(f.cidades).map((c) => [c.codigo, c]));
  const tiposTelefone = new Map(f.tiposTelefone.map((t) => [String(t.Cod), texto(t.Descricao)]));
  const telefones = porCodigo(f.telefones.filter((t) => String(t.Tabela) === 'TAB_Clientes'), 'CodCadastro');
  const emails = porCodigo(f.emails, 'CodClientes');
  const veiculos = porCodigo(f.veiculos, 'CodClientes');
  const dadosBancarios = porCodigo(f.dadosBancarios ?? [], 'CodClientes');
  const codigos = new Set<string>();
  const pessoas = f.clientes.filter((c) => !soFuncionario(c)).map((c) => {
    const codigo = String(c.Cod ?? '');
    if (!/^\d+$/.test(codigo)) throw new Error(`Pessoas: Cod inválido (${codigo}).`);
    if (codigos.has(codigo)) throw new Error(`Pessoas: Cod repetido (${codigo}).`);
    codigos.add(codigo);
    if (!cidades.has(String(c.CodCidades))) throw new Error(`Pessoas: ${codigo} na cidade ${c.CodCidades}, que não existe.`);
    const contas = contasDaPessoa(dadosBancarios.get(codigo) ?? [], cifra.decifrar);
    const fisica = !verdade(c.TipoPessoa);
    const cpf = fisica ? String(cifra.decifrar(c.CPF) ?? '') : '';
    const rg = fisica ? rgLimpo(cifra.decifrar(c.RG)) : '';
    const nascimento = fisica ? nascimentoLimpo(cifra.decifrar(c.DataNascimento), hoje) : '';
    return pessoaDoElevor(c, {
      cpf, rgCifrado: rg ? cifra.cifrar(rg) : '', nascimentoCifrado: nascimento ? cifra.cifrar(nascimento) : '',
      dadosBancariosCifrado: contas.length ? cifra.cifrar(contas) : '', dadosBancariosQuantidade: contas.length, cidades, tiposTelefone, telefones: telefones.get(codigo) ?? [], emails: emails.get(codigo) ?? [], veiculos: veiculos.get(codigo) ?? [],
    });
  }).sort((a, b) => Number(a.codigo) - Number(b.codigo));
  const docs: Record<string, Record<string, unknown>> = {};
  for (const p of pessoas) docs[`erp-pessoas/${p.codigo}`] = p;
  for (let n = 0; n < PARTES_INDICE_PESSOAS; n++) docs[`erp-indices/pessoas-${n}`] = { itens: [] as EntradaIndicePessoa[] };
  for (const p of pessoas) (docs[`erp-indices/${parteDoIndicePessoas(p.codigo)}`].itens as EntradaIndicePessoa[]).push(entradaIndicePessoa(p, cidades));
  docs['erp-contadores/pessoas'] = { proximo: Math.max(0, ...f.clientes.map((c) => Number(c.Cod) || 0)) + 1 };
  return docs;
}

/** CPF válido (os dois dígitos verificadores). */
export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const n of [9, 10]) {
    const soma = [...cpf.slice(0, n)].reduce((t, d, i) => t + Number(d) * (n + 1 - i), 0);
    if (((soma * 10) % 11) % 10 !== Number(cpf[n])) return false;
  }
  return true;
}
/** CNPJ válido (os dois dígitos verificadores). */
export function cnpjValido(cnpj: string): boolean {
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const r = pesos.reduce((t, p, i) => t + Number(cnpj[i]) * p, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(cnpj[12]) && dv(13) === Number(cnpj[13]);
}
