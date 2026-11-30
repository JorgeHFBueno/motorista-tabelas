import { EMPRESAS } from '../estoques/estoquesExemplo';

// Empresas do ERP em demonstração (2026-11-30), como o cadastro "empresas" do ERP do Samuel (server/src/erp/cadastros/gerais.ts;
// CL_/CD_Empresas do Elevor): as empresas do ERP (EMPRESAS) com nome, razão social, abreviatura, tipo, ativo, setores e o banco de
// referência (a conta de Bancos/Caixa da empresa). CNPJ, inscrições, endereço e os dados fiscais ficam vazios: são de empresas
// reais e virão do Elevor (nada inventado). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export const AVISO_EMPRESAS = 'Demonstração: as empresas são as do ERP, sem CNPJ, endereço nem dados fiscais (virão do Elevor), e nada é gravado.';

export type EmpresaCadastro = {
  id: number; nome: string; razaoSocial: string; abreviatura: string; tipo: 'F' | 'J'; cnpj: string; cidade: string; ativo: boolean;
  setores: string[]; bancoReferencia: string;
};
const ABREVIATURAS: Record<number, string> = { 1: 'LEDUR', 2: 'ARTEBASE' };
const SETORES: Record<number, string[]> = { 1: ['ADMINISTRATIVO', 'FÁBRICA', 'EXPEDIÇÃO'], 2: ['ADMINISTRATIVO', 'OBRAS'] };
const BANCOS_REFERENCIA: Record<number, string> = { 1: 'CONTA MOVIMENTO 1', 2: 'CONTA MOVIMENTO 2' };
export const EMPRESAS_CADASTRO: EmpresaCadastro[] = EMPRESAS.map((e) => ({
  id: e.id, nome: e.nome, razaoSocial: e.nome, abreviatura: ABREVIATURAS[e.id] ?? '', tipo: 'J', cnpj: '', cidade: '', ativo: true,
  setores: SETORES[e.id] ?? [], bancoReferencia: BANCOS_REFERENCIA[e.id] ?? '',
}));
export const empresaCadastro = (id: string | number | undefined) => EMPRESAS_CADASTRO.find((e) => String(e.id) === String(id)) ?? null;

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Consulta (como a do ERP do Samuel): a pesquisa no nome, na razão social ou no CNPJ, o Tipo e a Situação (abre em Todos), pelo código. */
export function filtrarEmpresas(f: { texto: string; tipo: '' | 'F' | 'J'; situacao: '' | 'sim' | 'nao' }) {
  const t = semAcento(f.texto.trim());
  return EMPRESAS_CADASTRO.filter((e) => (!t || [e.nome, e.razaoSocial, e.cnpj].some((v) => semAcento(v).includes(t)))
    && (!f.tipo || e.tipo === f.tipo) && (!f.situacao || e.ativo === (f.situacao === 'sim'))).sort((a, b) => a.id - b.id);
}

/** Conferência do Gravar, como no ERP do Samuel: Tipo e Descrição (o nome curto) obrigatórios. */
export function conferirEmpresa(e: { tipo: string; nome: string }): string {
  if (e.tipo !== 'F' && e.tipo !== 'J') return 'Escolha o Tipo (Física ou Jurídica).';
  if (!e.nome.trim()) return 'Informe a Descrição.';
  return '';
}
