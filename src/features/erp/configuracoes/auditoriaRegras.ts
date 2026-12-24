// Auditoria do ERP (2026-12-23): o que as Functions guardam em erp-historico a cada gravação (The Manuscript, erp-pessoas.md,
// "Histórico"). `mudancas` = { campo: { antes, depois } }; nos dados cifrados, só { alterado, informado }, nunca o valor.

export type RegistroHistorico = {
  id: string; quando: string; uid: string; colecao: string; codigo: string; acao: string; motivo?: string;
  mudancas?: Record<string, unknown>; antes?: Record<string, unknown> | null;
  /** Na visualização de um dado cifrado (erpPessoaRevelar): qual foi aberto. */
  campo?: string;
};

export const ACAO: Record<string, string> = {
  inclusao: 'Inclusão', alteracao: 'Alteração', exclusao: 'Exclusão', cancelamento: 'Cancelamento', reativacao: 'Reativação', baixa: 'Baixa',
  'exclusao-baixa': 'Exclusão de baixa', estorno: 'Estorno', visualizacao: 'Dado cifrado aberto',
};
/** As coleções como a equipe as conhece. */
export const OBJETO: Record<string, string> = {
  'erp-pessoas': 'Cliente/Fornecedor', 'erp-produtos': 'Produto', 'erp-pedidos': 'Pedido', 'erp-expedicoes': 'Expedição', 'erp-notas': 'Nota fiscal',
  'erp-producoes': 'Ordem de produção', 'erp-kardex': 'Movimento de estoque', 'erp-contagens': 'Contagem de estoque', 'erp-titulos': 'Título',
  'erp-recibos': 'Recibo', 'erp-movimentos': 'Movimento de banco', 'erp-cheques': 'Cheque', 'erp-extratos': 'Extrato bancário',
  'erp-conciliacoes': 'Conciliação', 'erp-orcamento': 'Orçamento', 'erp-catalogos': 'Cadastro básico', 'erp-notas-destinadas': 'Nota recebida',
};

export type Mudanca = { campo: string; antes?: unknown; depois?: unknown; texto?: string };
/** O que mostrar de um registro: as mudanças; na exclusão, o que havia. */
export function mudancasDoRegistro(r: RegistroHistorico): Mudanca[] {
  if (r.campo) return [{ campo: r.campo, texto: 'aberto (o valor não fica registrado)' }];
  const lista = Object.entries(r.mudancas ?? {}).map(([campo, v]): Mudanca => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { campo, depois: v };
    const m = v as { antes?: unknown; depois?: unknown; alterado?: boolean; informado?: boolean };
    if ('alterado' in m) return { campo, texto: m.informado ? 'alterado (cifrado)' : 'apagado (cifrado)' };
    if ('antes' in m || 'depois' in m) return { campo, antes: m.antes, depois: m.depois };
    return { campo, depois: v };
  });
  if (!lista.length && r.antes) for (const [campo, v] of Object.entries(r.antes)) if (v !== null && v !== '') lista.push({ campo, antes: v });
  return r.motivo ? [{ campo: 'motivo', texto: r.motivo }, ...lista] : lista;
}

export type FiltroAuditoria = { usuario: string; de: string; ate: string; acao: string; texto: string; objeto: string };
/** O período é lido do banco; o resto se filtra aqui. O texto acha o código do registro (inteiro), o campo ou o valor. */
export function filtrarAuditoria(registros: RegistroHistorico[], f: FiltroAuditoria): RegistroHistorico[] {
  const texto = f.texto.trim().toLowerCase();
  return registros.filter((r) => (!f.usuario || r.uid === f.usuario) && (!f.acao || r.acao === f.acao) && (!f.objeto || r.colecao === f.objeto)
    && (!texto || r.codigo.toLowerCase() === texto || JSON.stringify(mudancasDoRegistro(r)).toLowerCase().includes(texto)));
}
