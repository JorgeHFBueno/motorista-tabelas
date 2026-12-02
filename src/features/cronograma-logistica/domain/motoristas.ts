import type { Programacao, RefCadastro } from './models';

// Motorista (2026-12-02): a lista é o quadro FUNCIONARIOS do Friday; quem está ligado a um funcionário
// (`funcionarios.fridayItemId`, pelo Importar de Cadastros → Usuários) vale pelo UID, e o item sem ligação vale pelo
// item. No fim, os funcionários com o perfil motorista que não estão no quadro.

/** Item do Friday: o id é só dígitos (o UID de funcionarios nunca é). */
export const ehItemDoFriday = (id: string) => /^\d+$/.test(id);

/** Lista de motoristas: o quadro (pelo UID, quando ligado) e, depois, os motoristas de funcionarios fora do quadro. */
export function opcoesDeMotorista(
  quadro: readonly { id: string; nome: string; uid?: string }[],
  funcionarios: readonly { uid: string; nome: string }[],
): RefCadastro[] {
  const lista = quadro.map((pessoa) => ({ id: pessoa.uid ?? pessoa.id, nome: pessoa.nome }));
  const noQuadro = new Set(lista.map((pessoa) => pessoa.id));
  const fora = funcionarios
    .filter((pessoa) => !noQuadro.has(pessoa.uid))
    .map((pessoa) => ({ id: pessoa.uid, nome: pessoa.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return [...lista, ...fora];
}

/** O que se grava em `motorista`: `{uid, nome}` para funcionário; `{id, nome}` para item do Friday sem ligação. */
export function motoristaGravado(ref: RefCadastro | null): { uid: string; nome: string } | RefCadastro | null {
  if (!ref) return null;
  return ehItemDoFriday(ref.id) ? { id: ref.id, nome: ref.nome } : { uid: ref.id, nome: ref.nome };
}

/**
 * Linha lida com o motorista pelo item que já tem ligação: passa ao UID, e as chaves de conflito ignorado da pessoa
 * ("p:item|…") também. Assim a mesma pessoa é uma só no Quadro, no Calendário e nos conflitos.
 */
export function comMotoristaLigado(programacao: Programacao, uidDoItem: ReadonlyMap<string, string>): Programacao {
  const uid = programacao.motorista ? uidDoItem.get(programacao.motorista.id) : undefined;
  const chaves = programacao.conflitosIgnorados.map((chave) => {
    const [recurso, ...resto] = chave.split('|');
    const ligado = recurso.startsWith('p:') ? uidDoItem.get(recurso.slice(2)) : undefined;
    return ligado ? [`p:${ligado}`, ...resto].join('|') : chave;
  });
  const mudouChave = chaves.some((chave, indice) => chave !== programacao.conflitosIgnorados[indice]);
  if (!uid && !mudouChave) return programacao;
  return {
    ...programacao,
    ...(uid ? { motorista: { id: uid, nome: programacao.motorista!.nome } } : {}),
    ...(mudouChave ? { conflitosIgnorados: chaves } : {}),
  };
}
