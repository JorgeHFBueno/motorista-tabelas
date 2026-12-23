import { FieldValue } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { cifrar, decifrar, estaCifrado, lerChave } from './erpCifra.js';
import { db } from './firebaseAdmin.js';
import { editaArea, temCredencial } from './credenciais.js';

// Gravação da pessoa do ERP (Clientes e Fornecedores, erp-pessoas/{codigo}), pela ficha de /erp/pessoas/:codigo. O cliente não grava a
// coleção (Rules): esta Function confere adm2 (no começo só adm2 usa o ERP) e os campos (CPF/CNPJ pelos dígitos verificadores, a
// cidade pelo catálogo) e grava numa transação a pessoa, a entrada dela no índice compacto (erp-indices/pessoas-N) e o histórico
// (erp-historico). A pessoa nova recebe o código pelo contador (erp-contadores/pessoas; o código de pessoa não tem dígito
// verificador). Telefones, e-mails e veículos ainda não se editam pela ficha: a gravação os mantém. Documento repetido é aceito (o
// Elevor tem), mas a resposta avisa quem mais tem o mesmo. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/erp-pessoas.md e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md. A limpeza (tools/erp-elevor/limpezaPessoas.ts) monta o mesmo formato.
// RG e data de nascimento (só pessoa física; decisão do responsável em 2026-12-10) ficam cifrados (rgCifrado, nascimentoCifrado, com a
// chave ERP_CHAVE_DADOS; erpCifra.ts): a ficha manda só o que foi alterado, em `sensiveis`, e o histórico registra que mudou, nunca o
// valor. Os dados bancários da pessoa (física ou jurídica; decisão de 2026-12-10: chave PIX e contas, para pagar o fornecedor e para
// o débito automático) vão da mesma forma, a lista inteira cifrada em dadosBancariosCifrado, com a quantidade de contas em claro.
// erpPessoaRevelar decifra um deles para o adm2 e registra quem viu.
type AnyRecord = Record<string, unknown>;

export const PARTES_INDICE = 2;
export const parteDoIndice = (codigo: string) => `pessoas-${Number(codigo) % PARTES_INDICE}`;

export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const n of [9, 10]) {
    const soma = [...cpf.slice(0, n)].reduce((t, d, i) => t + Number(d) * (n + 1 - i), 0);
    if (((soma * 10) % 11) % 10 !== Number(cpf[n])) return false;
  }
  return true;
}
export function cnpjValido(cnpj: string): boolean {
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const r = pesos.reduce((t, p, i) => t + Number(cnpj[i]) * p, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(cnpj[12]) && dv(13) === Number(cnpj[13]);
}

/** Os textos da ficha, com a regra de cada um (os tamanhos do Elevor). */
const TEXTOS: Record<string, { max: number; obrigatorio?: true; padrao?: RegExp; erro?: string; maiusculas?: true; digitos?: true }> = {
  nome: { max: 120, obrigatorio: true }, fantasia: { max: 100 }, inscricaoEstadual: { max: 18, maiusculas: true }, inscricaoMunicipal: { max: 50 },
  cnae: { max: 5000 }, cep: { max: 8, padrao: /^\d{8}$/, erro: 'CEP: 8 números.', digitos: true }, endereco: { max: 100 }, numero: { max: 10 },
  complemento: { max: 100 }, bairro: { max: 100 }, pontoReferencia: { max: 100 }, observacao: { max: 4000 },
  contribuinteICMS: { max: 1, padrao: /^[129]$/, erro: 'Contribuinte ICMS: 1, 2 ou 9.' }, optanteSimples: { max: 1, padrao: /^[1-4]$/, erro: 'Simples: de 1 a 4.' },
  atividadeFiscal: { max: 1, padrao: /^[1-4]$/, erro: 'Atividade fiscal: de 1 a 4.' }, produtorRural: { max: 1, padrao: /^[1-9]$/, erro: 'Produtor rural: um número.' },
  vendedor: { max: 10, padrao: /^\d+$/, erro: 'Vendedor: o código.' }, empresaPadrao: { max: 10, padrao: /^\d+$/, erro: 'Empresa padrão: o código.' },
};
const LOGICOS = ['cliente', 'fornecedor', 'transportador', 'ativo', 'contribuinteCBSIBS', 'naoTransmitirNFe'];
export const CAMPOS_FICHA = ['tipo', 'documento', 'cidade', ...Object.keys(TEXTOS), ...LOGICOS];

export type Cidades = Map<string, { nome: string; uf: string }>;

/** Os dados pessoais cifrados da pessoa física: o campo do pedido → o campo cifrado no documento. */
export const SENSIVEIS = { rg: 'rgCifrado', nascimento: 'nascimentoCifrado' } as const;
export type Sensivel = keyof typeof SENSIVEIS;
/** Todos os campos cifrados da pessoa (os que a erpPessoaRevelar abre): os pessoais e os dados bancários. */
export const CIFRADOS = { ...SENSIVEIS, dadosBancarios: 'dadosBancariosCifrado' } as const;
export type CampoCifrado = keyof typeof CIFRADOS;

/** Uma conta da pessoa (os campos da TAB_ClientesDadosBancarios do Elevor que o pagamento usa). */
export type ContaPessoa = {
  numeroBanco: string; banco: string; agencia: string; digitoAgencia: string; conta: string; digitoConta: string;
  titular: string; documentoTitular: string; chavePix: string; observacao: string; ativo: boolean;
};
const TEXTOS_CONTA: Record<Exclude<keyof ContaPessoa, 'ativo'>, { max: number; padrao?: RegExp; erro: string; maiusculas?: true; digitos?: true }> = {
  numeroBanco: { max: 3, padrao: /^\d{3}$/, erro: 'o número do banco (3 números)', digitos: true },
  banco: { max: 60, erro: 'o nome do banco (até 60 letras)', maiusculas: true },
  agencia: { max: 5, padrao: /^\d{1,5}$/, erro: 'a agência (até 5 números)', digitos: true },
  digitoAgencia: { max: 2, padrao: /^[0-9X]{1,2}$/, erro: 'o dígito da agência', maiusculas: true },
  conta: { max: 15, padrao: /^\d{1,15}$/, erro: 'a conta (até 15 números)', digitos: true },
  digitoConta: { max: 2, padrao: /^[0-9X]{1,2}$/, erro: 'o dígito da conta', maiusculas: true },
  titular: { max: 120, erro: 'o titular (até 120 letras)', maiusculas: true },
  documentoTitular: { max: 14, padrao: /^(\d{11}|\d{14})$/, erro: 'o CPF ou CNPJ do titular', digitos: true },
  chavePix: { max: 77, erro: 'a chave PIX (até 77 letras)' },
  observacao: { max: 200, erro: 'a observação (até 200 letras)' },
};

/** Confere a lista de contas da pessoa (até 10; cada uma com conta ou chave PIX; documento do titular pelos dígitos). */
export function conferirContasPessoa(entrada: unknown): ContaPessoa[] | string {
  if (!Array.isArray(entrada)) return 'Dados bancários: lista de contas.';
  if (entrada.length > 10) return 'Dados bancários: até 10 contas.';
  const contas: ContaPessoa[] = [];
  for (const [n, bruta] of entrada.entries()) {
    const linha = `Dados bancários, conta ${n + 1}`;
    if (!bruta || typeof bruta !== 'object' || Array.isArray(bruta)) return `${linha}: inválida.`;
    const b = bruta as AnyRecord;
    if (Object.keys(b).some((k) => !(k in TEXTOS_CONTA) && k !== 'ativo')) return `${linha}: campo desconhecido.`;
    const c = { ativo: b.ativo !== false } as ContaPessoa;
    for (const [campo, regra] of Object.entries(TEXTOS_CONTA) as Array<[keyof typeof TEXTOS_CONTA, (typeof TEXTOS_CONTA)[keyof typeof TEXTOS_CONTA]]>) {
      const v = b[campo] ?? '';
      if (typeof v !== 'string') return `${linha}: ${regra.erro}.`;
      const espacos = v.trim().replace(/\s+/g, ' ');
      const limpo = regra.digitos ? espacos.replace(/\D/g, '') : regra.maiusculas ? espacos.toUpperCase() : espacos;
      if (limpo.length > regra.max || (limpo && regra.padrao && !regra.padrao.test(limpo))) return `${linha}: ${regra.erro}.`;
      c[campo] = limpo;
    }
    if (c.documentoTitular && !(c.documentoTitular.length === 11 ? cpfValido(c.documentoTitular) : cnpjValido(c.documentoTitular))) return `${linha}: CPF ou CNPJ do titular inválido.`;
    if (!c.conta && !c.chavePix) return `${linha}: informe a conta ou a chave PIX.`;
    if (c.conta && !c.agencia) return `${linha}: informe a agência.`;
    contas.push(c);
  }
  return contas;
}

/**
 * Confere os dados sensíveis alterados na ficha (só os que vieram; vazio apaga): RG até 20 letras, números, ponto, hífen e barra
 * (em maiúsculas); nascimento AAAA-MM-DD, de 1900 até hoje. Devolve os valores limpos ou a mensagem do problema.
 */
export type SensiveisConferidos = Partial<Record<Sensivel, string>> & { dadosBancarios?: ContaPessoa[] };
export function conferirSensiveis(entrada: unknown, hoje: string): SensiveisConferidos | string {
  if (entrada === undefined || entrada === null) return {};
  if (typeof entrada !== 'object' || Array.isArray(entrada)) return 'Dados pessoais inválidos.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !(k in CIFRADOS))) return 'Campo desconhecido nos dados pessoais.';
  const r: SensiveisConferidos = {};
  if ('dadosBancarios' in bruto) {
    const contas = conferirContasPessoa(bruto.dadosBancarios);
    if (typeof contas === 'string') return contas;
    r.dadosBancarios = contas;
  }
  if ('rg' in bruto) {
    if (typeof bruto.rg !== 'string') return 'RG: texto.';
    const rg = bruto.rg.trim().replace(/\s+/g, ' ').toUpperCase();
    if (rg.length > 20 || !/^[0-9A-Z.\-/ ]*$/.test(rg)) return 'RG: até 20 letras, números, ponto, hífen ou barra.';
    r.rg = rg;
  }
  if ('nascimento' in bruto) {
    if (typeof bruto.nascimento !== 'string') return 'Nascimento: texto.';
    const n = bruto.nascimento.trim();
    const dia = new Date(`${n}T12:00:00Z`);
    const valida = /^\d{4}-\d{2}-\d{2}$/.test(n) && !Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === n;
    if (n && (!valida || n < '1900-01-01' || n > hoje)) return 'Nascimento: uma data de 1900 até hoje.';
    r.nascimento = n;
  }
  return r;
}

/** Os campos cifrados da pessoa nova (e os que faltam na que veio antes deles). */
const VAZIOS = { rgCifrado: '', nascimentoCifrado: '', dadosBancariosCifrado: '', dadosBancariosQuantidade: 0 };

/** O documento sem os campos cifrados (o histórico nunca guarda nem a cifra). */
const semCifrados = (p: AnyRecord) => Object.fromEntries(Object.entries(p).filter(([k]) => !Object.values(CIFRADOS).includes(k as never)));

/** Confere e normaliza os campos da ficha; devolve os campos (com a UF da cidade) ou a mensagem do problema. */
export function conferirPessoa(entrada: unknown, cidades: Cidades): AnyRecord | string {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Pessoa inválida.';
  const bruto = entrada as AnyRecord;
  if (Object.keys(bruto).some((k) => !CAMPOS_FICHA.includes(k))) return 'Campo desconhecido na pessoa.';
  const p: AnyRecord = {};
  if (bruto.tipo !== 'F' && bruto.tipo !== 'J') return 'Tipo: física (F) ou jurídica (J).';
  p.tipo = bruto.tipo;
  for (const [campo, regra] of Object.entries(TEXTOS)) {
    const v = bruto[campo] ?? '';
    if (typeof v !== 'string') return `${campo}: texto.`;
    const espacos = campo === 'observacao' || campo === 'cnae' ? v.trim() : v.trim().replace(/\s+/g, ' ');
    const limpo = regra.digitos ? espacos.replace(/\D/g, '') : regra.maiusculas ? espacos.toUpperCase() : espacos;
    if (regra.obrigatorio && !limpo) return 'Informe o nome.';
    if (limpo.length > regra.max) return `${campo}: até ${regra.max} letras.`;
    if (limpo && regra.padrao && !regra.padrao.test(limpo)) return regra.erro ?? `${campo}: inválido.`;
    p[campo] = limpo;
  }
  const documento = String(bruto.documento ?? '').replace(/\D/g, '');
  if (documento && !(p.tipo === 'F' ? cpfValido(documento) : cnpjValido(documento))) return `${p.tipo === 'F' ? 'CPF' : 'CNPJ'} inválido.`;
  p.documento = documento;
  const cidade = cidades.get(String(bruto.cidade ?? ''));
  if (!cidade) return bruto.cidade ? `Não existe a cidade ${String(bruto.cidade)}.` : 'Informe a cidade.';
  p.cidade = String(bruto.cidade);
  p.uf = cidade.uf;
  for (const campo of LOGICOS) {
    if (typeof (bruto[campo] ?? false) !== 'boolean') return `${campo}: sim ou não.`;
    p[campo] = bruto[campo] ?? false;
  }
  return p;
}

/** A entrada da pessoa no índice compacto (a limpeza monta a mesma, em limpezaPessoas.ts). */
export const entradaIndice = (p: AnyRecord, cidades: Cidades) => ({
  codigo: String(p.codigo), nome: String(p.nome ?? ''), fantasia: String(p.fantasia ?? ''), tipo: String(p.tipo ?? 'J'), documento: String(p.documento ?? ''),
  cidade: cidades.get(String(p.cidade ?? ''))?.nome ?? '', uf: String(p.uf ?? ''),
  telefone: String(((Array.isArray(p.telefones) ? p.telefones : []) as AnyRecord[])[0]?.numero ?? ''),
  cliente: p.cliente === true, fornecedor: p.fornecedor === true, transportador: p.transportador === true, ativo: p.ativo === true,
});

/** O que mudou: campo → { antes, depois } (na inclusão, só o depois). */
export function mudancas(antes: AnyRecord | null, depois: AnyRecord): Record<string, AnyRecord> {
  const r: Record<string, AnyRecord> = {};
  for (const [campo, valor] of Object.entries(depois)) {
    const anterior = antes?.[campo];
    if (JSON.stringify(anterior ?? null) !== JSON.stringify(valor ?? null)) r[campo] = antes ? { antes: anterior ?? null, depois: valor } : { depois: valor };
  }
  return r;
}

const hojeBrasilia = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);

export interface TransacaoPessoas {
  lerPessoa(codigo: string): Promise<AnyRecord | null>;
  lerContador(): Promise<number>;
  /** As duas partes do índice (para a entrada da pessoa e o aviso de documento repetido). */
  lerIndices(): Promise<Record<string, AnyRecord[]>>;
  gravarPessoa(codigo: string, dados: AnyRecord, novo: boolean): void;
  gravarContador(proximo: number): void;
  gravarIndice(parte: string, itens: AnyRecord[]): void;
  gravarHistorico(registro: AnyRecord): void;
}
export interface ErpPessoasStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  cidades(): Promise<Cidades>;
  transacao<T>(fn: (t: TransacaoPessoas) => Promise<T>): Promise<T>;
  /** Cifra um dado sensível (com a chave ERP_CHAVE_DADOS). */
  cifrar(valor: unknown): string;
}

export function createErpPessoasService(store: ErpPessoasStore, hoje = hojeBrasilia) {
  return async (uid: string | undefined, data: unknown): Promise<{ codigo: string; aviso: string }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!editaArea(await store.getEmployee(uid), 'erp-cadastros')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const { codigo: pedido, pessoa: entrada, sensiveis: sensiveisEntrada } = (data ?? {}) as AnyRecord;
    if (pedido !== undefined && pedido !== null && pedido !== '' && (typeof pedido !== 'string' || !/^\d+$/.test(pedido))) {
      throw new HttpsError('invalid-argument', 'Código inválido.');
    }
    const novo = !pedido;
    const cidades = await store.cidades();
    const campos = conferirPessoa(entrada, cidades);
    if (typeof campos === 'string') throw new HttpsError('invalid-argument', campos);
    const sensiveis = conferirSensiveis(sensiveisEntrada, hoje());
    if (typeof sensiveis === 'string') throw new HttpsError('invalid-argument', sensiveis);
    return store.transacao(async (t) => {
      let codigo = novo ? '' : String(pedido);
      let antes: AnyRecord | null = null;
      let proximo = 0;
      if (novo) {
        proximo = await t.lerContador();
        for (let tentativas = 0; ; tentativas++) {
          if (tentativas > 50) throw new HttpsError('aborted', 'Não foi possível dar um código à pessoa.');
          codigo = String(proximo);
          proximo += 1;
          if (!(await t.lerPessoa(codigo))) break;
        }
      } else {
        antes = await t.lerPessoa(codigo);
        if (!antes) throw new HttpsError('not-found', `Não existe a pessoa ${codigo}.`);
      }
      const indices = await t.lerIndices();
      const parte = parteDoIndice(codigo);
      const depois: AnyRecord = novo
        ? { codigo, ...campos, dataCadastro: hoje(), telefones: [], emails: [], veiculos: [], ...VAZIOS }
        : { ...VAZIOS, ...antes, ...campos };
      // Os dados sensíveis: na pessoa jurídica, apagados; na física, só os que a ficha mandou (vazio apaga).
      const alterados: Record<string, AnyRecord> = {};
      for (const [chave, campo] of Object.entries(SENSIVEIS) as Array<[Sensivel, string]>) {
        const valor = campos.tipo === 'J' ? '' : sensiveis[chave];
        if (valor === undefined) continue;
        const tinha = estaCifrado(depois[campo]);
        depois[campo] = valor ? store.cifrar(valor) : '';
        if (valor || tinha) alterados[chave] = { alterado: true, informado: Boolean(valor) };
      }
      // Os dados bancários (física ou jurídica): só quando a ficha mandou; a lista vazia apaga.
      if (sensiveis.dadosBancarios) {
        const contas = sensiveis.dadosBancarios;
        const tinha = estaCifrado(depois.dadosBancariosCifrado);
        depois.dadosBancariosCifrado = contas.length ? store.cifrar(contas) : '';
        depois.dadosBancariosQuantidade = contas.length;
        if (contas.length || tinha) alterados.dadosBancarios = { alterado: true, informado: contas.length > 0, contas: contas.length };
      }
      const outros = campos.documento
        ? Object.values(indices).flat().filter((e) => e.documento === campos.documento && String(e.codigo) !== codigo).map((e) => String(e.codigo))
        : [];
      const itens = [...(indices[parte] ?? []).filter((i) => String(i.codigo) !== codigo), entradaIndice(depois, cidades)]
        .sort((a, b) => Number(a.codigo) - Number(b.codigo));
      t.gravarPessoa(codigo, { ...depois, atualizadoPor: uid }, novo);
      if (novo) t.gravarContador(proximo);
      t.gravarIndice(parte, itens);
      t.gravarHistorico({
        uid, colecao: 'erp-pessoas', codigo, acao: novo ? 'inclusao' : 'alteracao',
        mudancas: { ...mudancas(antes && semCifrados(antes), novo ? semCifrados(depois) : campos), ...alterados },
      });
      return { codigo, aviso: outros.length ? `Outras pessoas com o mesmo ${campos.tipo === 'F' ? 'CPF' : 'CNPJ'}: ${outros.join(', ')}.` : '' };
    });
  };
}

const service = createErpPessoasService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async cidades() {
    const s = await db.collection('erp-catalogos').doc('cidades').get();
    const itens = Array.isArray(s.get('itens')) ? (s.get('itens') as AnyRecord[]) : [];
    return new Map(itens.map((c) => [String(c.codigo), { nome: String(c.nome ?? ''), uf: String(c.uf ?? '') }]));
  },
  async transacao(fn) {
    return db.runTransaction(async (tx) => fn({
      async lerPessoa(codigo) {
        const s = await tx.get(db.collection('erp-pessoas').doc(codigo));
        return s.exists ? (s.data() as AnyRecord) : null;
      },
      async lerContador() {
        const s = await tx.get(db.collection('erp-contadores').doc('pessoas'));
        const proximo = Number(s.get('proximo'));
        if (!Number.isSafeInteger(proximo) || proximo < 1) throw new HttpsError('failed-precondition', 'O contador de pessoas não está configurado.');
        return proximo;
      },
      async lerIndices() {
        const partes = Array.from({ length: PARTES_INDICE }, (_, n) => `pessoas-${n}`);
        const snaps = await Promise.all(partes.map((p) => tx.get(db.collection('erp-indices').doc(p))));
        return Object.fromEntries(snaps.map((s, n) => [partes[n], Array.isArray(s.get('itens')) ? (s.get('itens') as AnyRecord[]) : []]));
      },
      gravarPessoa(codigo, dados, novo) {
        const agora = FieldValue.serverTimestamp();
        tx.set(db.collection('erp-pessoas').doc(codigo), novo ? { ...dados, atualizadoEm: agora, criadoEm: agora } : { ...dados, atualizadoEm: agora });
      },
      gravarContador(proximo) { tx.set(db.collection('erp-contadores').doc('pessoas'), { proximo }, { merge: true }); },
      gravarIndice(parte, itens) { tx.set(db.collection('erp-indices').doc(parte), { itens }, { merge: true }); },
      gravarHistorico(registro) { tx.set(db.collection('erp-historico').doc(), { ...registro, quando: FieldValue.serverTimestamp() }); },
    }));
  },
  cifrar: (valor) => cifrar(valor, lerChave(chaveDados.value())),
});

const chaveDados = defineSecret('ERP_CHAVE_DADOS');

export const erpPessoaGravar = onCall({ region: 'southamerica-east1', secrets: [chaveDados] }, (request) => service(request.auth?.uid, request.data));

export interface ErpPessoaRevelarStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  lerPessoa(codigo: string): Promise<AnyRecord | null>;
  gravarHistorico(registro: AnyRecord): Promise<void>;
  decifrar(texto: string): unknown;
}

/**
 * Revela um dado sensível da pessoa (rg ou nascimento) para o adm2, registrando em erp-historico quem viu e quando (acao
 * 'visualizacao', sem o valor). Devolve { valor }: o texto do RG ou do nascimento ('' quando não está informado) ou a lista de contas ([]).
 */
export function createErpPessoaRevelarService(store: ErpPessoaRevelarStore) {
  return async (uid: string | undefined, data: unknown): Promise<{ valor: unknown }> => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    if (!temCredencial(await store.getEmployee(uid), 'adm2')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
    const { codigo, campo } = (data ?? {}) as AnyRecord;
    if (typeof codigo !== 'string' || !/^\d+$/.test(codigo)) throw new HttpsError('invalid-argument', 'Código inválido.');
    if (typeof campo !== 'string' || !(campo in CIFRADOS)) throw new HttpsError('invalid-argument', 'Campo inválido.');
    const pessoa = await store.lerPessoa(codigo);
    if (!pessoa) throw new HttpsError('not-found', `Não existe a pessoa ${codigo}.`);
    const cifrado = pessoa[CIFRADOS[campo as CampoCifrado]];
    const vazio = campo === 'dadosBancarios' ? [] : '';
    const valor = estaCifrado(cifrado) ? (store.decifrar(cifrado) ?? vazio) : vazio;
    await store.gravarHistorico({ uid, colecao: 'erp-pessoas', codigo, acao: 'visualizacao', campo, informado: Array.isArray(valor) ? valor.length > 0 : Boolean(valor) });
    return { valor };
  };
}

const revelar = createErpPessoaRevelarService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async lerPessoa(codigo) {
    const s = await db.collection('erp-pessoas').doc(codigo).get();
    return s.exists ? (s.data() as AnyRecord) : null;
  },
  async gravarHistorico(registro) { await db.collection('erp-historico').add({ ...registro, quando: FieldValue.serverTimestamp() }); },
  decifrar: (texto) => decifrar(texto, lerChave(chaveDados.value())),
});

export const erpPessoaRevelar = onCall({ region: 'southamerica-east1', secrets: [chaveDados] }, (request) => revelar(request.auth?.uid, request.data));
