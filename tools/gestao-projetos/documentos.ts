// Carga inicial de gestao-projetos: o Plano de Ação do Excel (planoExcel.ts) traduzido para os documentos da coleção.
// Contas puras (sem Firebase), usadas por carregar.ts e pelos testes. The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md.
import type { ObjetivoExcel, ProjetoExcel } from './planoExcel';

/** uid null: só o nome (sem cadastro em funcionarios). */
export type PessoaDoc = { uid: string | null; nome: string };

/**
 * Primeiro nome do Excel → UID em funcionarios, conferido com o responsável em 2026-12-02. null = fica só com o nome,
 * sem cadastro (decisão do responsável). Nome do plano que não está aqui é "sem par": a carga na produção se recusa.
 */
export const RESPONSAVEIS: Readonly<Record<string, string | null>> = {
  Willian: '5yNHcalsuRTGg3jm8q454uG4joo2', // Will Ledur
  Samuel: 'SAMUEL_M.N',
  Brayan: 'BRAYAN_M.L',
  Paola: 'Q5ujUJCCTdhLpgeXVKQwuEnIkDT2',
  Diego: 'DIEGO_R.G',
  Leonardo: 'NgnaHmdm6Vbbae37jbas9vpHxWh1', // Leonardo Quadros
  Ritter: 'RAxlAFELjeYG8K61dmtwWJ6QcFw2', // Matheus Ritter
  'Sérgio': 'qn6nzpvAMdZe9STiZEPy7HBJUYJ2',
  Jorge: 'JORGE_H.F.B',
  Mateus: 'MATEUS_S.B',
  Gabriela: 'PHIn4kpWdYY0P9gOJW7RUbEieWm2', // Gabriella Conceição
  Guilherme: 'Q7BlneiF3NXORyAMhYW7dL7YB412',
  Renato: 'm2B7g9TLj7cpZvsNDmdR6TKGVBz1', // Urso
  Mariana: null, // sem cadastro por enquanto; ganhará o UID depois
  Planacon: null, // consultoria externa
};

/** Status do Excel → id da etiqueta (as três iniciais de gestao-projetos-config/status). */
export const STATUS_DO_EXCEL: Readonly<Record<string, string>> = {
  'Não iniciado': 'nao-iniciado',
  'Em andamento': 'em-andamento',
  'Concluído': 'concluido',
};

/** Quem "criou" o que veio do Excel: não é um funcionário (uid fixo), para a origem ficar clara. */
export const CARGA = { uid: 'carga-excel', nome: 'Plano de Ação do Excel (23/11)' };

export const idDoProjeto = (numero: number) => `pe-${numero}`;

/** Nomes usados no plano que não estão em RESPONSAVEIS. */
export function nomesSemPar(projetos: readonly ProjetoExcel[]): string[] {
  const usados = new Set(projetos.flatMap((p) => p.etapas.flatMap((e) => e.responsaveis)));
  return [...usados].filter((nome) => !(nome in RESPONSAVEIS)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/**
 * Um documento por projeto: id pe-{número}, etapas e1…e4 na ordem do Excel, responsáveis pelo UID com o nome de
 * funcionarios ou só com o nome (pessoaDe), datas e "A validar" como estão. `instante` assina registradoEm e atualizadoEm.
 */
export function documentosDoPlano(objetivos: readonly ObjetivoExcel[], projetos: readonly ProjetoExcel[], pessoaDe: (nome: string) => PessoaDoc, instante: Date) {
  return projetos.map((p) => {
    const objetivo = objetivos.find((o) => o.numero === p.objetivo);
    if (!objetivo) throw new Error(`Projeto ${p.id} sem o objetivo ${p.objetivo}.`);
    const etapas = Object.fromEntries(p.etapas.map((e, i) => {
      const status = STATUS_DO_EXCEL[e.status];
      if (!status) throw new Error(`Etapa ${p.id}.${i + 1}: Status "${e.status}" desconhecido.`);
      return [`e${i + 1}`, {
        nome: e.etapa, comoFazer: e.comoFazer, responsaveis: e.responsaveis.map(pessoaDe),
        inicio: e.inicio, prazo: e.prazo, status, ordem: i, adiamento: '',
      }];
    }));
    return {
      id: idDoProjeto(p.id),
      dados: {
        schemaVersion: 1, numero: p.id, nome: p.nome, objetivo: { numero: objetivo.numero, titulo: objetivo.titulo }, etapas,
        etapaAlterada: null, criadoPor: CARGA, registradoEm: instante, atualizadoPor: CARGA, atualizadoEm: instante,
      },
    };
  });
}
