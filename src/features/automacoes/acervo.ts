// Acervo da empresa (repositório privado acervo-ledur, do Samuel, em Obsidian): a nota de cada robô e a ficha de cada caso,
// abertas no GitHub (só quem tem acesso ao repositório). O acervo é a fonte do que cada robô é; a Central mostra como ele
// está. O JS do site é público: aqui só o nome das notas, nunca comando, pasta ou dado delas.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.

const REPOSITORIO = 'https://github.com/samuelnogueiraledur-ctrl/acervo-ledur';
export const ACERVO = `${REPOSITORIO}/tree/main`;

export type NotaDoAcervo = { nome: string; link: string };

function nota(pasta: string, nome: string): NotaDoAcervo {
  return { nome, link: `${REPOSITORIO}/blob/main/${[...pasta.split('/'), `${nome}.md`].map(encodeURIComponent).join('/')}` };
}
const projeto = (nome: string) => nota('01 Projetos', nome);
const sistema = (nome: string) => nota('03 Recursos/Sistemas', nome);

const PLANNIX = [projeto('Integração Plannix-ERP'), sistema('Plannix')];
/** id do robô (robos.json) → as notas dele, a principal primeiro. */
const NOTAS: Record<string, NotaDoAcervo[]> = {
  banrisul_recursos: [projeto('Pregão Online Banrisul')],
  cno: [projeto('Solicitação de CNO das obras'), projeto('Solicitação de CND das obras')],
  compras: [projeto('Preços de insumos')],
  conciliacao: [projeto('Conciliação automática')],
  conlicitacao: [projeto('Automação ConLicitação')],
  conlicitacao_verif: [projeto('Automação ConLicitação')],
  erp_sessao: [sistema('Elevor360')],
  material: [projeto('Material das obras 80-20')],
  medicoes: [projeto('Integração com o Friday')],
  notas_logistica: [projeto('Notas da logística'), sistema('CronoLog')],
  ofx_download: [projeto('Robô de OFX'), sistema('Power Automate')],
  ofx_fluxo: [projeto('Robô de OFX'), sistema('Power Automate')],
  plannix_fila: PLANNIX,
  plannix_varredura: PLANNIX,
  ponto: [projeto('Arquivos de ponto para a folha')],
  portal_compras: [projeto('Portal de Compras Públicas')],
  producao_diaria: PLANNIX,
  sieg: [sistema('SIEG'), projeto('XML fiscal')],
  sieg_sessao: [sistema('SIEG')],
  subcentro: [projeto('Subcentros de obras'), projeto('Pedidos de obras')],
};

/** As notas do robô; robô novo, ainda sem nota aqui, devolve lista vazia. */
export const notasDoRobo = (roboId: string): NotaDoAcervo[] => NOTAS[roboId] ?? [];
/** Onde as tarefas do Agendador e os comandos de todos os robôs estão descritos. */
export const NOTA_DA_MAQUINA = sistema('Máquina do robô');
/** A ficha do caderno de casos: o nome da ficha é o nome do arquivo. */
export const linkDaFicha = (nome: string) => nota('03 Recursos/Casos dos robôs', nome).link;

/** Texto do acervo para a tela: [[Nota]] e [[Nota|apelido]] do Obsidian viram só o nome. */
export const semLinksDoObsidian = (texto: string) => texto.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, n: string, apelido?: string) => apelido ?? n);
