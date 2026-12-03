import { GRUPOS, PRODUTOS_EXEMPLO } from '../estoques/estoquesExemplo';
import { CENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';
import { NATUREZAS } from '../notas/notasExemplo';
import { OBRAS_EXEMPLO } from '../obras/obrasExemplo';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';

// Configurações do ERP do Samuel em demonstração (/erp/conf/*, 2026-12-03, pedido do responsável para avaliar o que adaptar e o
// que descartar): Usuários, Perfis de Acesso, Auditoria, Importação do Elevor, Alterar Senha e as telas de entrada, como as dele
// (web/src/erp/config/*.tsx, web/src/erp/Importacoes.tsx, web/src/acesso/Entrada.tsx, server/src/erp/acesso.ts e rotas_acesso.ts).
// Usuários e perfis aqui são de exemplo: o acesso de verdade ao painel segue nas credenciais por área. Nada é gravado.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_CONFIGURACOES = 'Demonstração: as Configurações do ERP do Samuel com usuários, perfis e registros de exemplo, e nada é gravado. '
  + 'O acesso de verdade ao painel continua nas credenciais por área.';

// ---------------------------------------------------------------- telas (recursos) e níveis, os do server/src/erp/acesso.ts
export type Nivel = 'ver' | 'gravar' | 'excluir';
export const NIVEIS: Nivel[] = ['ver', 'gravar', 'excluir'];
/** Rótulo de cada nível na escolha; '' = sem acesso. */
export const NIVEL: Record<'' | Nivel, string> = { '': 'Sem acesso', ver: 'Ver', gravar: 'Ver e gravar', excluir: 'Ver, gravar e excluir' };
export const RECURSOS = [
  { id: 'cadastros.pessoas', grupo: 'Cadastros', rotulo: 'Clientes e Fornecedores' },
  { id: 'cadastros.produtos', grupo: 'Cadastros', rotulo: 'Produtos e Formulações' },
  { id: 'cadastros.obras', grupo: 'Cadastros', rotulo: 'Obras' },
  { id: 'cadastros.gerais', grupo: 'Cadastros', rotulo: 'Gerais (empresas, cidades, unidades, grupos, motivos)' },
  { id: 'cadastros.financeiro', grupo: 'Cadastros', rotulo: 'Do Financeiro (plano de contas, bancos, condições)' },
  { id: 'cadastros.fiscal', grupo: 'Cadastros', rotulo: 'Fiscais (naturezas de operação, alíquotas)' },
  { id: 'comercial.pedidos', grupo: 'Comercial', rotulo: 'Pedidos' },
  { id: 'comercial.expedicao', grupo: 'Comercial', rotulo: 'Expedição' },
  { id: 'comercial.config', grupo: 'Comercial', rotulo: 'Status e tabelas de preço' },
  { id: 'estoque', grupo: 'Estoques', rotulo: 'Saldos, Kardex, acertos e contagens' },
  { id: 'producao', grupo: 'Produção', rotulo: 'Ordens de Produção' },
  { id: 'financeiro.titulos', grupo: 'Financeiro', rotulo: 'Contas a Pagar/Receber e baixas' },
  { id: 'financeiro.bancos', grupo: 'Financeiro', rotulo: 'Bancos/Caixa e Conciliação' },
  { id: 'financeiro.relatorios', grupo: 'Financeiro', rotulo: 'Fluxo de caixa, DRE e relatórios' },
  { id: 'fiscal.notas', grupo: 'Fiscal', rotulo: 'Notas fiscais (emissão, entrada de fornecedor, consulta)' },
  { id: 'gerencial', grupo: 'Gerencial', rotulo: 'Painéis' },
  { id: 'config.importacao', grupo: 'Configurações', rotulo: 'Importação do Elevor' },
  { id: 'config.historico', grupo: 'Configurações', rotulo: 'Histórico de Alterações' },
] as const;
export type Recurso = (typeof RECURSOS)[number]['id'];
export const GRUPOS_RECURSOS = [...new Set(RECURSOS.map((r) => r.grupo))];

// ---------------------------------------------------------------- perfis (grupos do Elevor) e usuários de exemplo
export type PerfilExemplo = { id: number; nome: string; descricao: string; permissoes: Partial<Record<Recurso, Nivel>> };
export const PERFIS_EXEMPLO: PerfilExemplo[] = [
  { id: 1, nome: 'Financeiro', descricao: 'Contas a pagar e receber, bancos e relatórios', permissoes: {
    'cadastros.pessoas': 'ver', 'cadastros.financeiro': 'gravar', 'financeiro.titulos': 'excluir', 'financeiro.bancos': 'gravar',
    'financeiro.relatorios': 'ver', 'fiscal.notas': 'ver', gerencial: 'ver' } },
  { id: 2, nome: 'Comercial', descricao: 'Pedidos, expedição e clientes', permissoes: {
    'cadastros.pessoas': 'gravar', 'cadastros.produtos': 'ver', 'cadastros.obras': 'ver', 'comercial.pedidos': 'gravar',
    'comercial.expedicao': 'gravar', 'comercial.config': 'ver', estoque: 'ver', 'fiscal.notas': 'ver' } },
  { id: 3, nome: 'Produção e Estoque', descricao: 'Ordens de produção, estoques e cargas', permissoes: {
    'cadastros.produtos': 'gravar', 'comercial.pedidos': 'ver', 'comercial.expedicao': 'gravar', estoque: 'gravar', producao: 'excluir',
    'fiscal.notas': 'gravar' } },
  { id: 4, nome: 'Diretoria', descricao: 'Só consulta, sem as Configurações', permissoes: Object.fromEntries(RECURSOS
    .filter((r) => r.grupo !== 'Configurações').map((r) => [r.id, 'ver'])) as Partial<Record<Recurso, Nivel>> },
];

export type UsuarioExemplo = {
  id: number; nome: string; email: string; admin: boolean; ativo: boolean; perfis: number[];
  criadoEm: string; ultimoAcesso: string; sessoes: number; temSenha: boolean; conviteAte?: string;
};
/** O usuário de exemplo que está "usando" a demonstração: o administrador. */
export const EU = 1;
export const USUARIOS_EXEMPLO: UsuarioExemplo[] = [
  { id: 1, nome: 'Administrador do ERP', email: 'admin@example.com', admin: true, ativo: true, perfis: [], criadoEm: '2026-11-03T08:10:00-03:00', ultimoAcesso: '2026-12-03T08:02:00-03:00', sessoes: 2, temSenha: true },
  { id: 2, nome: 'Ana Exemplo', email: 'ana@example.com', admin: false, ativo: true, perfis: [2], criadoEm: '2026-11-04T09:00:00-03:00', ultimoAcesso: '2026-12-02T17:41:00-03:00', sessoes: 1, temSenha: true },
  { id: 3, nome: 'Carlos Modelo', email: 'carlos@example.com', admin: false, ativo: true, perfis: [2], criadoEm: '2026-11-04T09:05:00-03:00', ultimoAcesso: '2026-11-28T11:15:00-03:00', sessoes: 0, temSenha: true },
  { id: 4, nome: 'Fernanda Demonstração', email: 'fernanda@example.com', admin: false, ativo: true, perfis: [1], criadoEm: '2026-11-05T10:20:00-03:00', ultimoAcesso: '2026-12-03T07:55:00-03:00', sessoes: 1, temSenha: true },
  { id: 5, nome: 'Paulo Exemplo', email: 'paulo@example.com', admin: false, ativo: true, perfis: [3], criadoEm: '2026-11-05T10:25:00-03:00', ultimoAcesso: '2026-12-02T15:30:00-03:00', sessoes: 1, temSenha: true },
  { id: 6, nome: 'Rita Modelo', email: 'rita@example.com', admin: false, ativo: true, perfis: [4, 1], criadoEm: '2026-11-06T14:00:00-03:00', ultimoAcesso: '2026-12-01T09:12:00-03:00', sessoes: 0, temSenha: true },
  { id: 7, nome: 'Tiago Exemplo', email: 'tiago@example.com', admin: false, ativo: false, perfis: [1], criadoEm: '2026-11-06T14:10:00-03:00', ultimoAcesso: '2026-11-19T16:48:00-03:00', sessoes: 0, temSenha: true },
  { id: 8, nome: 'Lucas Modelo', email: 'lucas@example.com', admin: false, ativo: true, perfis: [3], criadoEm: '2026-12-01T09:12:00-03:00', ultimoAcesso: '', sessoes: 0, temSenha: false, conviteAte: '2026-12-08T09:16:00-03:00' },
];
/** Dias que o link de primeiro acesso (ou de nova senha) vale, como o DIAS_CONVITE do ERP. */
export const DIAS_CONVITE = 7;

const ORDEM_NIVEL: Array<'' | Nivel> = ['', ...NIVEIS];
/** O que o usuário pode numa tela: o maior nível entre os perfis dele (administrador pode tudo), e de quais perfis vem. */
export function permissaoDoUsuario(u: Pick<UsuarioExemplo, 'admin' | 'perfis'>, recurso: Recurso, perfis: PerfilExemplo[] = PERFIS_EXEMPLO) {
  if (u.admin) return { nivel: 'excluir' as const, de: ['Administrador'] };
  const meus = perfis.filter((p) => u.perfis.includes(p.id));
  let nivel: '' | Nivel = '';
  for (const p of meus) { const n = p.permissoes[recurso] ?? ''; if (ORDEM_NIVEL.indexOf(n) > ORDEM_NIVEL.indexOf(nivel)) nivel = n; }
  return { nivel, de: nivel ? meus.filter((p) => p.permissoes[recurso] === nivel).map((p) => p.nome) : [] };
}
/** Usuários ativos de um perfil (a contagem da consulta de perfis). */
export const usuariosAtivosDoPerfil = (id: number, usuarios: UsuarioExemplo[] = USUARIOS_EXEMPLO) => usuarios.filter((u) => u.ativo && u.perfis.includes(id)).length;

// ---------------------------------------------------------------- auditoria (o erp.historico: gravado pelo banco em cada tabela)
export type AcaoAuditoria = 'inclusao' | 'alteracao' | 'exclusao';
export const ACAO: Record<AcaoAuditoria, string> = { inclusao: 'Inclusão', alteracao: 'Alteração', exclusao: 'Exclusão' };
/** Nomes das tabelas como a equipe conhece (os do ERP do Samuel). */
export const TABELA: Record<string, string> = {
  usuario: 'Usuário', perfil: 'Perfil de acesso', perfil_permissao: 'Permissão do perfil', usuario_perfil: 'Perfil do usuário',
  pessoa: 'Cliente/Fornecedor', produto: 'Produto', produto_grupo: 'Grupo de produto', formulacao: 'Formulação',
  formulacao_item: 'Item da formulação', obra: 'Obra', empresa: 'Empresa', pedido: 'Pedido', pedido_item: 'Item do pedido',
  ordem_producao: 'Ordem de produção', ordem_producao_componente: 'Componente da OP', expedicao: 'Expedição',
  expedicao_item: 'Item da expedição', estoque_saldo: 'Saldo de estoque', estoque_movimento: 'Movimento de estoque',
};
export type RegistroAuditoria = {
  id: number; quando: string; usuario: number | null; tabela: string; registro: number | null; acao: AcaoAuditoria;
  /** Inclusão e exclusão: o registro; alteração: { campo: [antes, depois] }. */
  dados: Record<string, unknown>;
};
export const AUDITORIA_EXEMPLO: RegistroAuditoria[] = [
  { id: 1, quando: '2026-11-12T10:31:00-03:00', usuario: 3, tabela: 'pedido_item', registro: 1219, acao: 'exclusao', dados: { pedido: 1219, produto: 2002, quantidade: 2 } },
  { id: 2, quando: '2026-11-14T15:06:00-03:00', usuario: 4, tabela: 'pessoa', registro: 1240, acao: 'alteracao', dados: { ativo: [true, false] } },
  { id: 3, quando: '2026-11-18T09:47:00-03:00', usuario: 2, tabela: 'pedido', registro: 1226, acao: 'inclusao', dados: { numero: 1226, tipo: 'V', status: '01-Orçamento', cliente: 1021, vendedor: 'Ana Exemplo', data: '2026-11-18' } },
  { id: 4, quando: '2026-11-19T11:20:00-03:00', usuario: 2, tabela: 'pedido', registro: 1226, acao: 'alteracao', dados: { status: ['01-Orçamento', '02-Aberto'] } },
  { id: 5, quando: '2026-11-21T08:40:00-03:00', usuario: 1, tabela: 'usuario', registro: 7, acao: 'alteracao', dados: { ativo: [true, false] } },
  { id: 6, quando: '2026-11-25T14:02:00-03:00', usuario: 1, tabela: 'perfil_permissao', registro: 1, acao: 'inclusao', dados: { perfil: 1, recurso: 'financeiro.bancos', nivel: 'gravar' } },
  { id: 7, quando: '2026-11-25T14:03:00-03:00', usuario: 1, tabela: 'perfil', registro: 4, acao: 'alteracao', dados: { descricao: ['Consulta', 'Só consulta, sem as Configurações'] } },
  { id: 8, quando: '2026-11-27T16:12:00-03:00', usuario: 5, tabela: 'ordem_producao', registro: 519, acao: 'inclusao', dados: { numero: 519, produto: 2003, status: 'Programada', cliente: null } },
  { id: 9, quando: '2026-11-27T16:12:00-03:00', usuario: null, tabela: 'estoque_saldo', registro: 2003, acao: 'alteracao', dados: { em_producao: [8, 10] } },
  { id: 10, quando: '2026-11-28T07:58:00-03:00', usuario: 5, tabela: 'ordem_producao', registro: 515, acao: 'alteracao', dados: { status: ['Programada', 'Em Produção'] } },
  { id: 11, quando: '2026-11-29T18:22:00-03:00', usuario: 5, tabela: 'usuario', registro: 5, acao: 'alteracao', dados: { senha: [null, 'alterada'] } },
  { id: 12, quando: '2026-12-01T09:12:00-03:00', usuario: 1, tabela: 'usuario', registro: 8, acao: 'inclusao', dados: { id: 8, nome: 'Lucas Modelo', email: 'lucas@example.com', admin: false, ativo: true } },
  { id: 13, quando: '2026-12-01T09:13:00-03:00', usuario: 1, tabela: 'usuario_perfil', registro: 8, acao: 'inclusao', dados: { usuario: 8, perfil: 3 } },
  { id: 14, quando: '2026-12-01T10:05:00-03:00', usuario: 5, tabela: 'pedido', registro: 1226, acao: 'alteracao', dados: { status: ['03-Em Produção', '04-Liberado para Faturamento'], observacao: ['', 'Conferido o endereço de entrega.'] } },
  { id: 15, quando: '2026-12-02T15:24:00-03:00', usuario: 5, tabela: 'expedicao', registro: 106, acao: 'inclusao', dados: { numero: 106, pedido: 1215, situacao: 'Aberta', transportador: 1102 } },
];

export type FiltroAuditoria = { usuario: string; de: string; ate: string; acao: string; texto: string; tabela: string };
export const FILTRO_AUDITORIA: FiltroAuditoria = { usuario: '', de: '', ate: '', acao: '', texto: '', tabela: '' };
const diaSp = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
/** O filtro da Auditoria como a rota /api/erp/historico: "Acesso" o ERP não registra; "Sistema" = sem usuário. Mais novos primeiro. */
export function filtrarAuditoria(f: FiltroAuditoria, registros: RegistroAuditoria[] = AUDITORIA_EXEMPLO) {
  const texto = f.texto.trim().toLowerCase();
  return registros.filter((h) => (!f.tabela || h.tabela === f.tabela)
    && (!f.usuario || (f.usuario === 'sistema' ? h.usuario === null : h.usuario === Number(f.usuario)))
    && (!f.acao || (f.acao === 'acesso' ? false : f.acao === 'sistema' ? h.usuario === null : h.acao === f.acao))
    && (!texto || JSON.stringify(h.dados).toLowerCase().includes(texto) || (/^\d+$/.test(texto) && h.registro === Number(texto)))
    && (!f.de || diaSp(h.quando) >= f.de) && (!f.ate || diaSp(h.quando) <= f.ate))
    .sort((a, b) => b.id - a.id);
}
export const nomeUsuario = (id: number | null) => (id === null ? '' : USUARIOS_EXEMPLO.find((u) => u.id === id)?.nome ?? '');

// ---------------------------------------------------------------- importação do Elevor
/** O que a primeira importação traria, por tabela: aqui, os cadastros de exemplo (sem backup do Elevor). */
export function simulacaoImportacao() {
  const formulados = PRODUTOS_EXEMPLO.filter((p) => p.componentes?.length);
  const tabelas: Array<[string, number]> = [
    ['pessoa', PESSOAS_EXEMPLO.length],
    ['produto_grupo', GRUPOS.filter(Boolean).length],
    ['produto', PRODUTOS_EXEMPLO.length],
    ['formulacao', formulados.length],
    ['formulacao_item', formulados.reduce((s, p) => s + (p.componentes?.length ?? 0), 0)],
    ['obra', OBRAS_EXEMPLO.length],
    ['centro_custo', CENTROS_EXEMPLO.length],
    ['natureza_operacao', NATUREZAS.length],
  ];
  return tabelas.map(([tabela, n]) => ({ tabela, lidos: n, inseridos: n, atualizados: 0, ignorados: 0 }));
}
