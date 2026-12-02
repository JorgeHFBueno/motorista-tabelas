// Plano de Ação dos Projetos e Ações Estratégicas da LEDUR (Excel "Projetos e Ações Estratégicas - LEDUR - Desdobramento 23-11",
// aba "Plano de Ação"), transcrito como está: datas em AAAA-MM-DD, "A validar" onde o Excel diz isso e null onde a célula
// está vazia. É a fonte da carga inicial de gestao-projetos (carregar.ts); fica fora de src/ para não ir ao site público.
// The Manuscript, 01_FIRESTORE/COLECOES/gestao-projetos.md.
export type ObjetivoExcel = { numero: number; titulo: string };
/** Etapa como está no Excel: responsáveis pelo primeiro nome e o Status pelo texto. */
export type EtapaExcel = { etapa: string; comoFazer: string; responsaveis: readonly string[]; inicio: string | null; prazo: string | null; status: string };
export type ProjetoExcel = { id: number; objetivo: number; nome: string; etapas: readonly EtapaExcel[] };

export const OBJETIVOS: readonly ObjetivoExcel[] = [
  { numero: 1, titulo: 'Ampliar a receita com expansão para novas praças e segmentos de mercado' },
  { numero: 2, titulo: 'Aumentar a rentabilidade por obra com gestão de custos e precificação' },
  { numero: 3, titulo: 'Expandir a presença em novas praças' },
  { numero: 4, titulo: 'Ampliar e consolidar a carteira de clientes' },
  { numero: 5, titulo: 'Ter clientes satisfeitos, fidelizados e promotores da marca' },
  { numero: 6, titulo: 'Ter processos que garantam agilidade, eficiência e controle' },
  { numero: 7, titulo: 'Ter operação comercial que proporcione maior alavancagem de vendas' },
  { numero: 8, titulo: 'Ter processos de marketing e comunicação que promovam a marca e gerem negócios' },
  { numero: 9, titulo: 'Ter infraestrutura, equipamentos, tecnologias e logística que suportem o crescimento' },
  { numero: 10, titulo: 'Fortalecer parcerias estratégicas para ampliar competitividade' },
  { numero: 11, titulo: 'Ter equipe engajada, qualificada e com competências para gestão e execução das obras' },
  { numero: 12, titulo: 'Garantir um modelo de gestão e governança que proporcione crescimento e expansão da empresa' },
];

export const PROJETOS: readonly ProjetoExcel[] = [
  {
    id: 1, objetivo: 1, nome: 'Análise e estruturação da holding',
    etapas: [
      { etapa: 'Levantar o cenário patrimonial e societário atual', comoFazer: 'Mapear empresas, bens, participações e o fluxo de recursos entre os sócios e a Ledur', responsaveis: ['Willian', 'Sérgio', 'Samuel'], inicio: '2026-11-06', prazo: '2026-11-20', status: 'Concluído' },
      { etapa: 'Avaliar modelos e impactos jurídicos e tributários', comoFazer: 'Comparar alternativas de estrutura (patrimonial, operacional ou mista) com apoio de contador e advogado, considerando a reforma tributária e a sucessão', responsaveis: ['Willian'], inicio: '2026-11-23', prazo: '2026-12-03', status: 'Em andamento' },
      { etapa: 'Definir a estrutura e o cronograma de implantação', comoFazer: 'Decidir o modelo, as etapas legais e os responsáveis, validando com Sérgio e Willian', responsaveis: ['Willian', 'Sérgio'], inicio: '2026-11-26', prazo: '2026-12-16', status: 'Não iniciado' },
      { etapa: 'Formalizar e iniciar a implantação', comoFazer: 'Encaminhar os atos societários e registrar as decisões tomadas', responsaveis: ['Willian', 'Sérgio'], inicio: '2026-12-17', prazo: '2026-12-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 2, objetivo: 1, nome: 'Plano de diversificação de segmentos de mercado',
    etapas: [
      { etapa: 'Mapear segmentos e demandas potenciais', comoFazer: 'Levantar segmentos adjacentes (industrial, logístico, agro, comercial, público) e suas demandas por pré-fabricados', responsaveis: ['Willian'], inicio: '2027-01-11', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Priorizar os segmentos', comoFazer: 'Avaliar atratividade, aderência à capacidade da Ledur e margem esperada; escolher 2 a 3 segmentos prioritários', responsaveis: ['Willian'], inicio: '2027-02-23', prazo: '2027-03-15', status: 'Não iniciado' },
      { etapa: 'Definir a proposta de valor e a abordagem por segmento', comoFazer: 'Estabelecer produtos, faixa de preço, canais de venda e metas para cada segmento', responsaveis: ['Willian'], inicio: '2027-03-16', prazo: '2027-03-31', status: 'Não iniciado' },
      { etapa: 'Executar ações-piloto e acompanhar', comoFazer: 'Prospectar o segmento prioritário, medir propostas e conversão e ajustar a abordagem', responsaveis: ['Willian'], inicio: '2027-04-01', prazo: '2027-06-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 3, objetivo: 1, nome: 'Desenvolvimento do produto laje alveolar',
    etapas: [
      { etapa: 'Avaliar a viabilidade técnica e de mercado', comoFazer: 'Estimar demanda, concorrência e requisitos técnicos e normativos do produto', responsaveis: ['Willian', 'Renato', 'Brayan'], inicio: '2027-07-01', prazo: '2027-08-16', status: 'Não iniciado' },
      { etapa: 'Levantar o investimento e definir o modelo de produção', comoFazer: 'Definir equipamentos, pista, equipe e capacidade, comparando produção própria x terceirizada, e calcular o retorno', responsaveis: ['Willian'], inicio: '2027-08-17', prazo: '2027-10-01', status: 'Não iniciado' },
      { etapa: 'Lançar e posicionar no mercado', comoFazer: 'Preparar material técnico e tabela de preços e apresentar aos clientes-alvo', responsaveis: ['Willian'], inicio: '2026-10-02', prazo: '2027-12-31', status: 'Não iniciado' },
      { etapa: 'Desenvolver o produto e realizar testes', comoFazer: 'Produzir lote piloto, realizar ensaios e ajustar o projeto', responsaveis: ['Willian', 'Renato', 'Brayan'], inicio: '2028-01-05', prazo: '2028-02-05', status: 'Não iniciado' },
    ],
  },
  {
    id: 4, objetivo: 1, nome: 'Análise de investimentos em máquinas e equipamentos',
    etapas: [
      { etapa: 'Levantar necessidades e oportunidades de investimento', comoFazer: 'Listar máquinas e equipamentos (incluindo estaca raiz) e o ganho esperado de cada um', responsaveis: ['Samuel', 'Willian'], inicio: '2026-11-30', prazo: '2026-12-11', status: 'Não iniciado' },
      { etapa: 'Cotar e estimar o valor do investimento', comoFazer: 'Obter cotações e custos de instalação, operação e manutenção', responsaveis: ['Willian'], inicio: '2026-12-14', prazo: '2027-01-15', status: 'Não iniciado' },
      { etapa: 'Analisar retorno e capacidade de financiamento', comoFazer: 'Calcular payback, retorno e impacto no caixa de cada alternativa', responsaveis: ['Samuel', 'Willian'], inicio: '2027-01-18', prazo: '2027-01-29', status: 'Não iniciado' },
      { etapa: 'Priorizar e submeter à decisão da diretoria', comoFazer: 'Apresentar o ranking de investimentos e definir o calendário de aquisição', responsaveis: ['Samuel'], inicio: '2027-02-01', prazo: '2027-02-12', status: 'Não iniciado' },
    ],
  },
  {
    id: 5, objetivo: 2, nome: 'Gestão de resultado por obra (orçado x realizado)',
    etapas: [
      { etapa: 'Definir o modelo de apuração por obra', comoFazer: 'Estabelecer centros de custo, rubricas e o orçado-base de cada obra', responsaveis: ['Samuel', 'Brayan'], inicio: '2026-11-30', prazo: '2026-12-11', status: 'Não iniciado' },
      { etapa: 'Estruturar o registro dos custos reais', comoFazer: 'Criar o fluxo de apontamento de materiais, mão de obra, equipamentos e subempreitadas por obra', responsaveis: ['Samuel'], inicio: '2026-12-14', prazo: '2026-12-22', status: 'Não iniciado' },
      { etapa: 'Montar o relatório orçado x realizado', comoFazer: 'Construir painel por obra com desvios e margem, em formato único', responsaveis: ['Samuel', 'Brayan'], inicio: '2026-12-22', prazo: '2026-01-11', status: 'Não iniciado' },
      { etapa: 'Implantar a rotina mensal de análise', comoFazer: 'Reunir gestores todo mês para tratar desvios e retroalimentar os próximos orçamentos', responsaveis: ['Samuel'], inicio: '2027-01-11', prazo: '2027-01-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 6, objetivo: 2, nome: 'Fechamento mensal e gestão financeira',
    etapas: [
      { etapa: 'Definir calendário e checklist do fechamento', comoFazer: 'Estabelecer datas, responsáveis e conciliações obrigatórias de cada mês', responsaveis: ['Samuel'], inicio: '2027-01-11', prazo: '2027-01-18', status: 'Não iniciado' },
      { etapa: 'Padronizar plano de contas e DRE gerencial', comoFazer: 'Alinhar a classificação de receitas, custos e despesas com a contabilidade', responsaveis: ['Samuel'], inicio: '2027-01-19', prazo: '2027-01-25', status: 'Não iniciado' },
      { etapa: 'Estruturar o fluxo de caixa e os indicadores financeiros', comoFazer: 'Montar fluxo projetado x realizado e acompanhar cobertura de caixa e ciclo de conversão', responsaveis: ['Samuel'], inicio: '2027-01-26', prazo: '2027-02-01', status: 'Não iniciado' },
      { etapa: 'Realizar o primeiro fechamento completo e ajustar', comoFazer: 'Rodar o ciclo inteiro, apresentar à diretoria e corrigir falhas', responsaveis: ['Samuel'], inicio: '2027-02-02', prazo: '2027-02-08', status: 'Não iniciado' },
    ],
  },
  {
    id: 7, objetivo: 2, nome: 'Programa de saving em compras',
    etapas: [
      { etapa: 'Consolidar o histórico e a linha de base de compras', comoFazer: 'Reunir preços médios históricos por categoria e fornecedor a partir do registro de compras', responsaveis: ['Samuel', 'Guilherme'], inicio: '2026-11-16', prazo: '2026-12-11', status: 'Não iniciado' },
      { etapa: 'Definir regras de cotação e preço de referência', comoFazer: 'Estabelecer nº mínimo de cotações, alçadas e preenchimento da cotação de referência independente', responsaveis: ['Samuel'], inicio: '2026-12-14', prazo: '2027-01-07', status: 'Não iniciado' },
      { etapa: 'Negociar com fornecedores e categorias críticas', comoFazer: 'Renegociar preços e condições nas categorias de maior peso no custo', responsaveis: ['Samuel', 'Guilherme'], inicio: '2027-01-08', prazo: '2027-02-03', status: 'Não iniciado' },
      { etapa: 'Apurar e acompanhar o saving mensalmente', comoFazer: 'Reportar o saving por categoria e comprador e ajustar as metas', responsaveis: ['Samuel'], inicio: '2027-02-04', prazo: '2027-03-01', status: 'Não iniciado' },
    ],
  },
  {
    id: 8, objetivo: 2, nome: 'Análise da estrutura tributária da empresa e impactos da reforma',
    etapas: [
      { etapa: 'Levantar o regime e a carga tributária atuais', comoFazer: 'Reunir apurações, regime de tributação e carga por tipo de receita (serviço, produto, obra)', responsaveis: ['Samuel', 'Planacon', 'Willian'], inicio: '2026-11-06', prazo: '2026-11-20', status: 'Em andamento' },
      { etapa: 'Simular cenários e o impacto da reforma tributária', comoFazer: 'Projetar a carga futura sobre receita, margem e preços com apoio da Planacon', responsaveis: ['Samuel'], inicio: '2026-11-23', prazo: '2026-12-03', status: 'Em andamento' },
      { etapa: 'Avaliar alternativas de enquadramento e planejamento', comoFazer: 'Comparar regimes e estruturas societárias, incluindo a holding', responsaveis: ['Samuel', 'Planacon', 'Willian'], inicio: '2026-12-04', prazo: '2026-12-16', status: 'Não iniciado' },
      { etapa: 'Definir plano de ação e adequações', comoFazer: 'Ajustar precificação, contratos e processos fiscais e validar com a diretoria', responsaveis: ['Samuel'], inicio: '2026-12-17', prazo: '2026-12-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 9, objetivo: 3, nome: 'Plano de expansão para novas praças',
    etapas: [
      { etapa: 'Mapear e priorizar as praças', comoFazer: 'Avaliar demanda, concorrência, obras previstas e distância logística de cada praça', responsaveis: ['Willian'], inicio: '2027-01-11', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Definir o modelo de atuação por praça', comoFazer: 'Escolher entre atendimento direto, representante, parcerias ou base de montagem', responsaveis: ['Willian'], inicio: '2027-02-23', prazo: '2027-04-06', status: 'Não iniciado' },
      { etapa: 'Elaborar o plano comercial e logístico', comoFazer: 'Definir metas, equipe, custos de frete e montagem e política de preços', responsaveis: ['Willian'], inicio: '2027-04-07', prazo: '2027-05-19', status: 'Não iniciado' },
      { etapa: 'Iniciar a atuação na primeira praça e avaliar', comoFazer: 'Executar o piloto, medir resultados e decidir os próximos passos', responsaveis: ['Willian'], inicio: '2027-05-20', prazo: '2027-06-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 10, objetivo: 3, nome: 'Prospecção de novos órgãos públicos',
    etapas: [
      { etapa: 'Mapear órgãos e programas com demanda', comoFazer: 'Listar prefeituras, estados e autarquias com programas de obras compatíveis com pré-fabricados', responsaveis: ['Diego', 'Willian'], inicio: '2027-01-11', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Regularizar os requisitos de habilitação', comoFazer: 'Organizar certidões, atestados técnicos e cadastros em portais de licitação', responsaveis: ['Diego'], inicio: '2027-02-23', prazo: '2027-04-06', status: 'Não iniciado' },
      { etapa: 'Estruturar o monitoramento de editais e a proposta-padrão', comoFazer: 'Definir rotina de busca de editais e modelo de proposta e documentação', responsaveis: ['Diego', 'Willian'], inicio: '2027-04-07', prazo: '2027-05-19', status: 'Não iniciado' },
      { etapa: 'Participar das primeiras licitações e acompanhar', comoFazer: 'Registrar resultados, motivos de perda e ajustar a abordagem', responsaveis: ['Diego'], inicio: '2027-05-20', prazo: '2027-06-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 11, objetivo: 4, nome: 'Mala-direta e relacionamento com a base de clientes',
    etapas: [
      { etapa: 'Organizar e segmentar a base de clientes', comoFazer: 'Criar cadastro único com segmento, histórico de obras e contato responsável', responsaveis: ['Diego', 'Renato'], inicio: '2027-01-11', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Definir conteúdo e calendário de contatos', comoFazer: 'Planejar mensagens por segmento e a periodicidade de cada ação', responsaveis: ['Diego', 'Renato'], inicio: '2027-02-23', prazo: '2027-04-06', status: 'Não iniciado' },
      { etapa: 'Executar mala-direta, e-mails e contatos', comoFazer: 'Realizar os disparos e contatos conforme o calendário', responsaveis: ['Diego'], inicio: '2027-04-07', prazo: '2027-05-19', status: 'Não iniciado' },
      { etapa: 'Medir o retorno e reativar clientes inativos', comoFazer: 'Acompanhar respostas e orçamentos gerados e retomar clientes sem compra recente', responsaveis: ['Diego'], inicio: '2027-05-20', prazo: '2027-06-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 12, objetivo: 4, nome: 'Estruturação do relacionamento e retenção de clientes',
    etapas: [
      { etapa: 'Definir a política de relacionamento por perfil de cliente', comoFazer: 'Classificar clientes (curva ABC) e definir o nível de atendimento de cada grupo', responsaveis: ['Willian', 'Diego'], inicio: '2027-01-11', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Desenhar a jornada de pós-venda e os pontos de contato', comoFazer: 'Definir contatos antes, durante e depois da obra', responsaveis: ['Willian'], inicio: '2027-02-23', prazo: '2027-04-06', status: 'Não iniciado' },
      { etapa: 'Implantar a rotina de visitas aos clientes-chave', comoFazer: 'Distribuir a carteira entre os responsáveis e registrar as visitas', responsaveis: ['Willian', 'Diego'], inicio: '2027-04-07', prazo: '2027-05-19', status: 'Não iniciado' },
      { etapa: 'Acompanhar a retenção e tratar perdas', comoFazer: 'Registrar os motivos de perda e agir sobre as causas', responsaveis: ['Willian'], inicio: '2027-05-20', prazo: '2027-06-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 13, objetivo: 5, nome: 'Pesquisa de satisfação e NPS de clientes',
    etapas: [
      { etapa: 'Definir método e questionário', comoFazer: 'Estabelecer perguntas de NPS e satisfação (0 a 10) e os momentos de aplicação, como o fim da obra', responsaveis: ['Mariana', 'Willian'], inicio: '2027-01-11', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Escolher a ferramenta e o público', comoFazer: 'Definir o canal de envio e a lista de clientes a pesquisar', responsaveis: ['Mariana'], inicio: '2027-02-23', prazo: '2027-04-06', status: 'Não iniciado' },
      { etapa: 'Aplicar a primeira rodada', comoFazer: 'Enviar a pesquisa e garantir taxa mínima de respostas', responsaveis: ['Mariana', 'Willian'], inicio: '2027-04-07', prazo: '2027-05-19', status: 'Não iniciado' },
      { etapa: 'Analisar resultados e tratar os detratores', comoFazer: 'Consolidar os resultados, retornar aos clientes e abrir plano de ação', responsaveis: ['Mariana'], inicio: '2027-05-20', prazo: '2027-06-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 14, objetivo: 6, nome: 'Medição de prazos e ciclos produtivos',
    etapas: [
      { etapa: 'Mapear as etapas do ciclo', comoFazer: 'Descrever as etapas de projeto, produção, cura, expedição, transporte e montagem', responsaveis: ['Brayan', 'Leonardo', 'Ritter'], inicio: '2026-11-24', prazo: '2027-01-04', status: 'Não iniciado' },
      { etapa: 'Definir pontos e método de apontamento', comoFazer: 'Estabelecer onde e quem registra o início e o fim de cada etapa', responsaveis: ['Brayan'], inicio: '2027-01-05', prazo: '2027-02-22', status: 'Não iniciado' },
      { etapa: 'Coletar dados e estabelecer a linha de base', comoFazer: 'Levantar tempos médios, gargalos e atrasos por etapa', responsaveis: ['Brayan', 'Leonardo', 'Ritter'], inicio: '2027-02-23', prazo: '2027-04-12', status: 'Não iniciado' },
      { etapa: 'Implantar a análise periódica e as metas de prazo', comoFazer: 'Reunir os responsáveis para tratar atrasos e definir metas por etapa', responsaveis: ['Brayan'], inicio: '2027-04-13', prazo: '2027-05-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 15, objetivo: 6, nome: 'Gestão da qualidade e redução de retrabalho',
    etapas: [
      { etapa: 'Levantar tipos, causas e custo do retrabalho', comoFazer: 'Registrar as não conformidades e estimar o custo de cada tipo', responsaveis: ['Brayan', 'Leonardo', 'Ritter'], inicio: '2027-04-05', prazo: '2027-05-04', status: 'Não iniciado' },
      { etapa: 'Definir padrões e pontos de inspeção', comoFazer: 'Criar checklists de inspeção por etapa do processo', responsaveis: ['Brayan'], inicio: '2027-05-05', prazo: '2027-06-02', status: 'Não iniciado' },
      { etapa: 'Implantar o registro e a tratativa de não conformidades', comoFazer: 'Aplicar análise de causa raiz e plano de ação para as recorrentes', responsaveis: ['Brayan', 'Leonardo', 'Ritter'], inicio: '2027-06-03', prazo: '2027-07-02', status: 'Não iniciado' },
      { etapa: 'Acompanhar indicadores e consolidar melhorias', comoFazer: 'Medir o retrabalho e padronizar as soluções que funcionaram', responsaveis: ['Brayan'], inicio: '2027-07-05', prazo: '2027-07-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 16, objetivo: 6, nome: 'Organização e padronização dos processos',
    etapas: [
      { etapa: 'Mapear e priorizar os processos críticos', comoFazer: 'Escolher os processos de maior impacto (comercial, orçamento, compras, produção, montagem, financeiro)', responsaveis: ['Samuel', 'Brayan', 'Gabriela'], inicio: '2027-03-01', prazo: '2027-05-14', status: 'Não iniciado' },
      { etapa: 'Desenhar e padronizar fluxos e responsabilidades', comoFazer: 'Elaborar fluxos e procedimentos operacionais com os responsáveis de cada área', responsaveis: ['Samuel'], inicio: '2027-05-17', prazo: '2027-07-30', status: 'Não iniciado' },
      { etapa: 'Documentar e treinar as equipes', comoFazer: 'Publicar os procedimentos e treinar, incluindo o processo de integração de novos colaboradores', responsaveis: ['Samuel', 'Brayan', 'Gabriela'], inicio: '2027-08-02', prazo: '2027-10-15', status: 'Não iniciado' },
      { etapa: 'Implantar, auditar e revisar', comoFazer: 'Verificar a aplicação dos procedimentos e revisar periodicamente', responsaveis: ['Samuel'], inicio: '2027-10-18', prazo: '2027-12-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 17, objetivo: 7, nome: 'Ampliação das vendas',
    etapas: [
      { etapa: 'Diagnosticar o funil e os resultados comerciais atuais', comoFazer: 'Levantar origem das oportunidades, taxa de conversão e ticket médio', responsaveis: ['Willian'], inicio: '2026-11-16', prazo: '2026-12-31', status: 'Não iniciado' },
      { etapa: 'Definir metas e plano comercial', comoFazer: 'Estabelecer metas por segmento, praça e carteira de contas-alvo', responsaveis: ['Willian'], inicio: '2027-01-04', prazo: '2027-02-12', status: 'Não iniciado' },
      { etapa: 'Implantar a rotina de gestão comercial', comoFazer: 'Registrar o funil em ferramenta única e realizar reuniões comerciais e visitas planejadas', responsaveis: ['Willian'], inicio: '2027-02-15', prazo: '2027-03-31', status: 'Não iniciado' },
      { etapa: 'Acompanhar resultados e ajustar o plano', comoFazer: 'Revisar metas e ações a cada mês conforme o desempenho', responsaveis: ['Willian'], inicio: '2027-04-01', prazo: '2027-05-15', status: 'Não iniciado' },
    ],
  },
  {
    id: 18, objetivo: 7, nome: 'Estruturação da área de orçamentos',
    etapas: [
      { etapa: 'Mapear o processo atual de orçamento', comoFazer: 'Descrever fluxo, tempos, responsáveis e pontos de retrabalho', responsaveis: ['Mariana', 'Willian'], inicio: '2026-11-11', prazo: '2026-12-16', status: 'Concluído' },
      { etapa: 'Padronizar o modelo de orçamento e a base de custos', comoFazer: 'Definir composição de custos, margens mínimas e alçadas de aprovação', responsaveis: ['Mariana'], inicio: '2026-12-17', prazo: '2027-01-20', status: 'Concluído' },
      { etapa: 'Definir prazos de resposta e o fluxo com o comercial', comoFazer: 'Estabelecer prazo máximo por tipo de orçamento e o fluxo de pedidos', responsaveis: ['Mariana', 'Willian'], inicio: '2027-01-21', prazo: '2027-02-24', status: 'Concluído' },
      { etapa: 'Implantar e acompanhar', comoFazer: 'Medir tempo de resposta, conversão e aderência do orçado ao realizado', responsaveis: ['Mariana'], inicio: '2027-02-25', prazo: '2027-03-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 19, objetivo: 8, nome: 'Finalizar livro institucional',
    etapas: [
      { etapa: 'Fechar o conteúdo e aprovar textos e imagens', comoFazer: 'Consolidar o material e validar com Willian', responsaveis: ['Renato', 'Willian'], inicio: null, prazo: '2026-11-30', status: 'Em andamento' },
      { etapa: 'Finalizar o projeto gráfico e a revisão', comoFazer: 'Concluir diagramação, revisão de texto e checagem de imagens', responsaveis: ['Renato'], inicio: '2026-11-30', prazo: '2026-12-04', status: 'Não iniciado' },
      { etapa: 'Aprovar a versão final e enviar para produção', comoFazer: 'Obter a aprovação final e encaminhar à gráfica e à versão digital', responsaveis: ['Renato', 'Willian'], inicio: '2026-12-06', prazo: '2026-12-18', status: 'Não iniciado' },
      { etapa: 'Definir a distribuição e o uso do livro', comoFazer: 'Estabelecer os clientes e ocasiões de entrega e disponibilizar a versão digital', responsaveis: ['Renato'], inicio: '2027-01-01', prazo: '2027-01-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 20, objetivo: 8, nome: 'Plano de comunicação e relacionamento com o mercado',
    etapas: [
      { etapa: 'Consolidar o diagnóstico de posicionamento e públicos', comoFazer: 'Reunir as análises de mercado e definir os públicos prioritários', responsaveis: ['Renato', 'Willian'], inicio: '2027-01-11', prazo: '2027-01-29', status: 'Não iniciado' },
      { etapa: 'Definir mensagens, canais e calendário', comoFazer: 'Escolher canais (site, redes, eventos, mala-direta) e planejar o calendário anual', responsaveis: ['Renato'], inicio: '2027-02-01', prazo: '2027-02-19', status: 'Não iniciado' },
      { etapa: 'Produzir os materiais e estruturar a presença digital', comoFazer: 'Criar peças, apresentações e conteúdos conforme o plano', responsaveis: ['Renato', 'Willian'], inicio: '2027-02-22', prazo: '2027-03-11', status: 'Não iniciado' },
      { etapa: 'Executar o plano e medir resultados', comoFazer: 'Acompanhar alcance, oportunidades geradas e retorno de cada canal', responsaveis: ['Renato'], inicio: '2027-03-12', prazo: '2027-03-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 21, objetivo: 9, nome: 'Estudo para ampliação da capacidade produtiva',
    etapas: [
      { etapa: 'Levantar a capacidade instalada e a utilização atual', comoFazer: 'Calcular a capacidade em m³ e a ocupação por linha e turno', responsaveis: ['Brayan', 'Leonardo', 'Ritter', 'Willian'], inicio: '2027-01-11', prazo: '2027-02-02', status: 'Não iniciado' },
      { etapa: 'Projetar a demanda e identificar os gargalos', comoFazer: 'Simular cenários de crescimento ligados aos projetos 2, 3 e 9', responsaveis: ['Brayan'], inicio: '2027-02-03', prazo: '2027-02-25', status: 'Não iniciado' },
      { etapa: 'Simular alternativas e investimentos', comoFazer: 'Comparar turno extra, layout, equipamentos e terceirização com custo e retorno', responsaveis: ['Brayan', 'Leonardo', 'Ritter', 'Willian'], inicio: '2027-02-26', prazo: '2027-03-19', status: 'Não iniciado' },
      { etapa: 'Consolidar o estudo e a recomendação', comoFazer: 'Apresentar conclusões e proposta de decisão à diretoria', responsaveis: ['Brayan'], inicio: '2027-03-22', prazo: '2027-04-11', status: 'Não iniciado' },
    ],
  },
  {
    id: 22, objetivo: 9, nome: 'Estudo para ampliação da capacidade de montagem',
    etapas: [
      { etapa: 'Levantar a capacidade atual de montagem', comoFazer: 'Mapear equipes, equipamentos e produtividade por obra', responsaveis: ['Brayan', 'Leonardo', 'Ritter', 'Willian'], inicio: '2027-04-11', prazo: '2027-05-04', status: 'Não iniciado' },
      { etapa: 'Projetar a demanda de montagem', comoFazer: 'Estimar a necessidade de montagem conforme a carteira e as novas praças', responsaveis: ['Brayan'], inicio: '2027-05-05', prazo: '2027-05-27', status: 'Não iniciado' },
      { etapa: 'Simular alternativas', comoFazer: 'Comparar equipes próprias x terceirizadas, equipamentos e turnos com custo e retorno', responsaveis: ['Brayan', 'Leonardo', 'Ritter', 'Willian'], inicio: '2027-05-28', prazo: '2027-06-18', status: 'Não iniciado' },
      { etapa: 'Consolidar o estudo e a recomendação', comoFazer: 'Apresentar conclusões e proposta de decisão à diretoria', responsaveis: ['Brayan'], inicio: '2027-06-21', prazo: '2027-07-11', status: 'Não iniciado' },
    ],
  },
  {
    id: 23, objetivo: 9, nome: 'Estudo para ampliação da capacidade logística',
    etapas: [
      { etapa: 'Levantar frota, rotas e custos logísticos atuais', comoFazer: 'Mapear veículos, viagens, custo por m³ e ocupação', responsaveis: ['Mateus', 'Willian', 'Brayan'], inicio: '2027-01-11', prazo: '2027-02-02', status: 'Em andamento' },
      { etapa: 'Projetar a demanda logística por praça', comoFazer: 'Estimar volumes e distâncias conforme carteira e novas praças', responsaveis: ['Mateus'], inicio: '2027-02-03', prazo: '2027-02-25', status: 'Não iniciado' },
      { etapa: 'Simular alternativas', comoFazer: 'Comparar frota própria x terceirizada, bases de apoio e janelas de entrega', responsaveis: ['Mateus', 'Willian', 'Brayan'], inicio: '2027-02-26', prazo: '2027-03-19', status: 'Não iniciado' },
      { etapa: 'Consolidar o estudo e a recomendação', comoFazer: 'Apresentar conclusões e proposta de decisão à diretoria', responsaveis: ['Mateus'], inicio: '2027-03-22', prazo: '2027-04-11', status: 'Não iniciado' },
    ],
  },
  {
    id: 24, objetivo: 9, nome: 'Implantar app de acompanhamento de obras',
    etapas: [
      { etapa: 'Definir requisitos e informações a acompanhar', comoFazer: 'Especificar avanço físico, apontamentos, fotos e ocorrências', responsaveis: ['Jorge', 'Brayan', 'Samuel'], inicio: '2026-11-23', prazo: '2026-11-23', status: 'Concluído' },
      { etapa: 'Configurar a ferramenta e cadastrar obras e usuários', comoFazer: 'Parametrizar o aplicativo e carregar as obras em andamento', responsaveis: ['Jorge'], inicio: '2026-11-23', prazo: '2026-11-30', status: 'Em andamento' },
      { etapa: 'Treinar as equipes e rodar o piloto', comoFazer: 'Capacitar usuários e testar em obras selecionadas', responsaveis: ['Jorge', 'Brayan', 'Samuel'], inicio: '2026-11-30', prazo: '2026-12-04', status: 'Não iniciado' },
      { etapa: 'Implantar nas obras e consolidar o uso', comoFazer: 'Estender às demais obras e definir rotina de consulta pela gestão', responsaveis: ['Jorge'], inicio: '2026-12-07', prazo: '2026-12-23', status: 'Não iniciado' },
    ],
  },
  {
    id: 25, objetivo: 10, nome: 'Programa de parcerias estratégicas',
    etapas: [
      { etapa: 'Mapear tipos de parceiros e necessidades', comoFazer: 'Listar projetistas, construtoras, fornecedores, arquitetos e instituições que gerem vantagem competitiva', responsaveis: ['Willian'], inicio: '2027-04-05', prazo: '2027-05-04', status: 'Não iniciado' },
      { etapa: 'Priorizar e abordar os parceiros-alvo', comoFazer: 'Definir a lista prioritária e conduzir as primeiras conversas', responsaveis: ['Willian'], inicio: '2027-05-05', prazo: '2027-06-02', status: 'Não iniciado' },
      { etapa: 'Formalizar acordos e regras de parceria', comoFazer: 'Estabelecer escopo, contrapartidas e responsáveis', responsaveis: ['Willian'], inicio: '2027-06-03', prazo: '2027-07-02', status: 'Não iniciado' },
      { etapa: 'Acompanhar resultados e manter a relação', comoFazer: 'Revisar periodicamente os resultados e renovar ou encerrar acordos', responsaveis: ['Willian'], inicio: '2027-07-05', prazo: '2027-07-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 26, objetivo: 11, nome: 'Pesquisa de clima e plano de engajamento',
    etapas: [
      { etapa: 'Definir método e questionário', comoFazer: 'Estabelecer dimensões da pesquisa, anonimato e comunicação aos colaboradores', responsaveis: ['Paola', 'Willian'], inicio: '2027-01-11', prazo: '2027-02-05', status: 'Não iniciado' },
      { etapa: 'Aplicar a pesquisa e consolidar os resultados', comoFazer: 'Coletar respostas, garantir participação e consolidar por área', responsaveis: ['Paola'], inicio: '2027-02-08', prazo: '2027-03-05', status: 'Não iniciado' },
      { etapa: 'Devolver os resultados às lideranças e equipes', comoFazer: 'Apresentar resultados e priorizar os pontos de melhoria', responsaveis: ['Paola', 'Willian'], inicio: '2027-03-08', prazo: '2027-04-02', status: 'Não iniciado' },
      { etapa: 'Elaborar e executar o plano de engajamento', comoFazer: 'Definir ações, responsáveis e prazos e acompanhar a execução', responsaveis: ['Paola'], inicio: '2027-04-05', prazo: '2027-04-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 27, objetivo: 11, nome: 'Programa estruturado de treinamento e desenvolvimento',
    etapas: [
      { etapa: 'Levantar necessidades de capacitação por função', comoFazer: 'Mapear lacunas técnicas, de gestão e de segurança por cargo', responsaveis: ['Paola', 'Willian'], inicio: '2027-01-11', prazo: '2027-02-05', status: 'Não iniciado' },
      { etapa: 'Montar o programa e o calendário', comoFazer: 'Definir trilhas, carga horária e instrutores internos e externos', responsaveis: ['Paola'], inicio: '2027-02-08', prazo: '2027-03-05', status: 'Não iniciado' },
      { etapa: 'Executar os treinamentos e registrar as horas', comoFazer: 'Realizar as turmas e registrar presença e horas por colaborador', responsaveis: ['Paola', 'Willian'], inicio: '2027-03-08', prazo: '2027-04-02', status: 'Não iniciado' },
      { etapa: 'Avaliar a eficácia e ajustar', comoFazer: 'Medir resultados dos treinamentos e revisar o programa', responsaveis: ['Paola'], inicio: '2027-04-05', prazo: '2027-04-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 28, objetivo: 11, nome: 'Gestão de horas extras e turnover',
    etapas: [
      { etapa: 'Levantar horas extras e turnover', comoFazer: 'Apurar por área e função e identificar as principais causas', responsaveis: ['Paola', 'Willian'], inicio: '2026-11-23', prazo: '2026-12-04', status: 'Não iniciado' },
      { etapa: 'Definir limites e regras de aprovação', comoFazer: 'Estabelecer teto e fluxo de autorização de horas extras', responsaveis: ['Paola'], inicio: '2026-12-07', prazo: '2026-12-24', status: 'Não iniciado' },
      { etapa: 'Implantar o acompanhamento mensal e as entrevistas de desligamento', comoFazer: 'Reportar os números à diretoria e registrar motivos de saída', responsaveis: ['Paola', 'Willian'], inicio: '2026-12-25', prazo: '2027-01-12', status: 'Não iniciado' },
      { etapa: 'Tratar as causas e atuar na retenção', comoFazer: 'Definir ações para as áreas críticas e acompanhar o efeito', responsaveis: ['Paola'], inicio: '2027-01-13', prazo: '2027-01-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 29, objetivo: 11, nome: 'Plano de cargos e salários e avaliação de desempenho',
    etapas: [
      { etapa: 'Levantar os cargos e as descrições', comoFazer: 'Mapear cargos e atribuições, alinhados ao novo organograma', responsaveis: ['Paola', 'Willian'], inicio: 'A validar', prazo: 'A validar', status: 'Concluído' },
      { etapa: 'Pesquisar referências salariais e definir faixas e níveis', comoFazer: 'Comparar com o mercado regional e estruturar a escala salarial', responsaveis: ['Paola'], inicio: 'A validar', prazo: 'A validar', status: 'Concluído' },
      { etapa: 'Desenhar os critérios da avaliação de desempenho', comoFazer: 'Definir competências, metas, periodicidade e fluxo de avaliação', responsaveis: ['Paola', 'Willian'], inicio: 'A validar', prazo: 'A validar', status: 'Em andamento' },
      { etapa: 'Validar com a diretoria e implantar', comoFazer: 'Apresentar, ajustar e comunicar o plano aos colaboradores', responsaveis: ['Paola'], inicio: 'A validar', prazo: '2026-12-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 30, objetivo: 11, nome: 'PPLR',
    etapas: [
      { etapa: 'Definir regras e metas do programa', comoFazer: 'Vincular as metas aos indicadores do planejamento estratégico e ao que a legislação exige', responsaveis: ['Samuel', 'Willian'], inicio: '2027-05-03', prazo: '2027-06-02', status: 'Não iniciado' },
      { etapa: 'Elaborar o regulamento e a política de pagamento', comoFazer: 'Documentar critérios de elegibilidade, apuração e cálculo', responsaveis: ['Samuel'], inicio: '2027-06-03', prazo: '2027-07-02', status: 'Não iniciado' },
      { etapa: 'Negociar e formalizar o acordo', comoFazer: 'Constituir a comissão de empregados e firmar o acordo com o sindicato', responsaveis: ['Samuel', 'Willian'], inicio: '2027-07-05', prazo: '2027-07-30', status: 'Não iniciado' },
      { etapa: 'Comunicar e iniciar o acompanhamento', comoFazer: 'Apresentar aos colaboradores e acompanhar as metas ao longo do ciclo', responsaveis: ['Samuel'], inicio: '2027-08-02', prazo: '2027-08-30', status: 'Não iniciado' },
    ],
  },
  {
    id: 31, objetivo: 12, nome: 'Implantação da nova estrutura organizacional',
    etapas: [
      { etapa: 'Validar o organograma proposto com a direção', comoFazer: 'Revisar os níveis de Conselho, Diretoria e gerências e confirmar a estrutura', responsaveis: ['Willian', 'Sérgio'], inicio: '2026-11-09', prazo: '2026-11-30', status: 'Em andamento' },
      { etapa: 'Definir papéis, responsabilidades e alçadas', comoFazer: 'Descrever atribuições e decisões de cada posição', responsaveis: ['Willian', 'Paola'], inicio: '2026-11-30', prazo: '2026-12-18', status: 'Não iniciado' },
      { etapa: 'Comunicar à equipe e formalizar as nomeações', comoFazer: 'Apresentar a nova estrutura e ajustar posições e reporte', responsaveis: ['Willian', 'Sérgio'], inicio: '2026-12-18', prazo: '2026-12-21', status: 'Não iniciado' },
      { etapa: 'Implantar e acompanhar nos primeiros 90 dias', comoFazer: 'Verificar o funcionamento, ajustar sobreposições e tratar dúvidas', responsaveis: ['Willian'], inicio: '2027-01-04', prazo: '2027-01-11', status: 'Não iniciado' },
    ],
  },
  {
    id: 32, objetivo: 12, nome: 'Modelo de governança e reuniões de gestão',
    etapas: [
      { etapa: 'Definir instâncias e papéis de governança', comoFazer: 'Estabelecer o papel do Conselho, da Diretoria e das reuniões de gestão', responsaveis: ['Willian', 'Sérgio'], inicio: '2026-11-09', prazo: '2026-11-30', status: 'Em andamento' },
      { etapa: 'Definir pauta, periodicidade e materiais', comoFazer: 'Padronizar a pauta e o uso dos indicadores nas reuniões', responsaveis: ['Willian'], inicio: '2026-11-30', prazo: '2026-12-04', status: 'Não iniciado' },
      { etapa: 'Elaborar o calendário anual e as regras de funcionamento', comoFazer: 'Formalizar calendário, atas e fluxo de decisões', responsaveis: ['Willian', 'Sérgio'], inicio: '2026-12-07', prazo: '2026-12-18', status: 'Não iniciado' },
      { etapa: 'Realizar as primeiras reuniões e ajustar', comoFazer: 'Rodar o primeiro ciclo e corrigir o formato', responsaveis: ['Willian'], inicio: '2026-12-21', prazo: '2026-12-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 33, objetivo: 12, nome: 'Monitoramento do Planejamento Estratégico',
    etapas: [
      { etapa: 'Definir o modelo de monitoramento', comoFazer: 'Montar painel de indicadores e de status dos projetos, com responsáveis e rotina', responsaveis: ['Willian', 'Samuel'], inicio: '2027-01-11', prazo: '2027-04-09', status: 'Não iniciado' },
      { etapa: 'Estruturar a atualização mensal', comoFazer: 'Organizar a coleta dos indicadores e o status dos projetos', responsaveis: ['Willian'], inicio: '2027-04-12', prazo: '2027-07-07', status: 'Não iniciado' },
      { etapa: 'Realizar as reuniões estratégicas de acompanhamento', comoFazer: 'Conduzir reuniões periódicas para revisar resultados e aprendizados', responsaveis: ['Willian', 'Samuel'], inicio: '2027-07-08', prazo: '2027-10-04', status: 'Não iniciado' },
      { etapa: 'Revisar metas e o plano do ciclo seguinte', comoFazer: 'Atualizar indicadores, metas e projetos para o próximo ano', responsaveis: ['Willian'], inicio: '2027-10-05', prazo: '2027-12-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 34, objetivo: 12, nome: 'Plano de sucessão',
    etapas: [
      { etapa: 'Mapear posições-chave e riscos de sucessão', comoFazer: 'Identificar as posições críticas e o impacto de sua falta', responsaveis: ['Willian', 'Paola'], inicio: '2027-07-01', prazo: '2027-08-16', status: 'Não iniciado' },
      { etapa: 'Identificar sucessores potenciais e as lacunas', comoFazer: 'Avaliar candidatos internos e externos e os gaps de cada um', responsaveis: ['Willian'], inicio: '2027-08-17', prazo: '2027-10-01', status: 'Não iniciado' },
      { etapa: 'Elaborar o plano de desenvolvimento e transição', comoFazer: 'Definir ações, prazos e responsáveis para preparar os sucessores', responsaveis: ['Willian', 'Paola'], inicio: '2027-10-04', prazo: '2027-11-15', status: 'Não iniciado' },
      { etapa: 'Formalizar o plano e definir a revisão periódica', comoFazer: 'Validar com o Conselho e estabelecer revisão anual', responsaveis: ['Willian'], inicio: '2027-11-16', prazo: '2027-12-31', status: 'Não iniciado' },
    ],
  },
  {
    id: 35, objetivo: 12, nome: 'Programa de certificações',
    etapas: [
      { etapa: 'Levantar as certificações relevantes', comoFazer: 'Avaliar certificações possíveis (como GPTW, ISO 9001 e Selo de Excelência ABCIC) e a exigência de clientes e órgãos públicos', responsaveis: ['Willian', 'Brayan'], inicio: '2027-03-01', prazo: '2027-05-14', status: 'Não iniciado' },
      { etapa: 'Priorizar e definir o plano de certificação', comoFazer: 'Fazer o diagnóstico de lacunas e definir custo, prazo e responsáveis', responsaveis: ['Willian'], inicio: '2027-05-17', prazo: '2027-07-30', status: 'Não iniciado' },
      { etapa: 'Adequar processos e documentação', comoFazer: 'Aplicar os padrões exigidos, aproveitando os projetos 15 e 16', responsaveis: ['Willian', 'Brayan'], inicio: '2027-08-02', prazo: '2027-10-15', status: 'Não iniciado' },
      { etapa: 'Realizar a auditoria e obter a certificação', comoFazer: 'Preparar a equipe, passar pela auditoria e tratar apontamentos', responsaveis: ['Willian'], inicio: '2027-10-18', prazo: '2027-12-31', status: 'Não iniciado' },
    ],
  },
];
