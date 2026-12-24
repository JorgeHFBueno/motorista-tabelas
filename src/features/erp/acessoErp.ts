import type { AuthorizationProfile } from '../../services/authorizationProfileCore';
import type { Area } from '../../services/areasWeb';
import { editaArea, temCredencial, veArea } from '../../services/credenciais';

// Quem abre e quem grava em cada tela do ERP (2026-12-23; The Manuscript, funcionarios.md e 24_ERP_IMPLANTACAO.md): cada módulo tem a
// sua área, com ver ou editar. As Rules conferem a leitura e as Functions conferem a gravação; aqui é só o que a tela mostra.
// `edita`: as áreas que gravam na tela (e que também a veem); `ve`: as que só consultam, por precisarem dela no próprio trabalho.
type Regra = { edita: Area[]; ve?: Area[]; soAdm2?: true };
const [CAD, COM, EST, PRO, FIN, CON]: Area[] = ['erp-cadastros', 'erp-comercial', 'erp-estoques', 'erp-producao', 'erp-financeiro', 'erp-contabil'];
const CADASTRO_FINANCEIRO: Regra = { edita: [CAD, FIN] };

const REGRAS: Record<string, Regra> = {
  '/erp/pessoas': { edita: [CAD], ve: [COM, FIN] },
  '/erp/produtos': { edita: [CAD], ve: [COM, EST, PRO] },
  '/erp/empresas': { edita: [CAD], ve: [FIN] },
  '/erp/obras': { edita: [CAD], ve: [COM] },
  '/erp/cad': { edita: [CAD] },
  '/erp/cad/vendedores': { edita: [CAD], ve: [COM] },
  '/erp/cad/status-pedido': { edita: [COM] },
  '/erp/cad/tabelas-preco': { edita: [COM] },
  '/erp/cad/status-producao': { edita: [PRO] },
  '/erp/cad/regras-conciliacao': { edita: [FIN] },
  '/erp/cad/regras-conciliacao-ignorar': { edita: [FIN] },
  '/erp/cad/projecoes': { edita: [FIN] },
  '/erp/plano-contas': CADASTRO_FINANCEIRO, '/erp/tipos-documento': CADASTRO_FINANCEIRO, '/erp/situacoes-titulo': CADASTRO_FINANCEIRO,
  '/erp/condicoes-pagamento': CADASTRO_FINANCEIRO, '/erp/meios-pagamento': CADASTRO_FINANCEIRO, '/erp/bandeiras-cartao': CADASTRO_FINANCEIRO,
  '/erp/centros-custo': CADASTRO_FINANCEIRO, '/erp/subcentros-custo': CADASTRO_FINANCEIRO, '/erp/historicos': CADASTRO_FINANCEIRO,
  '/erp/contas-bancarias': CADASTRO_FINANCEIRO,
  '/erp/notas': { edita: [COM], ve: [EST, FIN] },
  '/erp/notas/entregas': { edita: [COM] }, '/erp/notas/transito': { edita: [COM] },
  '/erp/notas/recebidas': { edita: [], soAdm2: true },
  '/erp/pedidos': { edita: [COM], ve: [PRO] },
  '/erp/expedicoes': { edita: [COM], ve: [PRO] },
  '/erp/comercial': { edita: [COM] },
  '/erp/estoques': { edita: [EST] },
  '/erp/estoques/kardex': { edita: [EST], ve: [PRO] },
  '/erp/estoques/relatorios/notas': { edita: [COM], ve: [EST, FIN] },
  '/erp/producoes': { edita: [PRO], ve: [COM] },
  '/erp/producao': { edita: [PRO] },
  '/erp/titulos': { edita: [FIN] }, '/erp/baixa': { edita: [FIN] }, '/erp/exclusao-baixas': { edita: [FIN] }, '/erp/bancos': { edita: [FIN] },
  '/erp/financeiro': { edita: [FIN] }, '/erp/cheques': { edita: [FIN] }, '/erp/adiantamentos': { edita: [FIN] }, '/erp/recibos': { edita: [FIN] },
  '/erp/contabilidade': { edita: [CON] },
  '/erp/conf': { edita: [], soAdm2: true },
};

/** Telas que só servem para lançar: quem só vê o módulo não entra nelas. */
const SO_LANCAMENTO = ['/erp/notas/emissao', '/erp/notas/entrada', '/erp/baixa', '/erp/exclusao-baixas', '/erp/estoques/acerto'];
const ehLancamento = (caminho: string) => SO_LANCAMENTO.includes(caminho) || /\/(novo|nova)$/.test(caminho);

const PREFIXOS = Object.keys(REGRAS).sort((a, b) => b.length - a.length);
/** A regra da tela (a do caminho mais longo que combina); null nas telas de todos: o início, os painéis e o índice de relatórios. */
export function regraDaTela(pathname: string): Regra | null {
  const caminho = pathname.split('?')[0].replace(/\/+$/, '');
  const p = PREFIXOS.find((x) => caminho === x || caminho.startsWith(`${x}/`));
  return p ? REGRAS[p] : null;
}

export type AcessoTela = { abre: boolean; grava: boolean };
export function acessoDaTela(perfil: AuthorizationProfile | null, pathname: string): AcessoTela {
  // O menu do ERP também leva a telas do painel: Usuários (área Cadastros) e o perfil da pessoa.
  if (pathname.startsWith('/cadastros')) return { abre: veArea(perfil, 'cadastros'), grava: editaArea(perfil, 'cadastros') };
  if (!pathname.startsWith('/erp')) return { abre: true, grava: true };
  const regra = regraDaTela(pathname);
  if (!regra) return { abre: veArea(perfil, 'erp'), grava: true };
  if (regra.soAdm2) { const adm2 = temCredencial(perfil); return { abre: adm2, grava: adm2 }; }
  const grava = editaArea(perfil, ...regra.edita);
  const lancamento = ehLancamento(pathname.split('?')[0].replace(/\/+$/, ''));
  return { abre: grava || (!lancamento && veArea(perfil, ...regra.edita, ...(regra.ve ?? []))), grava };
}
