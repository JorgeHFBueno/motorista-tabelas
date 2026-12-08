/* Limpeza do Plano de Contas e dos Históricos (Financeiro; The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Limpeza de 360 para
 * erp"): 360-contabilidade-plano-contas → erp-catalogos/plano-contas e 360-historicos → erp-catalogos/historicos. Funções puras: o
 * limpar.ts lê as 360-*, chama a conversão e grava. Todo valor do item é texto (marca: '1' ou ''), como nos outros catálogos. */
import type { Linha } from './bruto360';

const texto = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const marca = (v: unknown) => (v === true || v === 1 || v === '1' || v === 'true' ? '1' : '');

// ---------------- Plano de Contas

/**
 * Uma conta do plano. `conta` é a classificação (1.1.3.02.01, máscara 9.9.9.99.99), de onde sai a árvore: a conta acima é a de
 * classificação mais próxima que existe (o CodContaPai do Elevor está desatualizado e saiu). `analitica`: só a analítica recebe
 * lançamento. `tipoConta`: 01 Ativo, 02 Passivo, 03 Patrimônio Líquido, 04 Resultado, 05 Compensação, 06 Outras ('' = não informado).
 * `natureza`: D (Devedora) ou C (Credora). `tipoDespesa`: o código do Elevor (0 a 9). `especifico`: N (N/D), C (Clientes/Fornecedores)
 * ou B (Bancos). `destino`: o código da conta de destino do resultado. As marcas, na ordem da ficha do Elevor.
 */
export type ItemConta = {
  codigo: string; conta: string; descricao: string; analitica: string; tipoConta: string; natureza: string; tipoDespesa: string;
  especifico: string; destino: string;
  bloquearFinanceiro: string; bloquearContabilidade: string; foraFluxoCaixa: string; foraAnaliseDespesas: string; foraPainelFinanceiro: string;
  foraOrcamento: string; foraLivroCaixa: string; foraECD: string;
};

/** A máscara da classificação no Elevor: 9.9.9.99.99 (de um a cinco graus). */
export const MASCARA_CONTA = /^\d(\.\d(\.\d(\.\d{2}(\.\d{2})?)?)?)?$/;

/** A conta acima pela classificação: a mais próxima que existe (o plano do Elevor tem lacunas, como 6 > 6.1.1.01.01). */
export function contaAcima<T extends { conta: string }>(conta: string, porConta: Map<string, T>): T | undefined {
  const partes = conta.split('.');
  for (let n = partes.length - 1; n > 0; n--) {
    const acima = porConta.get(partes.slice(0, n).join('.'));
    if (acima) return acima;
  }
  return undefined;
}

/**
 * 360-contabilidade-plano-contas → erp-catalogos/plano-contas: a lista de contas em ordem do código (o Cod do Elevor). Saem as colunas
 * vazias ou iguais em todas (referenciais, agrupamento, integração, CodPlanos, Base, Semana e as marcas nunca ligadas), as que se
 * repetem (ContaNumero = Cod, GrauConta = graus da classificação, NomeGrupoDespesa = Descricao cortada em 40), o CodContaPai
 * (desatualizado: a árvore sai da classificação) e a DataUltimaAlteracao. Recusa conta sem código, repetida, fora da máscara, sem
 * conta acima, abaixo de uma analítica ou com destino que não existe.
 */
export function planoContasDoElevor(linhas: Linha[]): ItemConta[] {
  const itens: ItemConta[] = linhas.map((l) => {
    const tipoConta = texto(l.TipoConta).padStart(2, '0');
    return {
      codigo: texto(l.Cod), conta: texto(l.Conta), descricao: texto(l.Descricao), analitica: texto(l.TipoAnalize) === '1' ? '1' : '',
      tipoConta: tipoConta === '00' ? '' : tipoConta, natureza: texto(l.PlanoConta) === '1' ? 'C' : 'D', tipoDespesa: texto(l.TipoDespesa),
      especifico: texto(l.subgrupo).toUpperCase(), destino: ['', '0'].includes(texto(l.Destino)) ? '' : texto(l.Destino),
      bloquearFinanceiro: marca(l.BloquearLancamentosFinanceiro), bloquearContabilidade: marca(l.BloquearLancamentosManuaisContabilidade),
      foraFluxoCaixa: marca(l.NaoListarRelatorioFluxoCaixa), foraAnaliseDespesas: marca(l.NaoListarRelatorioAnaliseDespesasReceitas),
      foraPainelFinanceiro: marca(l.NaoListarPainelFinanceiro), foraOrcamento: marca(l.NaoConsiderarPainelOrcamento),
      foraLivroCaixa: marca(l.NaoListarLivroFiscalCaixa), foraECD: marca(l.NaoListarECD),
    };
  });
  if (itens.some((i) => !/^\d+$/.test(i.codigo))) throw new Error('Plano de Contas: conta sem Cod.');
  const porCodigo = new Map(itens.map((i) => [i.codigo, i]));
  if (porCodigo.size !== itens.length) throw new Error('Plano de Contas: Cod repetido.');
  const porConta = new Map(itens.map((i) => [i.conta, i]));
  if (porConta.size !== itens.length) throw new Error('Plano de Contas: classificação repetida.');
  for (const i of itens) {
    if (!MASCARA_CONTA.test(i.conta)) throw new Error(`Plano de Contas: ${i.codigo} com a classificação ${i.conta} fora da máscara 9.9.9.99.99.`);
    if (!i.descricao) throw new Error(`Plano de Contas: ${i.codigo} sem descrição.`);
    if (!/^0[1-6]$|^$/.test(i.tipoConta)) throw new Error(`Plano de Contas: ${i.codigo} com TipoConta ${i.tipoConta}.`);
    if (!/^\d$/.test(i.tipoDespesa)) throw new Error(`Plano de Contas: ${i.codigo} com TipoDespesa ${i.tipoDespesa}.`);
    if (!/^[NCB]$/.test(i.especifico)) throw new Error(`Plano de Contas: ${i.codigo} com subgrupo ${i.especifico}.`);
    const acima = contaAcima(i.conta, porConta);
    if (i.conta.includes('.') && !acima) throw new Error(`Plano de Contas: ${i.conta} sem conta acima.`);
    if (acima?.analitica) throw new Error(`Plano de Contas: ${i.conta} abaixo da conta analítica ${acima.conta}.`);
    if (i.destino && !porCodigo.has(i.destino)) throw new Error(`Plano de Contas: ${i.conta} com destino ${i.destino}, que não existe.`);
  }
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}

/**
 * Conferência do CodContaPai do Elevor contra a árvore da classificação (para o relatório da limpeza; nada é corrigido com ela):
 * `confere` (aponta para a conta acima), `vazio` (sem pai numa conta que tem conta acima), `raiz` (0 ou vazio no primeiro grau),
 * `inexistente` (aponta para um Cod que não existe), `diferente` (aponta para outra conta), e as `lacunas` (contas sem a conta
 * imediatamente acima, que ficam abaixo da mais próxima).
 */
export function conferirPaisDoElevor(linhas: Linha[]) {
  const porCodigo = new Map(linhas.map((l) => [texto(l.Cod), texto(l.Conta)]));
  const porConta = new Map(linhas.map((l) => [texto(l.Conta), { conta: texto(l.Conta), codigo: texto(l.Cod) }]));
  const r = { confere: 0, vazio: 0, raiz: 0, inexistente: [] as string[], diferente: [] as string[], lacunas: [] as string[] };
  for (const l of linhas) {
    const conta = texto(l.Conta);
    const pai = ['', '0'].includes(texto(l.CodContaPai)) ? '' : texto(l.CodContaPai);
    const acima = contaAcima(conta, porConta);
    if (conta.includes('.') && !porConta.has(conta.split('.').slice(0, -1).join('.'))) r.lacunas.push(conta);
    if (!acima) r.raiz++;
    else if (!pai) r.vazio++;
    else if (!porCodigo.has(pai)) r.inexistente.push(`${conta} → ${pai}`);
    else if (pai === acima.codigo) r.confere++;
    else r.diferente.push(`${conta} → ${porCodigo.get(pai)} (esperada ${acima.conta})`);
  }
  return r;
}

// ---------------- Históricos

export type ItemHistorico = { codigo: string; descricao: string; ativo: string };

/**
 * 360-historicos → erp-catalogos/historicos: { codigo, descricao, ativo } em ordem do código. O Elevor não tem Ativo (todos entram
 * ativos); CodEmpresas e CodPlanos (vazios em todos) saem. A descrição vai em maiúsculas, como a Function grava.
 */
export function historicosDoElevor(linhas: Linha[]): ItemHistorico[] {
  const itens = linhas.map((l) => ({ codigo: texto(l.Cod), descricao: texto(l.Descricao).toUpperCase(), ativo: '1' }));
  if (itens.some((i) => !/^\d+$/.test(i.codigo))) throw new Error('Históricos: histórico sem Cod.');
  if (new Set(itens.map((i) => i.codigo)).size !== itens.length) throw new Error('Históricos: Cod repetido.');
  const semTexto = itens.find((i) => !i.descricao);
  if (semTexto) throw new Error(`Históricos: ${semTexto.codigo} sem descrição.`);
  return itens.sort((a, b) => Number(a.codigo) - Number(b.codigo));
}
