// Escritório › DDA › Lançar no ERP (2026-12-23; Manuscript 01_FIRESTORE/COLECOES/escritorio-dda.md#lançamento): regras sem Firebase.
// A pessoa pede o lançamento de um boleto sem título; o robô simula na tela do Elevor (preenche, relê e não grava); a pessoa
// confere a simulação e aprova; o robô grava e devolve o código. Dois tipos: "titulo" (título a pagar avulso, sem nota) e
// "nota" (entrada da NF-e pelo XML, com as parcelas; a mercadoria já chegou). O `titulo` do documento é o código do título ou da nota.
// - O que vem do DDA e do ERP (empresa, fornecedor, valor, vencimento) sai do Storage, nunca do cliente.
// - A aprovação vale para uma versão: mudar qualquer dado volta para a simulação.
// - Gravação de resultado duvidoso vira "incerto" e nunca é repetida pelo robô: uma pessoa confere no ERP e diz o que houve.
import { DdaInvalido } from './escritorioDominio.js';

type AnyRecord = Record<string, any>;

export const VERSAO_LANCADOR = 1;
export const VALIDADE_MS = 24 * 60 * 60 * 1000;
export const STATUS = ['pedido', 'simulando', 'simulado', 'aprovado', 'gravando', 'gravado', 'erro', 'incerto', 'cancelado'] as const;
export type StatusLancamento = (typeof STATUS)[number];
/** O que o robô busca: o que ele tem a fazer e o que deixou pela metade. */
export const STATUS_DO_ROBO: readonly StatusLancamento[] = ['pedido', 'simulando', 'aprovado', 'gravando'];
export const CAMINHOS = ['titulo', 'nota', 'nota_existe', 'sem_cadastro'] as const;
export const TIPOS_DOCUMENTO = ['DEP', 'COM'] as const;
export const TIPOS_LANCAMENTO = ['titulo', 'nota'] as const;
export type TipoLancamento = (typeof TIPOS_LANCAMENTO)[number];
/** O que o robô grava, do `?grava=` da fila: os tipos, separados por vírgula. "1" é o robô de antes dos tipos, que só grava o título. Tipo desconhecido não libera nada. */
export const tiposDoRobo = (grava: unknown): TipoLancamento[] =>
  grava === '1' ? ['titulo'] : TIPOS_LANCAMENTO.filter((t) => typeof grava === 'string' && grava.split(',').includes(t));

/** Pedido que não pode ser aceito: a tela mostra a mensagem (e a API responde 409). */
export class LancamentoRecusado extends Error {}
const recusa = (motivo: string): never => { throw new LancamentoRecusado(motivo); };
const falha = (motivo: string): never => { throw new DdaInvalido(motivo); };

const ehObjeto = (v: unknown): v is AnyRecord => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const data = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const texto = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const codigo = (v: unknown): v is string => typeof v === 'string' && /^\d{1,12}$/.test(v);
const conta = (v: unknown): v is string => typeof v === 'string' && /^\d+(\.\d+){1,6}$/.test(v) && v.length <= 30;
// eslint-disable-next-line no-control-regex
const limpo = (v: string) => v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- o que o robô manda (PUT /lancador)

const id16 = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
const positivo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const centavos = (v: number) => Math.round(v * 100);

/** A nota do boleto que ainda não está no ERP. Sem `impedimento`, tem de vir completa: é o que a pessoa vê e o robô lança. */
function conferirEntrada(e: unknown, onde: string) {
  if (!ehObjeto(e) || !id16(e.id) || !texto(e.numero, 20) || typeof e.impedimento !== 'string' || e.impedimento.length > 300 || !Array.isArray(e.itens) || !Array.isArray(e.parcelas)) {
    return falha(`${onde}: "entrada" precisa ser null ou { id, numero, emissao, valor, itens, parcelas, natureza, impedimento }.`);
  }
  if (e.itens.length > 100 || !e.itens.every((i: unknown) => ehObjeto(i) && texto(i.descricao, 120) && typeof i.quantidade === 'number' && typeof i.unidade === 'string' && i.unidade.length <= 10
    && typeof i.valor === 'number' && (i.produto === null || codigo(i.produto)))) falha(`${onde}: "entrada.itens" precisa ser uma lista de { descricao, quantidade, unidade, valor, produto (ou null) }.`);
  if (e.parcelas.length > 60 || !e.parcelas.every((p: unknown) => ehObjeto(p) && data(p.vencimento) && positivo(p.valor))) falha(`${onde}: "entrada.parcelas" precisa ser uma lista de { vencimento, valor }.`);
  if (e.natureza !== null && !codigo(e.natureza)) falha(`${onde}: "entrada.natureza" precisa ser null ou o código da natureza.`);
  if (e.emissao !== null && !data(e.emissao)) falha(`${onde}: "entrada.emissao" precisa ser null ou AAAA-MM-DD.`);
  if (e.valor !== null && !positivo(e.valor)) falha(`${onde}: "entrada.valor" precisa ser null ou um número maior que zero.`);
  if (e.impedimento) return undefined;
  if (e.emissao === null || e.valor === null || !e.itens.length || e.itens.some((i: AnyRecord) => i.produto === null)) falha(`${onde}: "entrada" sem impedimento pede emissão, valor e todos os itens com produto.`);
  if ((e.parcelas as AnyRecord[]).reduce((s, p) => s + centavos(p.valor), 0) !== centavos(e.valor)) falha(`${onde}: as parcelas da "entrada" não somam o valor da nota.`);
  return undefined;
}

/** Planos, centros e, por boleto sem título, o caminho do lançamento e a sugestão. Recusa (DdaInvalido) com o primeiro problema. */
export function conferirLancador(r: unknown) {
  if (!ehObjeto(r)) return falha('O corpo precisa ser o lançador em JSON (um objeto).');
  if (r.versao !== VERSAO_LANCADOR) falha(`"versao" precisa ser ${VERSAO_LANCADOR}.`);
  if (typeof r.geradoEm !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(r.geradoEm) || Number.isNaN(Date.parse(r.geradoEm))) falha('"geradoEm" precisa ser data e hora com o fuso.');
  if (/\d{44}/.test(JSON.stringify(r).replace(/[ .]/g, ''))) falha('O lançador não pode ter código de barras, linha digitável nem chave de nota.');
  const { planos, centros, boletos } = r;
  if (!Array.isArray(planos) || !planos.length || planos.length > 1000 || !planos.every((p) => ehObjeto(p) && conta(p.conta) && texto(p.nome, 120))) falha('"planos" precisa ser uma lista de { conta, nome }.');
  if (new Set((planos as AnyRecord[]).map((p) => p.conta)).size !== (planos as unknown[]).length) falha('"planos": conta repetida.');
  if (!Array.isArray(centros) || !centros.length || centros.length > 50 || !centros.every((c) => ehObjeto(c) && codigo(c.codigo) && texto(c.nome, 80) && Array.isArray(c.subcentros)
    && c.subcentros.length <= 2000 && c.subcentros.every((s: unknown) => ehObjeto(s) && codigo(s.codigo) && texto(s.nome, 200)))) falha('"centros" precisa ser uma lista de { codigo, nome, subcentros: [{ codigo, nome }] }.');
  // `naturezas` e a `entrada` dos boletos entraram depois (2026-12-23): o lançador de antes, sem elas, continua valendo.
  if (r.naturezas !== undefined && !(Array.isArray(r.naturezas) && r.naturezas.length <= 200 && r.naturezas.every((n: unknown) => ehObjeto(n) && codigo(n.codigo) && texto(n.nome, 120)))) falha('"naturezas" precisa ser uma lista de { codigo, nome }.');
  if (!Array.isArray(boletos) || boletos.length > 5000) return falha('"boletos" precisa ser uma lista.');
  const ids = new Set<string>();
  boletos.forEach((b: unknown, i: number) => {
    const onde = `boletos[${i}]`;
    if (!ehObjeto(b) || typeof b.id !== 'string' || !/^[0-9a-f]{16}$/.test(b.id) || ids.has(b.id)) falha(`${onde}: "id" precisa ser o do retrato do DDA, sem repetir.`);
    const x = b as AnyRecord;
    ids.add(x.id);
    if (!CAMINHOS.includes(x.caminho)) falha(`${onde}: "caminho" precisa ser um de: ${CAMINHOS.join(', ')}.`);
    if (x.nota !== null && !(ehObjeto(x.nota) && texto(x.nota.numero, 20) && ['fiscal', 'erp'].includes(x.nota.onde))) falha(`${onde}: "nota" precisa ser null ou { numero, onde: "fiscal" ou "erp" }.`);
    if ((x.caminho === 'nota_existe') !== (x.nota !== null)) falha(`${onde}: "nota" vem com o caminho "nota_existe", e só com ele.`);
    if (x.entrada !== undefined && x.entrada !== null) {
      if (x.caminho !== 'nota_existe') falha(`${onde}: "entrada" só vem com o caminho "nota_existe".`);
      if (x.nota.onde !== 'fiscal' && !x.entrada.impedimento) falha(`${onde}: "entrada" sem impedimento pede a nota só no fiscal: esta já está no ERP.`);
      conferirEntrada(x.entrada, onde);
      if (!x.entrada.impedimento && x.fornecedor === null) falha(`${onde}: "entrada" sem impedimento pede o "fornecedor" do ERP.`);
    }
    // A nota de serviço do fornecedor que a equipe lança como título avulso (2026-12-24): não impede o título, mas a pessoa precisa saber que ela existe.
    if (x.notaServico !== undefined && x.notaServico !== null && !(x.caminho === 'titulo' && ehObjeto(x.notaServico) && texto(x.notaServico.numero, 20))) {
      falha(`${onde}: "notaServico" precisa ser null ou { numero }, e só vem com o caminho "titulo".`);
    }
    if (x.emissao !== null && !data(x.emissao)) falha(`${onde}: "emissao" precisa ser null ou AAAA-MM-DD.`);
    if (x.fornecedor !== null && !(ehObjeto(x.fornecedor) && codigo(x.fornecedor.codigo) && texto(x.fornecedor.nome, 200))) falha(`${onde}: "fornecedor" precisa ser null ou { codigo, nome } do ERP.`);
    if ((x.caminho === 'titulo' || x.caminho === 'nota') && x.fornecedor === null) falha(`${onde}: o caminho "${x.caminho}" pede o "fornecedor" do ERP.`);
    if (x.modelo !== null && !(ehObjeto(x.modelo) && codigo(x.modelo.titulo) && (x.modelo.conta === null || conta(x.modelo.conta)) && typeof x.modelo.historico === 'string' && x.modelo.historico.length <= 200)) {
      falha(`${onde}: "modelo" precisa ser null ou { titulo, conta (ou null), historico (até 200) }.`);
    }
  });
  return { versao: VERSAO_LANCADOR, geradoEm: r.geradoEm as string, planos: (planos as unknown[]).length, centros: (centros as unknown[]).length, boletos: boletos.length };
}

// ---------------------------------------------------------------- o pedido da pessoa

export type DadosLancamento = {
  numero: string; sequencia: number; tipoDocumento: (typeof TIPOS_DOCUMENTO)[number]; emissao: string;
  plano: { conta: string; nome: string }; centro: { codigo: string; nome: string }; subcentro: { codigo: string; nome: string } | null; historico: string;
};

/** O boleto tem de estar no DDA de agora e a conferência desse mesmo arquivo tem de dizer que ele não tem título. */
export function boletoSemTitulo(id: unknown, retrato: AnyRecord | null, conferencia: AnyRecord | null) {
  if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id)) return recusa('Boleto inválido.');
  const empresa = retrato?.empresas?.find((e: AnyRecord) => e.boletos.some((b: AnyRecord) => b.id === id)) as AnyRecord | undefined;
  if (!empresa) return recusa('Este boleto não está mais no DDA: foi pago ou baixado.');
  const boleto = empresa.boletos.find((b: AnyRecord) => b.id === id) as AnyRecord;
  const conf = conferencia?.empresas?.find((e: AnyRecord) => e.nome === empresa.nome && e.dia === empresa.dia) as AnyRecord | undefined;
  const situacao = conf?.boletos.find((b: AnyRecord) => b.id === id)?.situacao;
  if (!situacao) return recusa('A conferência com o ERP deste boleto ainda não foi feita. Tente depois da próxima rodada do robô.');
  if (situacao !== 'sem_titulo') return recusa('A conferência achou um título no ERP para este boleto. Atualize a tela.');
  return { empresa: empresa.nome as string, boleto };
}

type Fontes = { retrato: AnyRecord | null; conferencia: AnyRecord | null; lancador: AnyRecord | null };

/** O boleto pode virar título avulso agora: sem título, sem nota e com cadastro. Vale no pedido e, de novo, na aprovação: a nota pode ter chegado depois da simulação. */
export function boletoParaAvulso(id: unknown, fontes: Fontes) {
  const { empresa, boleto } = boletoSemTitulo(id, fontes.retrato, fontes.conferencia);
  const sugestao = fontes.lancador?.boletos?.find((b: AnyRecord) => b.id === id) as AnyRecord | undefined;
  if (!fontes.lancador || !sugestao) return recusa('O robô ainda não preparou este boleto para lançar. Tente depois da próxima rodada.');
  if (sugestao.caminho === 'nota_existe') return recusa(`Existe a nota ${sugestao.nota?.numero ?? ''} deste fornecedor: o certo é dar entrada na nota. Um título avulso duplicaria a conta.`);
  if (sugestao.caminho === 'sem_cadastro' || !sugestao.fornecedor) return recusa('O fornecedor não tem cadastro no ERP. Cadastre lá antes de lançar.');
  return { empresa, boleto, sugestao, lancador: fontes.lancador };
}

const dataBr = (d: unknown) => String(d).split('-').reverse().join('/');
const ehParcela = (parcelas: AnyRecord[], x: AnyRecord) => parcelas.some((p) => p.vencimento === x.vencimento && centavos(p.valor) === centavos(x.valor));
const parcelaJaLancada = (x: AnyRecord) => recusa(`A parcela que vence em ${dataBr(x.vencimento)} já entrou como título avulso, ou está na fila para entrar: a nota criaria outro título dela. Acerte no ERP antes.`);

/** O boleto pode virar entrada de nota agora: sem título, com a NF-e no fiscal, fora do ERP e sem nada impedindo. */
export function boletoParaNota(id: unknown, fontes: Fontes) {
  const { empresa, boleto } = boletoSemTitulo(id, fontes.retrato, fontes.conferencia);
  const sugestao = fontes.lancador?.boletos?.find((b: AnyRecord) => b.id === id) as AnyRecord | undefined;
  if (!fontes.lancador || !sugestao) return recusa('O robô ainda não preparou este boleto para lançar. Tente depois da próxima rodada.');
  const nota = sugestao.entrada as AnyRecord | null | undefined;
  if (!nota || !sugestao.fornecedor) return recusa('O robô não tem a nota deste boleto pronta para dar entrada.');
  if (nota.impedimento) return recusa(`Ainda não dá para dar entrada na nota ${nota.numero}: ${nota.impedimento}.`);
  // A nota cria os títulos de todas as parcelas: outro boleto dela que já tem título no ERP entrou como avulso, antes de a nota chegar.
  const situacoes = new Map((fontes.conferencia?.empresas ?? []).flatMap((e: AnyRecord) => e.boletos.map((b: AnyRecord) => [b.id, b.situacao] as const)));
  const lancada = (fontes.retrato?.empresas ?? []).flatMap((e: AnyRecord) => e.boletos).find((b: AnyRecord) => b.id !== id && b.fornecedor.documento === boleto.fornecedor.documento
    && ehParcela(nota.parcelas, b) && (situacoes.get(b.id) ?? 'sem_titulo') !== 'sem_titulo') as AnyRecord | undefined;
  if (lancada) return parcelaJaLancada(lancada);
  return { empresa, boleto, sugestao, nota, lancador: fontes.lancador };
}

const centroDe = (lancador: AnyRecord, entrada: AnyRecord) => {
  const centro = lancador.centros.find((c: AnyRecord) => c.codigo === entrada.centro) as AnyRecord | undefined;
  if (!centro) return recusa('Escolha o centro de custo.');
  const subcentro = centro.subcentros.find((s: AnyRecord) => s.codigo === entrada.subcentro) as AnyRecord | undefined;
  if (centro.subcentros.length && !subcentro) return recusa(`O centro ${centro.nome} pede a obra, a placa ou a máquina.`);
  return { centro: { codigo: centro.codigo as string, nome: centro.nome as string }, subcentro: subcentro ? { codigo: subcentro.codigo as string, nome: subcentro.nome as string } : null };
};

export type DadosNota = {
  nota: { id: string; numero: string; emissao: string; valor: number }; parcelas: { vencimento: string; valor: number }[]; natureza: { codigo: string; nome: string };
  centro: { codigo: string; nome: string }; subcentro: { codigo: string; nome: string } | null; dataEntrada: string;
};

/** O pedido de entrada da nota. A pessoa só escolhe natureza, centro e o dia em que a mercadoria chegou; a nota e as parcelas saem do XML e do DDA. `hoje` em Brasília. */
export function montarNota(id: unknown, entrada: unknown, fontes: Fontes, hoje: string) {
  const { empresa, boleto, sugestao, nota, lancador } = boletoParaNota(id, fontes);
  if (!ehObjeto(entrada)) return recusa('Faltam os dados do lançamento.');
  if (entrada.nota !== nota.id) recusa('A nota deste boleto mudou. Atualize a tela e confira de novo.');
  if (entrada.cargaChegou !== true) recusa('Confirme que a mercadoria chegou e foi conferida.');
  if (!data(entrada.dataEntrada) || entrada.dataEntrada > hoje || entrada.dataEntrada < nota.emissao) recusa('A data de entrada vai da emissão da nota até hoje.');
  const natureza = lancador.naturezas?.find((n: AnyRecord) => n.codigo === entrada.natureza) as AnyRecord | undefined;
  if (!natureza) return recusa('Escolha a natureza da operação.');
  const dados: DadosNota = {
    nota: { id: nota.id, numero: nota.numero, emissao: nota.emissao, valor: nota.valor }, parcelas: nota.parcelas.map((p: AnyRecord) => ({ vencimento: p.vencimento, valor: p.valor })),
    natureza: { codigo: natureza.codigo, nome: natureza.nome }, ...centroDe(lancador, entrada), dataEntrada: entrada.dataEntrada,
  };
  return {
    schemaVersion: 1, tipo: 'nota' as const, boleto: boleto.id as string, empresa, fornecedor: { codigo: sugestao.fornecedor.codigo as string, nome: sugestao.fornecedor.nome as string },
    documento: boleto.fornecedor.documento as string, valor: boleto.valor as number, vencimento: boleto.vencimento as string, dados,
  };
}

/** Na aprovação: o boleto ainda pode ser lançado do jeito que foi simulado? A nota e as parcelas têm de ser as mesmas. */
export function conferirAntesDeAprovar(atual: AnyRecord | undefined, id: string, fontes: Fontes) {
  if (atual?.tipo !== 'nota') { boletoParaAvulso(id, fontes); return; }
  const { nota } = boletoParaNota(id, fontes);
  const parcelas = (l: AnyRecord[]) => JSON.stringify(l.map((p) => [p.vencimento, centavos(p.valor)]));
  if (nota.id !== atual.dados.nota.id || parcelas(nota.parcelas) !== parcelas(atual.dados.parcelas)) recusa('A nota ou as parcelas mudaram depois da simulação. Peça de novo.');
}

/** Uma nota tem vários boletos, mas entra uma vez só: `outros` são os lançamentos dos outros boletos com a mesma nota. */
export function notaLivre(outros: readonly AnyRecord[]) {
  const preso = outros.find((o) => o.status !== 'cancelado' && o.status !== 'erro');
  if (preso) recusa(`A entrada desta nota já foi pedida por outro boleto dela, o que vence em ${dataBr(preso.vencimento)}.`);
}

/** `outros` são os lançamentos dos outros boletos do fornecedor: a parcela que entrou, ou vai entrar, como avulso não pode vir de novo pela nota. */
export function parcelasLivres(parcelas: DadosNota['parcelas'], outros: readonly AnyRecord[]) {
  const lancada = outros.find((o) => o.tipo === 'titulo' && o.status !== 'cancelado' && o.status !== 'erro' && ehParcela(parcelas, o));
  if (lancada) parcelaJaLancada(lancada);
}

/** O documento do lançamento, sem quem e quando. O cliente só escolhe os `dados`; o resto sai do DDA, da conferência e do ERP. */
export function montarLancamento(id: unknown, entrada: unknown, fontes: Fontes) {
  const { empresa, boleto, sugestao, lancador } = boletoParaAvulso(id, fontes);
  if (!(boleto.valor > 0)) return recusa('Este boleto não traz o valor no DDA: lance pelo ERP.');
  if (!ehObjeto(entrada)) return recusa('Faltam os dados do lançamento.');
  if (entrada.semNota !== true) return recusa('Confirme que não há nota fiscal de mercadoria (NF-e) para este boleto.');
  const numero = typeof entrada.numero === 'string' ? entrada.numero.trim() : '';
  if (!/^[0-9A-Za-z][0-9A-Za-z./-]{0,19}$/.test(numero)) recusa('O número do documento tem de 1 a 20 letras, números, ponto, barra ou traço.');
  if (!Number.isInteger(entrada.sequencia) || entrada.sequencia < 1 || entrada.sequencia > 999) recusa('A parcela é um número de 1 a 999.');
  if (!TIPOS_DOCUMENTO.includes(entrada.tipoDocumento)) recusa('Escolha o tipo de documento.');
  if (!data(entrada.emissao) || entrada.emissao > boleto.vencimento) recusa('A emissão precisa ser uma data até o vencimento.');
  const plano = lancador.planos.find((p: AnyRecord) => p.conta === entrada.plano) as AnyRecord | undefined;
  if (!plano) return recusa('Escolha o plano de contas.');
  const centro = centroDe(lancador, entrada);
  const historico = typeof entrada.historico === 'string' ? limpo(entrada.historico) : '';
  if (historico.length < 3 || historico.length > 200) recusa('Escreva o histórico (de 3 a 200 caracteres).');
  const dados: DadosLancamento = {
    numero, sequencia: entrada.sequencia, tipoDocumento: entrada.tipoDocumento, emissao: entrada.emissao, historico,
    plano: { conta: plano.conta, nome: plano.nome }, ...centro,
  };
  return {
    schemaVersion: 1, tipo: 'titulo' as const, boleto: boleto.id as string, empresa, fornecedor: { codigo: sugestao.fornecedor.codigo as string, nome: sugestao.fornecedor.nome as string },
    documento: boleto.fornecedor.documento as string, valor: boleto.valor as number, vencimento: boleto.vencimento as string, dados,
  };
}

// ---------------------------------------------------------------- os passos

/** O pedido novo troca o de antes só quando o robô não está com ele e o ERP não pode ter recebido nada. */
export function podePedir(status: StatusLancamento | undefined) {
  if (status === undefined || status === 'simulado' || status === 'erro' || status === 'cancelado' || status === 'pedido') return;
  if (status === 'gravado') recusa('Este boleto já foi lançado no ERP.');
  if (status === 'incerto') recusa('O último lançamento ficou incerto: confira no ERP e diga o que houve antes de pedir de novo.');
  recusa('O robô está com este lançamento agora. Espere terminar.');
}

export function podeAprovar(atual: AnyRecord | undefined, versao: unknown, simuladoEmMs: number | null, agoraMs: number, robo: AnyRecord | undefined) {
  if (atual?.status !== 'simulado') recusa('Só dá para aprovar um lançamento simulado.');
  if (atual!.versao !== versao) recusa('O lançamento mudou depois que você abriu. Confira de novo antes de aprovar.');
  if (simuladoEmMs === null || agoraMs - simuladoEmMs > VALIDADE_MS) recusa('A simulação tem mais de um dia. Peça de novo.');
  if (robo?.grava !== true) recusa('O robô ainda está só simulando: a gravação no ERP não foi liberada.');
  // Sem `tipos` (o robô ainda não passou depois de eles existirem), vale só o título, o único que já foi liberado.
  const tipos = Array.isArray(robo!.tipos) ? robo!.tipos : ['titulo'];
  if (!tipos.includes(atual!.tipo ?? 'titulo')) recusa(atual!.tipo === 'nota' ? 'O robô ainda só simula a entrada de nota: a gravação dela no ERP não foi liberada.' : 'O robô ainda só simula o título avulso: a gravação dele no ERP não foi liberada.');
}

export function podeCancelar(status: StatusLancamento | undefined) {
  if (status === 'pedido' || status === 'simulado' || status === 'erro' || status === 'aprovado') return;
  recusa(status === 'gravado' ? 'Já foi lançado no ERP: para desfazer, exclua lá.' : status === 'incerto' ? 'Confira no ERP e diga o que houve.' : 'Não há o que cancelar agora.');
}

/** Depois de um "incerto", a pessoa olhou no ERP: o código do título (ou da nota) que existe, ou null se não foi gravado. */
export function resolverIncerto(status: StatusLancamento | undefined, titulo: unknown): { status: 'gravado'; titulo: string } | { status: 'cancelado'; titulo: null } {
  if (status !== 'incerto') recusa('Só um lançamento incerto precisa ser resolvido.');
  if (titulo === null) return { status: 'cancelado', titulo: null };
  if (!codigo(titulo)) return recusa('Informe o código que está no ERP.');
  return { status: 'gravado', titulo };
}

const PASSOS: Partial<Record<StatusLancamento, readonly StatusLancamento[]>> = {
  pedido: ['simulando'], simulando: ['simulado', 'erro', 'pedido'], aprovado: ['gravando'], gravando: ['gravado', 'erro', 'incerto'],
};

/** O passo do robô (POST /lancamentos/{id}). `versao` precisa ser a que ele leu. */
export function passoDoRobo(atual: AnyRecord, corpo: unknown, aprovadoEmMs: number | null, agoraMs: number) {
  if (!ehObjeto(corpo)) return falha('O corpo precisa ser um objeto JSON.');
  const extra = Object.keys(corpo).find((k) => !['status', 'versao', 'simulacao', 'titulo', 'mensagem'].includes(k));
  if (extra) falha(`Campo desconhecido: "${extra}".`);
  if (!STATUS.includes(corpo.status)) falha('"status" inválido.');
  const status = corpo.status as StatusLancamento;
  if (corpo.versao !== atual.versao) recusa('A versão do lançamento mudou.');
  if (!PASSOS[atual.status as StatusLancamento]?.includes(status)) recusa(`O lançamento está em "${atual.status}": não passa para "${status}".`);
  if (status === 'gravando' && (aprovadoEmMs === null || agoraMs - aprovadoEmMs > VALIDADE_MS)) recusa('A aprovação tem mais de um dia.');
  if (status === 'simulado') {
    const s = corpo.simulacao;
    if (!ehObjeto(s) || !ehObjeto(s.lido) || Object.keys(s.lido).length > 30 || !Object.entries(s.lido).every(([k, v]) => k.length <= 40 && typeof v === 'string' && v.length <= 300)
      || !Array.isArray(s.avisos) || s.avisos.length > 10 || !s.avisos.every((a: unknown) => texto(a, 300))) falha('"simulacao" precisa de "lido" (textos) e "avisos" (lista de textos).');
    return { status, simulacao: { lido: s.lido as Record<string, string>, avisos: s.avisos as string[] } };
  }
  if (status === 'gravado') {
    if (!codigo(corpo.titulo)) falha('"titulo" precisa ser o código do título ou da nota no ERP.');
    if (corpo.mensagem !== undefined && !texto(corpo.mensagem, 1000)) falha('"mensagem" tem até 1.000 caracteres.');
    return { status, titulo: corpo.titulo as string, ...(corpo.mensagem ? { mensagem: limpo(corpo.mensagem) } : {}) };
  }
  if (status === 'erro' || status === 'incerto') {
    if (!texto(corpo.mensagem, 1000)) falha('"mensagem" é obrigatória (até 1.000 caracteres).');
    return { status, mensagem: limpo(corpo.mensagem) };
  }
  return { status };
}
