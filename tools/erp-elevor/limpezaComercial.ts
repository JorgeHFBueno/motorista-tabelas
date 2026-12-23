/* Limpeza do Comercial e Estoques (2026-12-17; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Projeto do banco do Comercial e
 * Estoques" e "Fichas de limpeza"): as 360-* do módulo comercial → erp-notas, erp-notas-destinadas, erp-pedidos, erp-expedicoes,
 * erp-kardex, erp-contagens, os índices dos pedidos e das expedições e os catálogos (status de pedido, inutilizadas, CT-e, MDF-e,
 * parâmetros). Funções puras: o limpar.ts lê, chama e grava.
 *
 * As colunas comuns vêm das fichas (limpezaComercialCampos.ts, gerado dos CSVs): campo ausente no documento vale vazio, zero ou falso.
 * Aqui ficam as regras próprias:
 * - nota: `tipo` é o sentido para a Ledur (E entrada, S saída): a nota de terceiro (EmissaoPropria N) é sempre entrada, e a própria segue
 *   o `Tipo` do Elevor; na entrada, `entrada` é a DataEmissao e `emissao` a DataEmissaoOriginal (a do fornecedor);
 * - frete pelos códigos da NF-e (escolha G): o Elevor grava a posição da lista (1 CIF, 2 FOB, 3 terceiros, 4 e 5 próprio, 9 sem);
 * - item do pedido: a nota e a expedição apontam pela sequência (`Item`), conferido nos dados (3.898 e 3.629 casam);
 * - Kardex (escolhas A e D): quantidade sempre positiva com o sentido em `tipo`; o acerto (A) do Elevor grava o novo saldo, e vira a
 *   diferença para o saldo de antes na ordem de lançamento (o Cod), que é a ordem em que a corrente do Elevor fecha sem quebra; o
 *   `saldoApos` é refeito na ordem da data e do Cod, a do ERP, e o saldo final de cada chave fica igual ao do Elevor;
 * - o terceiro do estoque (escolha C) é o CodClientesEstoque nos tipos 2 e 3;
 * - o XML das notas recebidas segue cifrado no documento, como veio da 360-* (abrir é por Function, só adm2). */
import type { Linha } from './bruto360';
import { CAMPOS, type TipoCampo } from './limpezaComercialCampos';
import { agrupar, codigo, dia, numero, r2, texto, verdade } from './limpezaFinanceiro';

type Doc = Record<string, unknown>;
type Avisar = (a: string) => void;
type Decifrar = (v: unknown) => unknown;

const r4 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 10000) / 10000;
const digitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');

function valorCampo(v: unknown, tipo: TipoCampo): unknown {
  if (v === null || v === undefined) return undefined;
  switch (tipo) {
    case 'codigo': return codigo(v) || undefined;
    case 'data': { const d = dia(v); return d && d > '1901' ? d : undefined; }
    case 'bool': return verdade(v) || String(v).toUpperCase() === 'S' ? true : undefined;
    case 'numero': return numero(v) || undefined;
    default: return texto(v, 5000) || undefined;
  }
}

/** Põe o valor no caminho com pontos ("transporte.placa"), criando os mapas; undefined não entra. Com `manter`, não troca o que já há. */
function por(doc: Doc, caminho: string, valor: unknown, manter = false) {
  if (valor === undefined) return;
  const partes = caminho.split('.');
  let alvo = doc;
  for (const p of partes.slice(0, -1)) alvo = (alvo[p] ??= {}) as Doc;
  const ultimo = partes[partes.length - 1];
  if (manter && alvo[ultimo] !== undefined) return;
  alvo[ultimo] = valor;
}

/** As colunas comuns da tabela (das fichas), já convertidas; o que o `doc` já traz (as regras próprias) fica. */
export function camposDe(tabela: string, linha: Linha, doc: Doc = {}): Doc {
  for (const [coluna, campo, tipo] of CAMPOS[tabela] ?? []) por(doc, campo, valorCampo(linha[coluna], tipo), true);
  return doc;
}

/** O mapa que a ficha já põe dentro de `chave` (xml.cfop, futura.quantidade), aberto: quem chama escolhe onde ele fica. */
export function semPrefixo(doc: Doc, chave: string): Doc {
  const { [chave]: dentro, ...resto } = doc;
  return { ...(dentro as Doc | undefined), ...resto };
}

/** Elevor (a posição na lista) → código da NF-e. */
const FRETE: Record<string, string> = { 1: '0', 2: '1', 3: '2', 4: '3', 5: '4', 9: '9' };
export const freteNFe = (v: unknown) => FRETE[String(v ?? '')] ?? '';

/** "dd/mm/aaaa hh:mm[:ss]" → "aaaa-mm-ddThh:mm:ss"; "dd/mm/aaaa" → "aaaa-mm-dd". */
export function dataBr(v: unknown): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v ?? '').trim());
  if (!m) return '';
  return m[4] ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6] ?? '00'}` : `${m[3]}-${m[2]}-${m[1]}`;
}

/** O sentido da nota para a Ledur: a de terceiro é entrada; a própria segue o Tipo do Elevor (verdadeiro = saída). */
export const sentidoNota = (l: Linha): 'E' | 'S' => (String(l.EmissaoPropria).toUpperCase() !== 'S' ? 'E' : verdade(l.Tipo) ? 'S' : 'E');

const chave44 = (v: unknown) => { const d = digitos(v); return d.length === 44 ? d : ''; };
const porCod = (linhas: Linha[], coluna: string) => agrupar(linhas.filter((l) => codigo(l[coluna])), (l) => codigo(l[coluna]));

export type FontesNotas = Record<
  'notas' | 'itens' | 'impostosEntrada' | 'formas' | 'centros' | 'referenciadas' | 'cartas' | 'arquivos' | 'futura' | 'futuraMov' |
  'destinadas' | 'manifestacoes' | 'inutilizadas' | 'ctes' | 'ctesNfes' | 'ctesDestinados' | 'ctesComponentes' | 'mdfes' | 'mdfeCarregamentos' |
  'mdfeDescarregamentos' | 'mdfeDocumentos' | 'mdfePercurso' | 'mdfeSeguro' | 'mdfeVeiculos' | 'mdfeCondutores' | 'kardex', Linha[]>;

/** Notas, notas recebidas e os catálogos de inutilizadas, CT-e e MDF-e. Decifra os CPF/CNPJ da nota e do condutor do MDF-e. */
export function notasDoElevor(f: FontesNotas, decifrar: Decifrar, avisar: Avisar): Record<string, Doc> {
  const docs: Record<string, Doc> = {};
  const itensPorNota = porCod(f.itens, 'CodNotas');
  const impostoPorItem = new Map(f.impostosEntrada.map((l) => [codigo(l.CodNotasItens), l]));
  const formasPorNota = porCod(f.formas, 'CodNotas');
  const centrosPorNota = porCod(f.centros, 'CodNotas');
  const refPorNota = porCod(f.referenciadas, 'CodNotas');
  const cartasPorNota = porCod(f.cartas, 'CodNotas');
  const arquivosPorNota = porCod(f.arquivos, 'CodNotas');
  const futuraPorItem = porCod(f.futura, 'CodNotasItens');
  const movPorFutura = porCod(f.futuraMov, 'CodProdutosVendaCompraFutura');
  // O tipo de estoque e o terceiro de cada item vêm do Kardex da nota, por produto. Com mais de um (a venda que sai do Próprio e entra
  // no Retirado do cliente), o item guarda a lista em `estoques`.
  const estoquePorNotaProduto = new Map<string, Set<string>>();
  for (const k of f.kardex) {
    if (!codigo(k.CodNotas)) continue;
    const tipo = String(k.TipoEstoque ?? 1);
    const terceiro = ['2', '3'].includes(tipo) ? codigo(k.CodClientesEstoque) : '';
    const chave = `${codigo(k.CodNotas)}|${codigo(k.CodProdutos)}`;
    (estoquePorNotaProduto.get(chave) ?? estoquePorNotaProduto.set(chave, new Set()).get(chave)!).add(`${tipo}|${terceiro}`);
  }
  let ambiguos = 0;
  let semChave = 0;
  for (const l of f.notas) {
    const cod = codigo(l.Cod);
    const tipo = sentidoNota(l);
    const nota = camposDe('TAB_Notas', l, { codigo: cod, numero: String(l.NumeroNota ?? ''), tipo, emissaoPropria: String(l.EmissaoPropria).toUpperCase() === 'S' });
    const original = dia(l.DataEmissaoOriginal);
    if (tipo === 'E' && original) { nota.entrada = dia(l.DataEmissao); nota.emissao = original; } else nota.emissao = dia(l.DataEmissao);
    por(nota, 'saida', valorCampo(l.DataSaida, 'data'));
    nota.situacao = String(l.Denegada ?? '').toUpperCase() === 'S' ? 'denegada' : String(l.Situacao).toUpperCase() === 'C' ? 'cancelada' : 'normal';
    por(nota, 'cancelamento.quando', valorCampo(l.DataCancelamento, 'data'));
    por(nota, 'transporte.modalidade', freteNFe(l.TipoFrete) || undefined);
    por(nota, 'transporte.documento', digitos(decifrar(l.CNPJCPFTransportador)) || undefined);
    por(nota, 'transporte.volumes.quantidade', numero(l.QuantidadeVolumes) || undefined);
    por(nota, 'documento', digitos(decifrar(l.CNPJCPFCliente)) || undefined);
    const chave = chave44(l.NFeID);
    if (chave) nota.chave = chave; else if (String(l.Modelo) === '55') semChave += 1;
    por(nota, 'autorizadaEm', dataBr(l.NFeDataRecebimento) || undefined);
    if (verdade(l.Entregue)) por(nota, 'entrega.entregue', true);
    por(nota, 'entrega.em', dataBr(l.DataHoraEntrega) || undefined);
    const itens = (itensPorNota.get(cod) ?? []).sort((a, b) => numero(a.ItemSequencia) - numero(b.ItemSequencia)).map((i) => {
      const item = camposDe('TAB_NotasItens', i);
      por(item, 'aliquotaIcms', numero(i.PercentualAliquotaICM) || undefined);
      if (verdade(i.Servico)) item.servico = true;
      por(item, 'origem.item', codigo(i.CodNotasItensOrigem) || undefined);
      const est = estoquePorNotaProduto.get(`${cod}|${codigo(i.CodProdutos)}`);
      if (est?.size === 1) {
        const [tipoEstoque, terceiro] = [...est][0].split('|');
        item.tipoEstoque = tipoEstoque;
        if (terceiro) item.terceiro = terceiro;
      } else if (est && est.size > 1) {
        item.estoques = [...est].map((x) => { const [tipoEstoque, terceiro] = x.split('|'); return terceiro ? { tipoEstoque, terceiro } : { tipoEstoque }; });
        ambiguos += 1;
      }
      const imposto = impostoPorItem.get(codigo(i.Cod));
      if (imposto) {
        item.xml = semPrefixo(camposDe('TAB_NotasItensImpostosEntrada', imposto), 'xml');
        por(item.xml as Doc, 'fator', numero(imposto.FatorConversao) || undefined);
      }
      const futuras = futuraPorItem.get(codigo(i.Cod)) ?? [];
      if (futuras.length) {
        item.futura = futuras.map((v) => semPrefixo(camposDe('TAB_ProdutosVendaCompraFutura', v, {
          tipo: String(v.Tipo ?? ''), situacao: String(v.Situacao ?? ''),
          movimentos: (movPorFutura.get(codigo(v.Cod)) ?? []).map((m) => camposDe('TAB_ProdutosVendaCompraFuturaMovimentacao', m, {
            nota: codigo(m.CodNotas), item: codigo(m.CodNotasItens), data: dia(m.DataEmissao), tipo: String(m.Tipo ?? ''),
            quantidade: numero(m.Quantidade), situacao: String(m.Situacao ?? ''),
          })),
        }), 'futura'));
      }
      return item;
    });
    nota.itens = itens;
    const pedidos = [...new Set(itens.map((i) => (i.pedido as Doc | undefined)?.codigo as string | undefined).filter(Boolean))];
    if (pedidos.length) nota.pedidos = pedidos;
    nota.formasPagamento = (formasPorNota.get(cod) ?? []).map((p) => camposDe('TAB_NotasFormasPagamento', p, {
      forma: String(p.Tipo ?? ''), ...(dia(p.Data) ? { vencimento: dia(p.Data) } : {}),
    }));
    nota.rateio = (centrosPorNota.get(cod) ?? []).map((c) => ({ centro: codigo(c.CodCentrosCusto), subcentro: codigo(c.CodSubCentrosCusto), valor: r2(numero(c.Valor)) }));
    const refs = (refPorNota.get(cod) ?? []).map((r) => ({ nota: codigo(r.CodNotaOrigem), chave: chave44(r.NFeID) }));
    if (refs.length) nota.referenciadas = refs;
    const cartas = (cartasPorNota.get(cod) ?? []).map((c) => ({
      texto: texto(c.TextoCorrecao, 1000), chave: chave44(c.NFeID), registradaEm: dataBr(c.NFeDataRegistroEvento) || String(c.NFeDataRegistroEvento ?? ''),
      protocolo: String(c.NFeProtocolo ?? ''), sequencia: numero(c.NFeSeguencia),
    }));
    if (cartas.length) nota.cartasCorrecao = cartas;
    const arquivos = (arquivosPorNota.get(cod) ?? []).map((a) => ({ data: dia(a.Data), descricao: texto(a.Descricao), nome: texto(a.Arquivo, 300) }));
    if (arquivos.length) nota.arquivos = arquivos;
    docs[`erp-notas/${cod}`] = nota;
  }
  if (ambiguos) avisar(`${ambiguos} item(ns) de nota com o produto em mais de um tipo de estoque no Kardex: a lista ficou em estoques.`);
  const notasCod = new Set(f.notas.map((n) => codigo(n.Cod)));
  const orfaos = f.itens.filter((i) => !notasCod.has(codigo(i.CodNotas))).length;
  if (orfaos) avisar(`${orfaos} item(ns) sem nota no Elevor (CodNotas vazio): ficaram fora.`);
  if (semChave) avisar(`${semChave} NF-e (modelo 55) sem a chave de 44 dígitos.`);

  // Notas recebidas (destinadas), pela chave; as manifestações dentro. O XML segue cifrado como veio.
  const manifPorChave = agrupar(f.manifestacoes, (m) => chave44(m.NFeID));
  let destSemChave = 0;
  for (const d of f.destinadas) {
    const chave = chave44(d.NFeID);
    if (!chave) { destSemChave += 1; continue; }
    const doc = camposDe('TAB_NotasDestinadas', d, { codigo: codigo(d.Cod), chave, numero: String(d.Numero ?? ''), emissao: dia(d.DataEmissao), situacao: String(d.Situacao ?? '') });
    if (typeof d.XMLNFe === 'string' && d.XMLNFe) doc.xmlCifrado = d.XMLNFe;
    const manif = (manifPorChave.get(chave) ?? []).map((m) => ({ tipo: String(m.TipoManifestacao ?? ''), data: dia(m.Data), motivo: texto(m.Motivo) }));
    if (manif.length) doc.manifestacoes = manif;
    docs[`erp-notas-destinadas/${chave}`] = doc;
  }
  const chavesDest = new Set(f.destinadas.map((d) => chave44(d.NFeID)));
  const manifSemNota = f.manifestacoes.filter((m) => !chavesDest.has(chave44(m.NFeID))).length;
  if (destSemChave) avisar(`${destSemChave} nota(s) recebida(s) sem chave: ficaram fora.`);
  if (manifSemNota) avisar(`${manifSemNota} manifestação(ões) sem a nota recebida: ficaram fora.`);

  docs['erp-catalogos/notas-inutilizadas'] = {
    itens: f.inutilizadas.map((i) => camposDe('TAB_NotasInutilizadas', i, { numero: String(i.NumeroNota ?? ''), recebidaEm: dataBr(i.NFeDataRecebimento) })),
  };
  const nfesPorCte = porCod(f.ctesNfes, 'CodConhecimentosTransporte');
  const compPorCte = porCod(f.ctesComponentes, 'CodConhecimentosTransporte');
  docs['erp-catalogos/ctes'] = {
    emitidos: f.ctes.map((c) => camposDe('TAB_ConhecimentosTransporte', c, {
      codigo: codigo(c.Cod), numero: String(c.NumeroCTe ?? ''), emissao: dia(c.DataEmissao), emissaoPropria: String(c.EmissaoPropria).toUpperCase() === 'S',
      situacao: String(c.Situacao ?? ''), tipo: String(c.Tipo ?? ''), aliquotaIcms: numero(c.AliquotaICMS), chave: chave44(c.CTeID),
      autorizadoEm: dataBr(c.CTeDataRecebimento), denegado: String(c.Denegado ?? '').toUpperCase() === 'S',
      nfes: (nfesPorCte.get(codigo(c.Cod)) ?? []).map((n) => chave44(n.NFeID)),
      componentes: (compPorCte.get(codigo(c.Cod)) ?? []).map((x) => ({ descricao: texto(x.Descricao), valor: numero(x.Valor) })),
    })),
    destinados: f.ctesDestinados.map((c) => camposDe('TAB_ConhecimentosTransporteDestinados', c, {
      codigo: codigo(c.Cod), numero: String(c.Numero ?? ''), emissao: dia(c.DataEmissao), situacao: String(c.Situacao ?? ''), lancado: verdade(c.CTeLancado),
    })),
  };
  const filhos = (linhas: Linha[]) => porCod(linhas, 'CodMDFe');
  const [carreg, descarreg, documentos, percurso, seguro, veiculos] =
    [f.mdfeCarregamentos, f.mdfeDescarregamentos, f.mdfeDocumentos, f.mdfePercurso, f.mdfeSeguro, f.mdfeVeiculos].map(filhos);
  const condutoresPorVeiculo = porCod(f.mdfeCondutores, 'CodMDFeVeiculos');
  docs['erp-catalogos/mdfes'] = {
    itens: f.mdfes.map((m) => {
      const c = codigo(m.Cod);
      return camposDe('TAB_MDFe', m, {
        codigo: c, numero: String(m.Numero ?? ''), emissao: dia(m.DataEmissao), chave: chave44(m.MDFeID), autorizadoEm: dataBr(m.MDFeDataRecebimento),
        viagem: { data: dia(m.DataViagem) }, encerradoEm: dataBr(m.MDFeDataEncerramento) || dia(m.MDFeDataEncerramento), situacao: String(m.Situacao ?? ''),
        carregamentos: (carreg.get(c) ?? []).map((x) => codigo(x.CodCidades)),
        descarregamentos: (descarreg.get(c) ?? []).map((x) => codigo(x.CodCidades)),
        documentos: (documentos.get(c) ?? []).map((x) => ({ tipo: String(x.Tipo ?? ''), chave: chave44(x.ChaveAcesso), pesoBruto: numero(x.PesoBruto), valor: numero(x.Valor) })),
        percurso: (percurso.get(c) ?? []).map((x) => String(x.UF ?? '')),
        seguro: (seguro.get(c) ?? []).map((x) => semPrefixo(camposDe('TAB_MDFeSeguroCarga', x), 'seguro')),
        veiculos: (veiculos.get(c) ?? []).map((v) => ({
          tipo: String(v.Tipo ?? ''), placa: texto(v.Placa), tara: numero(v.Tara), rodado: String(v.TipoRodado ?? ''), carroceria: String(v.TipoCarroceria ?? ''),
          uf: texto(v.UFLicenciamento), capacidade: numero(v.Capacidade), renavam: texto(v.Renavam),
          condutores: (condutoresPorVeiculo.get(codigo(v.Cod)) ?? []).map((x) => ({ nome: texto(x.Nome), cpf: digitos(decifrar(x.CPF)) })),
        })),
      });
    }),
  };
  return docs;
}

export type FontesPedidos = Record<
  'pedidos' | 'itens' | 'fases' | 'componentes' | 'formas' | 'interacoes' | 'arquivos' | 'status' | 'expedicoes' | 'expItens' | 'notas' | 'notasItens', Linha[]>;

/** Pedidos, expedições, os índices dos dois e o catálogo de status. Decifra só o CPF do motorista da expedição. */
export function pedidosDoElevor(f: FontesPedidos, nomes: Map<string, string>, decifrar: Decifrar, avisar: Avisar): Record<string, Doc> {
  const docs: Record<string, Doc> = {};
  const itensPorPedido = porCod(f.itens, 'CodPedidos');
  const fasesPorItem = porCod(f.fases, 'CodPedidosItens');
  const compPorItem = porCod(f.componentes, 'CodPedidosItens');
  const formasPorPedido = porCod(f.formas, 'CodPedidos');
  const interPorPedido = porCod(f.interacoes, 'CodPedidos');
  const arqPorPedido = porCod(f.arquivos, 'CodPedidos');
  // Faturado por item: as notas não canceladas que apontam para o pedido e a sequência do item.
  const canceladas = new Set(f.notas.filter((n) => String(n.Situacao).toUpperCase() === 'C').map((n) => codigo(n.Cod)));
  const faturado = new Map<string, number>();
  for (const i of f.notasItens) {
    if (!codigo(i.CodPedidos) || canceladas.has(codigo(i.CodNotas))) continue;
    const k = `${codigo(i.CodPedidos)}|${numero(i.ItemPedido)}`;
    faturado.set(k, r4((faturado.get(k) ?? 0) + numero(i.QuantidadeLiquida)));
  }
  const indice: Doc[] = [];
  for (const p of f.pedidos) {
    const cod = codigo(p.Cod);
    const pedido = camposDe('TAB_Pedidos', p, {
      codigo: cod, numero: String(p.Numero ?? ''), tipo: String(p.Tipo ?? '').trim().toUpperCase(), status: String(p.Status ?? ''),
      situacao: String(p.Situacao).toUpperCase() === 'C' ? 'cancelado' : 'normal', data: dia(p.Data),
    });
    por(pedido, 'dataEntrega', valorCampo(p.DataEntrega, 'data'));
    por(pedido, 'dataSaida', valorCampo(p.DataSaida, 'data'));
    por(pedido, 'vendedor', codigo(p.CodFuncionarios) || undefined);
    por(pedido, 'forma', codigo(p.FormasPagamento) || undefined);
    por(pedido, 'modalidadeFrete', freteNFe(p.TipoFrete) || undefined);
    pedido.tipoEntrega = String(p.TipoEntrega ?? 0);
    pedido.itens = (itensPorPedido.get(cod) ?? []).sort((a, b) => numero(a.Item) - numero(b.Item)).map((i) => {
      const seq = numero(i.Item);
      const item = camposDe('TAB_PedidosItens', i, {
        item: seq, produto: codigo(i.CodProdutos), quantidade: numero(i.Quantidade), valorUnitario: numero(i.ValorUnidade),
        valorTotal: r2(numero(i.ValorTotal)), entregue: numero(i.QuantidadeEntregue), faturado: faturado.get(`${cod}|${seq}`) ?? 0,
      });
      por(item, 'desconto', r2(numero(i.ValorDescontoUnitario) * numero(i.Quantidade)) || undefined);
      por(item, 'dataEntrega', valorCampo(i.DataEntrega, 'data'));
      por(item, 'observacao', texto(i.ObservacoesNF, 2000) || undefined);
      por(item, 'tabelaPreco', codigo(i.CodProdutosPrecosTipos) || undefined);
      por(item, 'formulacao', codigo(i.CodProdutosFormulacoes) || undefined);
      por(item, 'producao', codigo(i.CodProducao) || undefined);
      const fases = (fasesPorItem.get(codigo(i.Cod)) ?? []).map((x) => ({
        pavimento: codigo(x.CodPavimento), fase: codigo(x.CodFase), subfase: codigo(x.CodSubFase), quantidade: numero(x.Quantidade), entregue: numero(x.QuantidadeEntregue),
      }));
      if (fases.length) item.fases = fases;
      const comps = (compPorItem.get(codigo(i.Cod)) ?? []).map((x) => ({ produto: codigo(x.CodProdutos), quantidade: numero(x.Quantidade) }));
      if (comps.length) item.componentes = comps;
      return item;
    });
    // O Elevor não guarda o total do pedido (ValorLiquido e ValorTotalProdutos vazios em todos): é a soma dos itens, menos os
    // descontos, mais o frete e os acréscimos do cabeçalho.
    pedido.valor = r2((pedido.itens as Doc[]).reduce((s, i) => s + numero(i.valorTotal), 0) - numero(p.Descontos) + numero(p.ValorFrete) + numero(p.Acrescimos));
    pedido.pagamentos = (formasPorPedido.get(cod) ?? []).map((x) => camposDe('TAB_PedidosFormasPagamento', x, {
      forma: String(x.Tipo ?? ''), ...(dia(x.Data) ? { vencimento: dia(x.Data) } : {}), valor: r2(numero(x.valor)),
      ...Object.fromEntries(([
        ['banco', x.codBancos], ['meio', x.CodMeiosPagamentos], ['titulo', x.CodFinanceiroTitulos], ['condicao', x.CodCondicoesPagamentos],
        ['adiantamento', x.CodFinanceiroAdiantamentos],
      ] as const).map(([k, v]) => [k, codigo(v)]).filter(([, v]) => v)),
      ...(texto(x.Observacao) ? { observacao: texto(x.Observacao, 500) } : {}),
    }));
    pedido.interacoes = (interPorPedido.get(cod) ?? []).sort((a, b) => String(a.Data).localeCompare(String(b.Data)) || numero(a.Cod) - numero(b.Cod)).map((x) => ({
      quando: String(x.Data ?? '').slice(0, 19), usuarioElevor: codigo(x.CodUsuarios), status: String(x.Status ?? ''), texto: texto(x.Texto, 2000),
    }));
    const arquivos = (arqPorPedido.get(cod) ?? []).map((a) => ({ descricao: texto(a.Descricao), nome: texto(a.Arquivo, 300) }));
    if (arquivos.length) pedido.arquivos = arquivos;
    docs[`erp-pedidos/${cod}`] = pedido;
    const pendente = r4((pedido.itens as Doc[]).reduce((s, i) => s + Math.max(0, numero(i.quantidade) - numero(i.entregue)), 0));
    indice.push({
      codigo: cod, numero: pedido.numero, tipo: pedido.tipo, empresa: pedido.empresa ?? '', status: pedido.status, situacao: pedido.situacao,
      data: pedido.data, dataEntrega: pedido.dataEntrega ?? '', cliente: pedido.cliente ?? '', nomeCliente: nomes.get(String(pedido.cliente ?? '')) ?? '',
      vendedor: pedido.vendedor ?? '', centro: pedido.centro ?? '', subcentro: pedido.subcentro ?? '', valor: pedido.valor, pendente,
      produtos: [...new Set((pedido.itens as Doc[]).map((i) => i.produto as string))],
    });
  }
  docs['erp-indices/pedidos'] = { itens: indice.sort((a, b) => numero(b.codigo) - numero(a.codigo)) };

  const expItensPor = porCod(f.expItens, 'CodExpedicao');
  const indiceExp: Doc[] = [];
  for (const e of f.expedicoes) {
    const cod = codigo(e.Cod);
    const exp = camposDe('TAB_Expedicao', e, {
      codigo: cod, data: dia(e.Data), status: String(e.CodExpedicaoStatus) === '1' ? 'aberta' : 'finalizada',
    });
    por(exp, 'modalidadeFrete', freteNFe(e.TipoFrete) || undefined);
    for (const [campo, coluna] of [['dataSaida', 'DataSaida'], ['dataFechamento', 'DataFechamento'], ['dataChegada', 'DataChegada']] as const) {
      por(exp, campo, valorCampo(e[coluna], 'data'));
    }
    por(exp, 'horaChegada', texto(e.HoraChegada) || undefined);
    por(exp, 'cpfMotorista', digitos(decifrar(e.CpfMotoristaTransportador)) || undefined);
    exp.itens = (expItensPor.get(cod) ?? []).map((i) => camposDe('TAB_ExpedicaoItens', i, {
      pedido: codigo(i.CodPedidos), item: numero(i.ItemPedido), produto: codigo(i.CodProdutos), quantidade: numero(i.Quantidade),
      ...Object.fromEntries(([['nota', i.CodNotas], ['pavimento', i.CodPavimento], ['fase', i.CodFase], ['subfase', i.CodSubFase]] as const)
        .map(([k, v]) => [k, codigo(v)]).filter(([, v]) => v)),
    }));
    exp.pedidos = [...new Set((exp.itens as Doc[]).map((i) => i.pedido as string).filter(Boolean))];
    docs[`erp-expedicoes/${cod}`] = exp;
    indiceExp.push({
      codigo: cod, data: exp.data, empresa: exp.empresa ?? '', status: exp.status, placa: exp.placa ?? '', transportador: exp.transportador ?? '',
      pedidos: exp.pedidos, quantidade: r4((exp.itens as Doc[]).reduce((s, i) => s + numero(i.quantidade), 0)),
    });
  }
  docs['erp-indices/expedicoes'] = { itens: indiceExp.sort((a, b) => numero(b.codigo) - numero(a.codigo)) };

  docs['erp-catalogos/status-pedido'] = {
    itens: f.status.map((s) => camposDe('TAB_PedidosStatus', s, {
      codigo: codigo(s.Cod) || '0',
      anteriores: codigo(s.StatusAnterior) ? [codigo(s.StatusAnterior)] : [],
      posteriores: codigo(s.StatusPosterior) ? [codigo(s.StatusPosterior)] : [],
    })).sort((a, b) => numero(a.codigo) - numero(b.codigo)),
  };
  const semItens = f.pedidos.filter((p) => !itensPorPedido.has(codigo(p.Cod))).length;
  if (semItens) avisar(`${semItens} pedido(s) sem itens.`);
  return docs;
}

export type FontesEstoque = Record<'kardex' | 'historicos' | 'volumes' | 'volumesItens' | 'configuracao', Linha[]>;

/** A chave do saldo (escolha C): produto, empresa, tipo de estoque e o terceiro nos tipos 2 e 3. */
export function chaveEstoque(l: Linha) {
  const tipoEstoque = String(l.TipoEstoque ?? 1);
  const terceiro = ['2', '3'].includes(tipoEstoque) ? codigo(l.CodClientesEstoque) || codigo(l.CodClientes) : '';
  return { tipoEstoque, terceiro, chave: `${codigo(l.CodProdutos)}|${codigo(l.CodEmpresas)}|${tipoEstoque}|${terceiro}` };
}

/** Os movimentos do Kardex, com a quantidade do acerto e o saldo depois refeito na ordem da data (escolhas A e D). */
export function kardexDoElevor(kardex: Linha[], historicos: Linha[], avisar: Avisar): { documentos: Record<string, Doc>; finais: Map<string, number> } {
  const docs: Record<string, Doc> = {};
  const compPorKardex = porCod(historicos, 'CodKardex');
  const porChave = agrupar(kardex, (l) => chaveEstoque(l).chave);
  const finais = new Map<string, number>();
  let quebras = 0;
  let zeros = 0;
  for (const [chave, linhas] of porChave) {
    // 1) Na ordem de lançamento: a quantidade de cada movimento (o acerto vira a diferença para o saldo de antes).
    const emOrdem = [...linhas].sort((a, b) => numero(a.Cod) - numero(b.Cod));
    let saldo = 0;
    const movs = emOrdem.map((l) => {
      const sit = String(l.Situacao ?? '').toUpperCase();
      const atual = numero(l.EstoqueAtual);
      let tipo: 'E' | 'S';
      let quantidade: number;
      if (sit === 'A') {
        const diferenca = r4(atual - saldo);
        tipo = diferenca < 0 ? 'S' : 'E';
        quantidade = Math.abs(diferenca);
        if (!diferenca) zeros += 1;
      } else {
        tipo = sit === 'E' ? 'E' : 'S';
        quantidade = Math.abs(numero(l.QuantidadeNota));
        if (Math.abs(r4(saldo + (tipo === 'E' ? quantidade : -quantidade)) - atual) > 0.0001) quebras += 1;
      }
      saldo = atual;
      return { l, sit, tipo, quantidade: r4(quantidade) };
    });
    finais.set(chave, saldo);
    // 2) Na ordem do ERP (data e Cod): o saldo depois de cada movimento.
    let corrente = 0;
    for (const m of movs.sort((a, b) => dia(a.l.Data).localeCompare(dia(b.l.Data)) || numero(a.l.Cod) - numero(b.l.Cod))) {
      corrente = r4(corrente + (m.tipo === 'E' ? m.quantidade : -m.quantidade));
      const { tipoEstoque, terceiro } = chaveEstoque(m.l);
      const cod = codigo(m.l.Cod);
      const notaCod = codigo(m.l.CodNotas);
      const producao = codigo(m.l.CodProducoes);
      const origem = notaCod ? { tipo: 'nota', codigo: notaCod, numero: String(m.l.NumeroNota ?? '') }
        : producao ? { tipo: 'producao', codigo: producao }
          : m.sit === 'A' ? { tipo: /^contagem/i.test(texto(m.l.Motivo)) ? 'contagem' : 'acerto' } : { tipo: 'manual' };
      const doc = camposDe('TAB_Kardex', m.l, {
        codigo: cod, seq: numero(m.l.Cod), empresa: codigo(m.l.CodEmpresas), produto: codigo(m.l.CodProdutos), tipoEstoque, chave, data: dia(m.l.Data),
        tipo: m.tipo, quantidade: m.quantidade, saldoApos: corrente, custo: numero(m.l.Custo), custoMedioApos: numero(m.l.CustoMedio), origem,
      });
      if (terceiro) doc.terceiro = terceiro;
      if (m.sit === 'A') doc.saldoInformado = numero(m.l.EstoqueAtual);
      const comp = compPorKardex.get(cod);
      if (comp?.length) {
        // As colunas da ficha já apontam para composicaoCusto.*: só os valores diferentes de zero.
        const c = camposDe('TAB_KardexHistoricosCustos', comp[0]).composicaoCusto;
        if (c) doc.composicaoCusto = c;
        if (comp.length > 1) avisar(`Kardex ${cod}: ${comp.length} composições de custo; ficou a primeira.`);
      }
      docs[`erp-kardex/${cod}`] = doc;
    }
    if (Math.abs(corrente - saldo) > 0.0001) throw new Error(`Kardex ${chave}: o saldo final pela data (${corrente}) difere do Elevor (${saldo}).`);
  }
  if (quebras) avisar(`${quebras} movimento(s) do Kardex fora da corrente do Elevor (saldo de antes ± quantidade ≠ saldo da linha).`);
  avisar(`${zeros} acerto(s) com diferença zero (o saldo contado igual ao do sistema), mantidos com quantidade 0.`);
  return { documentos: docs, finais };
}

/** Kardex, contagens e os parâmetros do Elevor que ficam. */
export function estoqueDoElevor(f: FontesEstoque, avisar: Avisar): Record<string, Doc> {
  const { documentos } = kardexDoElevor(f.kardex, f.historicos, avisar);
  const itensPor = porCod(f.volumesItens, 'CodVolumes');
  for (const v of f.volumes) {
    const cod = codigo(v.Cod);
    documentos[`erp-contagens/${cod}`] = camposDe('TAB_Volumes', v, {
      codigo: cod, empresa: codigo(v.CodEmpresas), data: dia(v.Data), status: String(v.Status ?? ''), tipoEstoque: String(v.TipoEstoque ?? 1),
      itens: (itensPor.get(cod) ?? []).map((i) => camposDe('TAB_VolumesItens', i, {
        produto: codigo(i.CodProdutos), quantidade: numero(i.Quantidade), ...(dia(i.DataContagem) ? { data: dia(i.DataContagem) } : {}),
      })),
    });
  }
  const cfg = f.configuracao[0];
  if (cfg) {
    documentos['erp-catalogos/parametros'] = {
      estoque: {
        custoSemIcms: verdade(cfg.DiminuirICMSProprioNotaFiscalEntradaCustoProdutos),
        custoSemPisCofins: verdade(cfg.DiminuirPisCofinsNotaFiscalEntradaCustoProdutos),
        reprocessarRetroativo: verdade(cfg.ReprocessarKardexProdutosDatasRetroativas),
        acertoSemCustoPeloMedio: verdade(cfg.ConsiderarCustoMedioAtualInventarioCustoRetroativoZero),
      },
      elevor: camposDe('TAB_ConfiguradorGeral', cfg),
    };
  }
  return documentos;
}

/** Em quantos documentos a posição de estoque se divide (PARTES_INDICE_ESTOQUE, em src/features/erp/leituraErp.ts). */
export const PARTES_POSICAO = 4;
/**
 * erp-produtos.estoques → erp-indices/estoque-0..3: a posição de todos os produtos em 4 leituras, para a Conferência e os relatórios. Só
 * as linhas com saldo, mínimo ou máximo. Roda depois da limpeza de Produtos; as Functions de estoque vão manter as duas juntas.
 */
export function posicaoDosProdutos(produtos: Linha[]): Record<string, Doc> {
  const partes: Doc[][] = Array.from({ length: PARTES_POSICAO }, () => []);
  for (const p of [...produtos].sort((a, b) => numero(a.codigo) - numero(b.codigo))) {
    for (const e of (p.estoques ?? []) as Doc[]) {
      if (numero(e.saldo) || numero(e.minimo) || numero(e.maximo)) partes[numero(p.codigo) % PARTES_POSICAO].push({ produto: String(p.codigo), ...e });
    }
  }
  return Object.fromEntries(partes.map((itens, n) => [`erp-indices/estoque-${n}`, { itens }]));
}
export function conferirPosicao(produtos: Linha[], docs: Record<string, Doc>): string[] {
  const itens = Object.values(docs).flatMap((d) => d.itens as Doc[]);
  const linhas = produtos.flatMap((p) => (p.estoques ?? []) as Doc[]);
  const soma = (l: Doc[]) => r4(l.reduce((s, e) => s + numero(e.saldo), 0));
  const maior = Math.max(...Object.values(docs).map((d) => Buffer.byteLength(JSON.stringify(d))));
  return [
    `${itens.filter((e) => numero(e.saldo)).length === linhas.filter((e) => numero(e.saldo)).length ? 'ok' : 'DIFERENÇA'} linhas com saldo: ${itens.filter((e) => numero(e.saldo)).length}`,
    `${soma(itens) === soma(linhas) ? 'ok' : 'DIFERENÇA'} soma dos saldos: ${soma(itens)} × ${soma(linhas)}`,
    `${maior < 900_000 ? 'ok' : 'DIFERENÇA'} maior parte: ${maior} bytes`,
  ];
}

/** Confere a conversão com a soma direta do Elevor. */
export function conferirComercial(f: { notas?: Linha[]; itens?: Linha[]; centros?: Linha[]; pedidos?: Linha[]; pedidosItens?: Linha[]; kardex?: Linha[] }, docs: Record<string, Doc>): string[] {
  const linhas: string[] = [];
  const bate = (nome: string, a: number, b: number) => linhas.push(`${Math.abs(a - b) < 0.011 ? 'ok' : 'DIFERENÇA'} ${nome}: ${a} × ${b}`);
  const de = (prefixo: string) => Object.entries(docs).filter(([k]) => k.startsWith(prefixo)).map(([, v]) => v);
  if (f.notas) {
    const notas = de('erp-notas/');
    bate('notas', notas.length, f.notas.length);
    bate('valor total das notas', r2(notas.reduce((s, n) => s + numero(n.valorTotal), 0)), r2(f.notas.reduce((s, n) => s + numero(n.ValorContabil), 0)));
    const cods = new Set(f.notas.map((n) => codigo(n.Cod)));
    const comNota = f.itens!.filter((i) => cods.has(codigo(i.CodNotas)));
    bate('itens das notas', notas.reduce((s, n) => s + (n.itens as Doc[]).length, 0), comNota.length);
    bate('quantidade nos itens', r4(notas.reduce((s, n) => s + (n.itens as Doc[]).reduce((t, i) => t + numero(i.quantidade), 0), 0)),
      r4(comNota.reduce((s, i) => s + numero(i.QuantidadeLiquida), 0)));
    bate('rateio das notas', r2(notas.reduce((s, n) => s + (n.rateio as Doc[]).reduce((t, r) => t + numero(r.valor), 0), 0)),
      r2(f.centros!.filter((c) => cods.has(codigo(c.CodNotas))).reduce((s, c) => s + numero(c.Valor), 0)));
    const grande = Math.max(...notas.map((n) => Buffer.byteLength(JSON.stringify(n))));
    linhas.push(`${grande < 900_000 ? 'ok' : 'DIFERENÇA'} maior nota: ${grande} bytes`);
  }
  if (f.pedidos) {
    const pedidos = de('erp-pedidos/');
    bate('pedidos', pedidos.length, f.pedidos.length);
    const codsPedidos = new Set(f.pedidos.map((p) => codigo(p.Cod)));
    const totalItens = r2(f.pedidosItens!.filter((i) => codsPedidos.has(codigo(i.CodPedidos))).reduce((s, i) => s + numero(i.ValorTotal), 0));
    bate('valor dos pedidos', r2(pedidos.reduce((s, p) => s + numero(p.valor), 0)),
      r2(totalItens - f.pedidos.reduce((s, p) => s + numero(p.Descontos) - numero(p.ValorFrete) - numero(p.Acrescimos), 0)));
    bate('itens dos pedidos', pedidos.reduce((s, p) => s + (p.itens as Doc[]).length, 0), f.pedidosItens!.length);
    const indice = Buffer.byteLength(JSON.stringify(docs['erp-indices/pedidos']));
    linhas.push(`${indice < 900_000 ? 'ok' : 'DIFERENÇA'} índice dos pedidos: ${indice} bytes`);
  }
  if (f.kardex) {
    const mov = de('erp-kardex/');
    bate('movimentos do Kardex', mov.length, f.kardex.length);
    const finalPorChave = new Map<string, number>();
    for (const m of [...mov].sort((a, b) => String(a.data).localeCompare(String(b.data)) || numero(a.seq) - numero(b.seq))) finalPorChave.set(String(m.chave), numero(m.saldoApos));
    const ultimoElevor = new Map<string, number>();
    for (const l of [...f.kardex].sort((a, b) => numero(a.Cod) - numero(b.Cod))) ultimoElevor.set(chaveEstoque(l).chave, numero(l.EstoqueAtual));
    const difs = [...ultimoElevor].filter(([k, v]) => Math.abs((finalPorChave.get(k) ?? 0) - v) > 0.0001).length;
    linhas.push(`${difs ? 'DIFERENÇA' : 'ok'} saldo final de ${ultimoElevor.size} chaves igual ao último do Elevor (${difs} diferentes)`);
  }
  return linhas;
}
