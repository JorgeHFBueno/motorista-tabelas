/* Limpeza do Financeiro (2026-12-14; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Importação do Financeiro"): as 360-* do
 * módulo financeiro → erp-titulos, erp-recibos, erp-movimentos, erp-saldos, erp-extratos, erp-conciliacoes, erp-cheques e a lista dos
 * abertos (erp-indices/titulos-abertos-P e -R). Função pura: o limpar.ts lê, chama e grava; conferirFinanceiro confronta o resultado
 * com a soma direta do Elevor. Os formatos são os das Functions do Financeiro (01_FIRESTORE/COLECOES/erp-financeiro.md).
 *
 * O que muda do Elevor:
 * - um movimento por recibo (escolha B): os movimentos das baixas do recibo viram um, com o menor código, e guardam os originais em
 *   `elevor`; os juros e os descontos entram no rateio com o plano de contas deles (o desconto com valor negativo);
 * - a baixa sem recibo (liquidação de boleto e acertos antigos) ganha um recibo próprio, 600000 + o código da baixa; o recibo de acerto
 *   (títulos a pagar e a receber juntos) ou com mais de uma empresa vira um recibo por tipo e empresa, 500000 + 20000·k + o código. Os
 *   códigos do Elevor não passam de 30 mil e os do ERP começam em 1.000.000, então não cruzam;
 * - a data digitada com o ano errado (mais de 180 dias depois da criação do registro) volta para o ano certo;
 * - os pares da conciliação viram grupos (N para N). Par entre contas diferentes sai, e grupo com somas diferentes fica sem conciliar.
 * Ficam fora: o QR Code do PIX dos boletos já pagos, os dados da API do banco e as colunas sem tela (cartão/TEF, LCDPR, Comex, grãos). */
import type { Linha } from './bruto360';

type Doc = Record<string, unknown>;
export type RateioFin = { plano: string; centro: string; subcentro: string; valor: number };
type BaixaTitulo = { recibo: string; data: string; conta: string; valor: number; juros: number; multa: number; desconto: number };
export type TituloFin = Doc & {
  codigo: string; tipo: 'P' | 'R'; empresa: string; pessoa: string; nomePessoa: string; numero: string; sequencia: number; parcelas: number; grupo: string;
  tipoDocumento: string; situacao: string; emissao: string; vencimento: string; programacao: string; valor: number; historico: string; banco: string;
  rateio: RateioFin[]; baixas: BaixaTitulo[]; saldo: number; situacaoFinanceira: 'aberto' | 'parcial' | 'baixado';
};
type ItemRecibo = {
  titulo: string; numero: string; sequencia: number; parcelas: number; pessoa: string; nomePessoa: string; vencimento: string;
  valor: number; juros: number; multa: number; desconto: number; liquido: number;
};
export type MovimentoFin = Doc & {
  codigo: string; conta: string; empresa: string; data: string; natureza: 'E' | 'S'; valor: number; rateio: RateioFin[]; conciliacao: string | null;
  origem: { tipo: 'recibo' | 'lancamento' | 'transferencia' | 'cheque' | 'adiantamento' | 'nota'; codigo: string };
};

export const texto = (v: unknown, max = 200) => consertarTexto(String(v ?? '')).trim().replace(/\s+/g, ' ').slice(0, max);
export const codigo = (v: unknown) => (['', '0', '-1', 'null', 'undefined'].includes(String(v ?? '').trim()) ? '' : String(v).trim());
export const numero = (v: unknown) => Number(String(v ?? 0).replace(',', '.')) || 0;
export const r2 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 100) / 100;
export const dia = (v: unknown) => String(v ?? '').slice(0, 10);
export const verdade = (v: unknown) => v === true || ['1', 'true'].includes(String(v));
export const soma = <T>(l: T[], f: (x: T) => number) => r2(l.reduce((s, x) => s + f(x), 0));
export const agrupar = <T>(l: T[], f: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of l) { const k = f(x); const g = m.get(k); if (g) g.push(x); else m.set(k, [x]); }
  return m;
};

/**
 * Desfaz o UTF-8 lido duas vezes ("COMÃ©RCIO" → "COMÉRCIO"; 598 históricos do Elevor), com a letra na caixa da vizinha. Texto sem a marca
 * fica como está.
 */
export function consertarTexto(t: string): string {
  return t.replace(/(.?)([ÃÂ][\u0080-\u00BF])/g, (_, antes: string, p: string) => {
    const letra = Buffer.from(p, 'latin1').toString('utf8');
    return antes + (antes !== antes.toLowerCase() ? letra.toUpperCase() : letra);
  });
}

/**
 * A data com o ano digitado errado: mais de 180 dias depois da criação do registro. O boleto lançado antes do crédito fica como está (o
 * mais adiantado do Elevor tem 76 dias, confirmado pelo extrato); os erros começam em 265. Volta ano a ano até caber (2616-02-02, criada em 2026-02-02 → 2026-02-02; 2026-12-26, criada em 2026-03-17 → 2025-12-26).
 */
export function dataCorrigida(data: unknown, criacao: unknown): string {
  const d = dia(data), c = dia(criacao);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{4}-\d{2}-\d{2}$/.test(c)) return d;
  const limite = new Date(Date.parse(`${c}T12:00:00Z`) + 180 * 86_400_000).toISOString().slice(0, 10);
  let ano = Number(d.slice(0, 4));
  while (`${ano}${d.slice(4)}` > limite) ano -= 1;
  return `${ano}${d.slice(4)}`;
}

/** Soma as linhas do rateio por plano, centro e subcentro; as que zeram saem. */
export function somarRateio(linhas: RateioFin[]): RateioFin[] {
  const m = new Map<string, RateioFin>();
  for (const l of linhas) {
    const k = `${l.plano}|${l.centro}|${l.subcentro}`;
    const a = m.get(k) ?? { ...l, valor: 0 };
    a.valor = r2(a.valor + l.valor);
    m.set(k, a);
  }
  return [...m.values()].filter((l) => l.valor !== 0);
}

/** O nome das pessoas que não vieram para erp-pessoas (cadastros só de funcionário), tirado do histórico "10383 - NOME - DESCRIÇÃO". */
export function nomesDosHistoricos(movimentos: Linha[]): Map<string, string> {
  const nomes = new Map<string, string>();
  for (const m of movimentos) {
    const p = codigo(m.CodClientes), h = texto(m.Historico);
    if (!p || nomes.has(p)) continue;
    const r = h.match(/^(\d+) - ([^-]+?)(?: -|$)/) ?? h.match(/^\S+ (?:PGTO|REC)\. +\d+ (de|a) ([^-]+?)(?: -|$)/);
    if (r && (r[1] === p || r[1] === 'de' || r[1] === 'a')) nomes.set(p, r[2].trim());
  }
  return nomes;
}

export type FontesFinanceiro = Record<
  'titulos' | 'rateioTitulos' | 'baixas' | 'recibos' | 'movimentos' | 'rateioMovimentos' | 'extratos' | 'pares' | 'cheques' | 'movCheques' | 'adiantamentos'
  | 'formasAdiantamento' | 'ocorrencias', Linha[]>;

export function financeiroDoElevor(
  f: FontesFinanceiro, pessoas: Map<string, string>, decifrar: (v: unknown) => unknown,
): { documentos: Record<string, Doc>; avisos: string[] } {
  const documentos: Record<string, Doc> = {};
  const avisos: string[] = [];
  const doHistorico = nomesDosHistoricos(f.movimentos);
  const semCadastro = new Set<string>();
  const nome = (p: string) => {
    if (!p) return '';
    const n = pessoas.get(p);
    if (n) return consertarTexto(n);
    semCadastro.add(p);
    return doHistorico.get(p) ?? `CADASTRO ${p} DO ELEVOR`;
  };

  // ---------------- títulos, com o rateio e, depois, as baixas
  const rateios = agrupar(f.rateioTitulos, (l) => codigo(l.CodFinanceiroTitulos));
  const ocorrencias = agrupar(f.ocorrencias, (o) => codigo(o.CodFinanceiroTitulos));
  const formas = agrupar(f.formasAdiantamento, (x) => codigo(x.CodFinanceiroAdiantamentos));
  const titulos = new Map<string, TituloFin>();
  const tituloDoAdiantamento = new Map<string, string>();
  for (const t of f.titulos) {
    const cod = codigo(t.Cod), valor = r2(numero(t.Valor)), plano = codigo(t.CodPlanoContas);
    let linhas = (rateios.get(cod) ?? []).map((l) => ({ plano, centro: codigo(l.CodCentrosCusto), subcentro: codigo(l.CodSubCentrosCusto), valor: r2(numero(l.Valor)) }));
    if (soma(linhas, (l) => l.valor) !== valor) {
      // O rateio gravado em dobro no Elevor (um título): fica uma linha de cada.
      const unicas = linhas.filter((l, i) => linhas.findIndex((o) => JSON.stringify(o) === JSON.stringify(l)) === i);
      if (soma(unicas, (l) => l.valor) !== valor) throw new Error(`Título ${cod}: o rateio não soma o valor.`);
      avisos.push(`Título ${cod}: rateio em dobro no Elevor, ficou um só.`);
      linhas = unicas;
    }
    const pessoa = codigo(t.CodClientes), adiantamento = codigo(t.CodFinanceiroAdiantamentos), ehAdiantamento = verdade(t.Adiantamento);
    const boleto = codigo(t.NossoNumero);
    const titulo: TituloFin = {
      codigo: cod, tipo: t.Tipo === 'R' ? 'R' : 'P', empresa: codigo(t.CodEmpresas), pessoa, nomePessoa: nome(pessoa), numero: texto(t.Numero, 20).toUpperCase(),
      sequencia: numero(t.Sequencia) || 1, parcelas: numero(t.TotalParcelas) || 1, grupo: cod, tipoDocumento: codigo(t.CodFinanceiroTipoDocumentos),
      situacao: codigo(t.CodFinanceiroTitulosSituacao), emissao: dia(t.DataEmissao), vencimento: dia(t.DataVencimento), programacao: dia(t.DataProgramacao), valor,
      historico: texto(t.ObservacaoHistorico), linhaDigitavel: texto(t.LinhaDigitavel, 48), banco: codigo(t.CodBancos), meio: '', condicao: codigo(t.CodCondicoesPagamentos),
      descontoPontualidade: 0, multa: 0, juros: 0, competencia: '', referencia: { tipo: '', numero: '' }, rateio: somarRateio(linhas), baixas: [], saldo: valor,
      situacaoFinanceira: 'aberto', cancelamento: null,
      vendedor: codigo(t.CodVendedores), nota: codigo(t.CodNotas),
    };
    if (boleto) {
      titulo.boleto = {
        nossoNumero: boleto, codigoBarras: texto(t.CodigoBarras, 60), multa: numero(t.BoletoMulta), jurosMora: numero(t.BoletoJurosMora), geradoEm: dia(t.BoletoDataGeracao),
        ocorrencias: (ocorrencias.get(cod) ?? []).map((o) => ({ data: dia(o.Data), texto: texto(o.Ocorrencia, 120) })).sort((a, b) => a.data.localeCompare(b.data)),
      };
    }
    if (ehAdiantamento && adiantamento) {
      if (tituloDoAdiantamento.has(adiantamento)) throw new Error(`Adiantamento ${adiantamento} com mais de um título.`);
      tituloDoAdiantamento.set(adiantamento, cod);
      titulo.adiantamento = {
        codigo: adiantamento,
        formas: (formas.get(adiantamento) ?? []).map((x) => ({ tipo: String(x.Tipo ?? ''), data: dia(x.Data), valor: r2(numero(x.Valor)), conta: codigo(x.CodBancos) })),
      };
    }
    titulos.set(cod, titulo);
  }
  // As parcelas do mesmo documento: mesma pessoa, tipo, número, emissão e nota, com sequências diferentes ("SN" não é documento).
  for (const g of agrupar([...titulos.values()].filter((t) => t.numero && !/^S\/?N$/.test(t.numero)), (t) => [t.tipo, t.empresa, t.pessoa, t.numero, t.emissao, t.nota].join('|')).values()) {
    if (g.length < 2 || new Set(g.map((t) => t.sequencia)).size !== g.length) continue;
    g.sort((a, b) => a.sequencia - b.sequencia);
    const parcelas = Math.max(g.length, g[g.length - 1].sequencia, ...g.map((t) => t.parcelas));
    for (const t of g) { t.grupo = g[0].codigo; t.parcelas = parcelas; }
  }

  // ---------------- movimentos: os das baixas por recibo; os demais, um para um
  const rateiosMov = agrupar(f.rateioMovimentos, (l) => codigo(l.CodFinanceiroBancosCaixa));
  const rateioDe = (m: Linha): RateioFin[] => {
    const plano = codigo(m.CodPlanoContas), valor = r2(numero(m.Valor));
    const l = (rateiosMov.get(codigo(m.Cod)) ?? []).map((x) => ({ plano, centro: codigo(x.CodCentrosCusto), subcentro: codigo(x.CodSubCentrosCusto), valor: r2(numero(x.Valor)) }));
    return soma(l, (x) => x.valor) === valor ? l : [{ plano, centro: '', subcentro: '', valor }];
  };
  const comSinal = (m: Linha) => (String(m.Tipo) === '0' ? 1 : -1) * r2(numero(m.Valor)); // 0 = entra, 1 = sai (conferido com o extrato)
  const movimentos = new Map<string, MovimentoFin>();
  /** Código do movimento no Elevor → código no ERP. */
  const paraErp = new Map<string, string>();
  const movDaBaixa = agrupar(f.movimentos.filter((m) => codigo(m.CodFinanceiroTitulosPagamentos)), (m) => codigo(m.CodFinanceiroTitulosPagamentos));
  const datasCorrigidas: string[] = [];
  const data = (x: Linha, o: string) => {
    const d = dataCorrigida(x.Data, x.DataCriacao);
    if (d !== dia(x.Data)) datasCorrigidas.push(`${o} ${codigo(x.Cod)}: ${dia(x.Data)} → ${d}`);
    return d;
  };

  // ---------------- recibos
  const recibosElevor = new Map(f.recibos.map((r) => [codigo(r.Cod), r]));
  const baixasDoRecibo = agrupar(f.baixas, (b) => codigo(b.CodFinanceiroRecibos) || `b${codigo(b.Cod)}`);
  let divididos = 0, criados = 0;
  for (const [chave, baixas] of baixasDoRecibo) {
    const original = recibosElevor.get(chave);
    if (!original && !chave.startsWith('b')) throw new Error(`Baixa com o recibo ${chave}, que não existe.`);
    const partes = [...agrupar(baixas, (b) => { const t = titulos.get(codigo(b.CodFinanceiroTitulos)); if (!t) throw new Error(`Baixa ${codigo(b.Cod)} sem título.`); return `${t.tipo}|${t.empresa}`; })];
    // A parte do tipo e da empresa do recibo fica com o código dele; as outras ganham códigos próprios.
    if (original) partes.sort(([a], [b]) => Number(b === `${original.Tipo}|${codigo(original.CodEmpresas)}`) - Number(a === `${original.Tipo}|${codigo(original.CodEmpresas)}`) || a.localeCompare(b));
    if (partes.length > 1) divididos++;
    if (!original) criados++;
    const codigos = partes.map((_, k) => (!original ? String(600_000 + Number(chave.slice(1))) : k === 0 ? chave : String(500_000 + (k - 1) * 20_000 + Number(chave))));
    for (const [k, [grupo, bs]] of partes.entries()) {
      const [tipo, empresa] = grupo.split('|') as ['P' | 'R', string];
      const cod = codigos[k], conta = codigo(bs[0].CodBancos), quando = data(bs[0], 'Baixa');
      if (bs.some((b) => codigo(b.CodBancos) !== conta || dia(b.Data) !== dia(bs[0].Data))) throw new Error(`Recibo ${cod} com mais de uma conta ou data.`);
      const itens: ItemRecibo[] = bs.map((b) => {
        const t = titulos.get(codigo(b.CodFinanceiroTitulos))!;
        const i = { valor: r2(numero(b.Valor)), juros: r2(numero(b.Juros)), multa: r2(numero(b.Multa)), desconto: r2(numero(b.Desconto)) };
        t.baixas.push({ recibo: cod, data: quando, conta, ...i });
        return {
          titulo: t.codigo, numero: t.numero, sequencia: t.sequencia, parcelas: t.parcelas, pessoa: t.pessoa, nomePessoa: t.nomePessoa, vencimento: t.vencimento, ...i,
          liquido: r2(i.valor + i.juros + i.multa - i.desconto),
        };
      });
      const ms = bs.flatMap((b) => movDaBaixa.get(codigo(b.Cod)) ?? []);
      if (!ms.length) throw new Error(`Recibo ${cod} sem movimento.`);
      const liquido = r2(ms.reduce((s, m) => s + comSinal(m), 0)), sinal = Math.sign(liquido) || (tipo === 'R' ? 1 : -1);
      const codMov = String(Math.min(...ms.map((m) => Number(m.Cod))));
      const pessoasDoRecibo = [...new Set(itens.map((i) => i.pessoa))], uma = pessoasDoRecibo.length === 1;
      const historico = texto(original?.Historico ?? '') || texto(bs[0].Historico)
        || `${tipo === 'R' ? 'Recebimento' : 'Pagamento'} ${itens.map((i) => `${i.numero}/${i.sequencia}`).join(', ')}${uma ? ` - ${itens[0].nomePessoa}` : ''}`.slice(0, 200);
      const tot = { valor: soma(itens, (i) => i.valor), juros: soma(itens, (i) => i.juros), multa: soma(itens, (i) => i.multa), desconto: soma(itens, (i) => i.desconto) };
      documentos[`erp-recibos/${cod}`] = {
        codigo: cod, tipo, empresa, conta, data: quando, meio: '', historico, pessoas: pessoasDoRecibo, titulos: [...new Set(itens.map((i) => i.titulo))], baixas: itens, ...tot,
        total: soma(itens, (i) => i.liquido), movimento: codMov, situacao: 'N', numero: codigo(original?.Numero),
        ...(partes.length > 1 ? { partes: codigos } : {}),
      };
      movimentos.set(codMov, {
        codigo: codMov, conta, empresa, data: quando, natureza: sinal > 0 ? 'E' : 'S', valor: Math.abs(liquido), historico,
        pessoa: uma ? pessoasDoRecibo[0] : '', nomePessoa: uma ? itens[0].nomePessoa : '', documento: `Recibo ${cod}`, origem: { tipo: 'recibo', codigo: cod },
        baixas: itens.map((i) => ({ titulo: i.titulo, valor: i.liquido })),
        rateio: somarRateio(ms.flatMap((m) => rateioDe(m).map((l) => ({ ...l, valor: Math.sign(comSinal(m)) === sinal ? l.valor : -l.valor })))),
        juros: tot.juros, multa: tot.multa, desconto: tot.desconto, conciliacao: null, elevor: ms.map((m) => codigo(m.Cod)),
      });
      for (const m of ms) paraErp.set(codigo(m.Cod), codMov);
    }
  }
  // Os recibos sem baixa: o do adiantamento (o dinheiro entrou ou saiu na criação dele) e os cancelados, só para o histórico.
  const adiantamentos = new Map(f.adiantamentos.map((a) => [codigo(a.Cod), a]));
  for (const r of f.recibos) {
    const cod = codigo(r.Cod);
    if (baixasDoRecibo.has(cod)) continue;
    const adto = codigo(r.CodFinanceiroAdiantamentos), cancelado = r.Situacao === 'C';
    if (!cancelado && !adto) throw new Error(`Recibo ${cod} sem baixa, sem adiantamento e não cancelado.`);
    const pessoa = codigo(r.CodClientes) || codigo(adiantamentos.get(adto)?.CodClientes), t = tituloDoAdiantamento.get(adto);
    documentos[`erp-recibos/${cod}`] = {
      codigo: cod, tipo: r.Tipo === 'R' || adiantamentos.get(adto)?.Tipo === 'R' ? 'R' : 'P', empresa: codigo(r.CodEmpresas), conta: codigo(r.CodBancos), data: cancelado ? dia(r.Data) : data(r, 'Recibo'), meio: '',
      historico: texto(r.Historico), pessoas: pessoa ? [pessoa] : [], titulos: t ? [t] : [], baixas: [], valor: r2(numero(r.Valor)), juros: r2(numero(r.Juros)), multa: 0,
      desconto: r2(numero(r.Descontos)), total: r2(numero(r.Valor)), movimento: '', situacao: cancelado ? 'C' : 'N', numero: codigo(r.Numero),
      ...(cancelado ? { motivoCancelamento: texto(r.MotivoCancelamento) } : {}), ...(adto ? { adiantamento: adto } : {}),
    };
  }

  // ---------------- os demais movimentos
  const porCod = new Map(f.movimentos.map((m) => [codigo(m.Cod), m]));
  const par = new Map<string, string>();
  for (const m of f.movimentos) {
    const o = codigo(m.CodFinanceiroBancosCaixaOrigemTransferencia), outro = porCod.get(o);
    if (!o) continue;
    if (!outro || comSinal(outro) !== -comSinal(m)) { avisos.push(`Transferência ${o} → ${codigo(m.Cod)}: os dois lados não se anulam; ficaram como lançamentos.`); continue; }
    par.set(codigo(m.Cod), o); par.set(o, codigo(m.Cod));
  }
  // A compensação do cheque: a saída da conta CHEQUES e a entrada no banco, pela movimentação do cheque.
  const compensacoes = agrupar(f.movimentos.filter((m) => codigo(m.CodChequesMovimentacoes)), (m) => codigo(m.CodChequesMovimentacoes));
  for (const g of compensacoes.values()) if (g.length === 2 && comSinal(g[0]) === -comSinal(g[1])) { par.set(codigo(g[0].Cod), codigo(g[1].Cod)); par.set(codigo(g[1].Cod), codigo(g[0].Cod)); }
  for (const m of f.movimentos) {
    const cod = codigo(m.Cod);
    if (paraErp.has(cod)) continue;
    if (codigo(m.CodFinanceiroTitulosPagamentos)) throw new Error(`Movimento ${cod} de uma baixa que não existe.`);
    const outro = par.get(cod), cheque = codigo(m.CodCheques), adto = codigo(m.CodFinanceiroAdiantamentos), nota = codigo(m.CodNotas);
    const saldoInicial = /^saldo inicial$/i.test(texto(m.Historico)), pessoa = codigo(m.CodClientes);
    const origem: MovimentoFin['origem'] = cheque ? { tipo: 'cheque', codigo: cheque } : outro ? { tipo: 'transferencia', codigo: String(Math.min(Number(cod), Number(outro))) }
      : adto && tituloDoAdiantamento.has(adto) ? { tipo: 'adiantamento', codigo: tituloDoAdiantamento.get(adto)! } : nota ? { tipo: 'nota', codigo: nota } : { tipo: 'lancamento', codigo: cod };
    movimentos.set(cod, {
      codigo: cod, conta: codigo(m.CodBancos), empresa: codigo(m.CodEmpresas), data: data(m, 'Movimento'), natureza: comSinal(m) > 0 ? 'E' : 'S', valor: r2(numero(m.Valor)),
      historico: texto(m.Historico), pessoa, nomePessoa: nome(pessoa), documento: texto(m.Numero, 30), origem, baixas: [],
      rateio: outro || saldoInicial ? [] : somarRateio(rateioDe(m)), juros: 0, multa: 0, desconto: 0, conciliacao: null,
      ...(saldoInicial ? { saldoInicial: true } : {}), ...(outro ? { contrapartida: { conta: codigo(porCod.get(outro)!.CodBancos), movimento: outro } } : {}),
    });
    paraErp.set(cod, cod);
  }
  for (const m of movimentos.values()) {
    const o = (m.contrapartida as { movimento: string } | undefined)?.movimento;
    if (m.data < '2023-01-01') avisos.push(`Movimento ${m.codigo} de ${m.data} (${m.historico}), contrapartida ${o ?? 'nenhuma'}: ficou com a data do Elevor.`);
  }

  // ---------------- títulos: saldo, situação e a lista dos abertos
  const abertos: Record<'P' | 'R', Doc[]> = { P: [], R: [] };
  for (const t of titulos.values()) {
    t.baixas.sort((a, b) => a.data.localeCompare(b.data) || Number(a.recibo) - Number(b.recibo));
    t.saldo = r2(t.valor - soma(t.baixas, (b) => b.valor));
    if (t.saldo < 0) throw new Error(`Título ${t.codigo} com baixa maior que o valor.`);
    t.situacaoFinanceira = t.saldo <= 0.005 ? 'baixado' : t.saldo < t.valor - 0.005 ? 'parcial' : 'aberto';
    documentos[`erp-titulos/${t.codigo}`] = t;
    // A mesma entrada que a Function grava (entradaAberto, em functions/erpTitulos.ts).
    if (t.situacaoFinanceira !== 'baixado') {
      abertos[t.tipo].push({
        codigo: t.codigo, empresa: t.empresa, pessoa: t.pessoa, nomePessoa: t.nomePessoa, numero: t.numero, sequencia: t.sequencia, parcelas: t.parcelas, tipoDocumento: t.tipoDocumento,
        situacao: t.situacao, emissao: t.emissao, vencimento: t.vencimento, programacao: t.programacao, valor: t.valor, saldo: t.saldo, banco: t.banco,
        planos: [...new Set(t.rateio.map((l) => l.plano))], centros: [...new Set(t.rateio.map((l) => l.centro).filter(Boolean))], historico: t.historico.slice(0, 80),
        situacaoFinanceira: t.situacaoFinanceira,
      });
    }
  }
  for (const tipo of ['P', 'R'] as const) {
    documentos[`erp-indices/titulos-abertos-${tipo}`] = {
      itens: abertos[tipo].sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)) || Number(a.codigo) - Number(b.codigo)),
    };
  }

  // ---------------- extrato e conciliação
  const extratos = new Map<string, Doc & { codigo: string; conta: string; valor: number; conciliacao: string | null }>();
  const idsExtrato = new Set<string>();
  for (const x of f.extratos) {
    const conta = codigo(x.CodBancos), base = `${conta}_${texto(x.ID, 120).replace(/[^A-Za-z0-9._-]/g, '_')}`;
    if (!texto(x.ID)) throw new Error(`Extrato ${codigo(x.Cod)} sem ID.`);
    let id = base;
    for (let n = 2; idsExtrato.has(id); n++) id = `${base}-${n}`;
    idsExtrato.add(id);
    extratos.set(codigo(x.Cod), {
      codigo: id, conta, data: dia(x.Data), valor: r2(numero(x.Valor)), historico: texto(x.Historico).toUpperCase(), documento: texto(x.Documento, 40), fitid: texto(x.ID, 120), conciliacao: null, ignorado: false,
    });
  }
  const pai = new Map<string, string>();
  const raiz = (k: string): string => { let r = k; while (pai.get(r) !== r) r = pai.get(r)!; pai.set(k, r); return r; };
  const menorPar = new Map<string, number>();
  const automatico = new Map<string, boolean>();
  const pares: Array<{ m: string; x: string; cod: number; auto: boolean }> = [];
  for (const p of f.pares) {
    const x = codigo(p.CodFinanceiroBancosCaixaExtratos), m = paraErp.get(codigo(p.CodFinanceiroBancosCaixa));
    const ex = extratos.get(x), mov = m ? movimentos.get(m) : undefined;
    if (!ex || !mov) throw new Error(`Par ${codigo(p.Cod)} da conciliação sem um dos lados.`);
    if (ex.conta !== mov.conta) { avisos.push(`Par ${codigo(p.Cod)} da conciliação entre contas diferentes (${mov.conta} e ${ex.conta}): ficou fora.`); continue; }
    pares.push({ m: mov.codigo, x, cod: Number(p.Cod), auto: verdade(p.LancamentoAutomatico) });
    for (const k of [`m${mov.codigo}`, `x${x}`]) if (!pai.has(k)) pai.set(k, k);
    pai.set(raiz(`m${mov.codigo}`), raiz(`x${x}`));
  }
  for (const p of pares) {
    const r = raiz(`x${p.x}`);
    menorPar.set(r, Math.min(menorPar.get(r) ?? Infinity, p.cod));
    automatico.set(r, (automatico.get(r) ?? true) && p.auto);
  }
  let desfeitas = 0;
  for (const [r, itens] of agrupar([...pai.keys()], raiz)) {
    const ms = itens.filter((k) => k[0] === 'm').map((k) => movimentos.get(k.slice(1))!), xs = itens.filter((k) => k[0] === 'x').map((k) => extratos.get(k.slice(1))!);
    const banco = soma(xs, (x) => x.valor), sistema = soma(ms, (m) => (m.natureza === 'E' ? m.valor : -m.valor));
    if (Math.abs(banco - sistema) > 0.005) {
      desfeitas++;
      avisos.push(`Conciliação ${menorPar.get(r)} (conta ${xs[0].conta}, ${xs[0].data}): banco ${banco} e sistema ${sistema}; os itens ficaram sem conciliar.`);
      continue;
    }
    const cod = String(menorPar.get(r));
    documentos[`erp-conciliacoes/${cod}`] = {
      codigo: cod, conta: xs[0].conta, extratos: xs.map((x) => x.codigo), movimentos: ms.map((m) => m.codigo), valor: banco, tipo: automatico.get(r) ? 'lancamento' : 'manual', uid: 'elevor',
    };
    for (const l of [...ms, ...xs]) l.conciliacao = cod;
  }
  for (const x of extratos.values()) documentos[`erp-extratos/${x.codigo}`] = x;

  // ---------------- movimentos e saldos
  const saldos = new Map<string, Record<string, { entradas: number; saidas: number; saldo: number }>>();
  for (const m of movimentos.values()) {
    documentos[`erp-movimentos/${m.codigo}`] = m;
    const meses = saldos.get(m.conta) ?? {};
    const mes = (meses[m.data.slice(0, 7)] ??= { entradas: 0, saidas: 0, saldo: 0 });
    if (m.natureza === 'E') mes.entradas = r2(mes.entradas + m.valor); else mes.saidas = r2(mes.saidas + m.valor);
    saldos.set(m.conta, meses);
  }
  for (const [conta, meses] of saldos) {
    let saldo = 0;
    const ordem = Object.fromEntries(Object.keys(meses).sort().map((k) => { saldo = r2(saldo + meses[k].entradas - meses[k].saidas); return [k, { ...meses[k], saldo }]; }));
    documentos[`erp-saldos/${conta}`] = { conta, meses: ordem };
  }

  // ---------------- cheques (os 262 do Elevor são recebidos e compensados)
  const movCheques = agrupar(f.movCheques, (m) => codigo(m.CodCheques));
  const STATUS: Record<string, 'compensado' | 'aberto' | 'devolvido'> = { 1: 'compensado', 2: 'aberto', 3: 'devolvido' };
  for (const c of f.cheques) {
    const cod = codigo(c.cod ?? c.Cod), status = STATUS[String(c.Status)], pessoa = codigo(c.CodClientes);
    if (!status) throw new Error(`Cheque ${cod} com o status ${String(c.Status)}.`);
    const movimentacoes = (movCheques.get(cod) ?? []).sort((a, b) => Number(a.Cod) - Number(b.Cod)).map((m) => {
      const entrada = (compensacoes.get(codigo(m.Cod)) ?? []).find((x) => comSinal(x) > 0);
      return { data: dia(m.Data), status: STATUS[String(m.Status)], conta: codigo(m.CodBancos), movimento: entrada ? codigo(entrada.Cod) : '', observacao: texto(m.OBS), uid: 'elevor' };
    });
    documentos[`erp-cheques/${cod}`] = {
      codigo: cod, tipo: c.Tipo === 'E' ? 'E' : 'R', empresa: codigo(c.CodEmpresas), pessoa, nomePessoa: nome(pessoa), numero: texto(c.Numero, 30), banco: texto(c.Banco, 60), titular: texto(c.Titular, 120),
      documentoTitular: String(decifrar(c.TitularCPFCNPJ) ?? '').replace(/\D/g, ''), valor: r2(numero(c.Valor)), data: dia(c.Data), vencimento: dia(c.Vencimento), observacao: texto(c.OBS), status,
      conta: status === 'compensado' ? movimentacoes.filter((m) => m.status === 'compensado').at(-1)?.conta ?? codigo(c.CodBancosPortador) : '', liquidado: status === 'compensado',
      dataLiquidacao: status === 'compensado' ? dia(c.DataLiquidacao) : '', movimentacoes, nota: codigo(c.CodNotas), adiantamento: codigo(c.CodFinanceiroAdiantamentos),
    };
  }

  avisos.unshift(
    `Recibos: ${divididos} de acerto ou de mais de uma empresa divididos por tipo e empresa; ${criados} criados para baixas sem recibo.`,
    `Datas com o ano corrigido: ${datasCorrigidas.length}${datasCorrigidas.length ? ` (${datasCorrigidas.join('; ')})` : ''}.`,
    `Pessoas fora de erp-pessoas (só funcionário no Elevor): ${semCadastro.size} (códigos ${[...semCadastro].join(', ')}); o nome veio do histórico em ${[...semCadastro].filter((p) => doHistorico.has(p)).length}.`,
    `Conciliações com somas diferentes, deixadas sem conciliar: ${desfeitas}.`,
  );
  return { documentos, avisos };
}

/** Confronta os documentos com a soma direta do Elevor. Devolve as linhas do relatório; diferença vem marcada com "DIFERENÇA". */
export function conferirFinanceiro(f: FontesFinanceiro, documentos: Record<string, Doc>): string[] {
  const de = (c: string) => Object.entries(documentos).filter(([k]) => k.startsWith(`${c}/`)).map(([, d]) => d);
  const linha = (rotulo: string, erp: number, elevor: number) => `${Math.abs(erp - elevor) < 0.01 ? 'ok' : 'DIFERENÇA'}  ${rotulo}: ERP ${erp} | Elevor ${elevor}`;
  const ts = de('erp-titulos') as TituloFin[], ms = de('erp-movimentos') as MovimentoFin[];
  const r: string[] = [];
  for (const tipo of ['P', 'R'] as const) {
    const el = f.titulos.filter((t) => t.Tipo === tipo);
    r.push(linha(`títulos ${tipo}, quantidade`, ts.filter((t) => t.tipo === tipo).length, el.length));
    r.push(linha(`títulos ${tipo}, valor`, soma(ts.filter((t) => t.tipo === tipo), (t) => t.valor), soma(el, (t) => numero(t.Valor))));
    r.push(linha(`títulos ${tipo}, saldo em aberto`, soma(ts.filter((t) => t.tipo === tipo), (t) => t.saldo), soma(el, (t) => numero(t.Valor) - numero(t.ValorPago))));
  }
  const recibos = de('erp-recibos');
  r.push(linha('baixas, quantidade', recibos.reduce((s, x) => s + (x.baixas as unknown[]).length, 0), f.baixas.length));
  r.push(linha('baixas, líquido', soma(recibos.filter((x) => (x.baixas as unknown[]).length), (x) => Number(x.total)), soma(f.baixas, (b) => numero(b.Valor) + numero(b.Juros) + numero(b.Multa) - numero(b.Desconto))));
  const elevorPorConta = agrupar(f.movimentos, (m) => codigo(m.CodBancos));
  for (const s of de('erp-saldos').sort((a, b) => Number(a.conta) - Number(b.conta))) {
    const meses = Object.values(s.meses as Record<string, { saldo: number }>);
    r.push(linha(`saldo da conta ${s.conta}`, meses[meses.length - 1].saldo, soma(elevorPorConta.get(String(s.conta)) ?? [], (m) => (String(m.Tipo) === '0' ? 1 : -1) * numero(m.Valor))));
  }
  r.push(linha('extrato, linhas', de('erp-extratos').length, f.extratos.length));
  r.push(linha('extrato, valor', soma(de('erp-extratos'), (x) => Number(x.valor)), soma(f.extratos, (x) => numero(x.Valor))));
  const comPar = new Set(f.pares.map((p) => codigo(p.CodFinanceiroBancosCaixaExtratos)));
  r.push(`info  extrato conciliado: ERP ${de('erp-extratos').filter((x) => x.conciliacao).length} | Elevor ${comPar.size}`);
  r.push(linha('cheques, valor', soma(de('erp-cheques'), (c) => Number(c.valor)), soma(f.cheques, (c) => numero(c.Valor))));
  // Dentro do ERP: cada rateio soma o movimento e cada código é único entre os dois lados.
  const rateioErrado = ms.filter((m) => m.rateio.length && Math.abs(soma(m.rateio, (l) => l.valor) - m.valor) > 0.005);
  r.push(linha('movimentos com o rateio diferente do valor', rateioErrado.length, 0));
  const semPar = ms.filter((m) => { const o = (m.contrapartida as { movimento: string } | undefined)?.movimento; return o && !documentos[`erp-movimentos/${o}`]; });
  r.push(linha('transferências sem o outro lado', semPar.length, 0));
  const maior = Object.entries(documentos).map(([k, d]) => [k, Buffer.byteLength(JSON.stringify(d))] as const).sort((a, b) => b[1] - a[1])[0];
  r.push(`info  maior documento: ${maior?.[0]} com ${Math.round((maior?.[1] ?? 0) / 1024)} KB (o limite é 1.024 KB)`);
  return r;
}

// ---------------- regras de lançamento automático da conciliação (2026-12-14)

/** "31/12/2050" (como o Elevor guarda) → "2050-12-31"; vazio quando não vem. */
const diaBrasileiro = (v: unknown) => { const r = texto(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return r ? `${r[3]}-${r[2]}-${r[1]}` : ''; };
const valorOuVazio = (v: unknown) => (numero(v) ? String(r2(numero(v))) : '');

/**
 * 360-financeiro-bancos-caixa-extratos-config → erp-catalogos/regras-conciliacao (as 21 do Elevor, pelo código dele). Todas valem para
 * entradas e saídas, porque o Elevor não separa. A regra que repete o filtro de outra de código menor entra inativa: nunca seria usada.
 * Saem o histórico padrão, o banco de transferência e o destino (vazios ou sem uso nas 21).
 */
export function regrasConciliacaoDoElevor(linhas: Linha[]): Array<Record<string, string>> {
  const vistos = new Set<string>();
  return [...linhas].sort((a, b) => Number(a.Cod) - Number(b.Cod)).map((l) => {
    const filtro = {
      texto: texto(l.HistoricoExtrato, 80).toUpperCase(), documento: texto(l.Documento, 40).toUpperCase(), conta: codigo(l.CodBancos),
      valorDe: valorOuVazio(l.ValorInicial), valorAte: valorOuVazio(l.ValorFinal), dataDe: diaBrasileiro(l.DataInicial), dataAte: diaBrasileiro(l.DataFinal),
    };
    const cod = codigo(l.Cod), plano = codigo(l.CodPlanoContas), chave = JSON.stringify(filtro);
    if (!cod || !plano || (!filtro.texto && !filtro.documento)) throw new Error(`Regras da conciliação: ${cod || 'sem código'} sem plano ou sem texto e documento.`);
    if (codigo(l.CodBancoTransferencia)) throw new Error(`Regras da conciliação: ${cod} é de transferência, que o ERP ainda não lança por regra.`);
    const repetida = vistos.has(chave);
    vistos.add(chave);
    return { codigo: cod, ...filtro, valePara: 'A', plano, centro: codigo(l.CodCentrosCusto), historico: texto(l.Historico).toUpperCase(), ativo: repetida ? '' : '1' };
  });
}
