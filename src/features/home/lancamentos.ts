// Lançamentos (2026-12-08): funcionalidades que mudam o jeito de trabalhar e merecem um tutorial. Escritos à mão aqui,
// no mesmo commit da funcionalidade, e publicados junto com ela. Aparecem fixos no topo das Novidades com "Como usar" e,
// uma vez, como destaque no topo da Home. As correções e melhorias continuam vindo dos commits (novidadesCore.ts).
// Regras puras; teste em tests/home-novidades.test.ts. O JS do site é público: nada de dado sensível nos textos.
import type { Area } from '../../services/areasWeb';
import { claroEscuro } from '../../theme/cores';

// Laranja da Ledur (o do aviso do tema): marca os lançamentos, nas Novidades e no destaque.
export const COR_LANCAMENTO = claroEscuro('#E79A25', '#F0AE45');

export type PassoTutorial = { titulo: string; texto: string };

export type Lancamento = {
  id: string; // fixo: é o que fica marcado como visto
  data: string; // AAAA-MM-DD da publicação
  titulo: string;
  resumo: string; // uma frase, para a lista e o destaque
  areas: Area[]; // vazio = todos que usam a WEB
  // Só para quem edita uma das áreas (2026-12-17): na Compras, o "ver" só abre os Pedidos e não pode usar as Cotações.
  soQuemEdita?: true;
  rota?: string; // tela que o botão do fim do tutorial abre
  passos: PassoTutorial[]; // 2 a 4 passos curtos
  // Começo do resumo do commit da funcionalidade nas Novidades automáticas: ele sai da lista, para não aparecer duas vezes.
  commit?: string;
};

// O mais novo primeiro.
export const LANCAMENTOS: Lancamento[] = [
  {
    id: 'checklist-impresso',
    data: '2026-12-21',
    titulo: 'Imprimir o checklist',
    resumo: 'O checklist concluído agora tem o botão Imprimir: uma folha A4 com os dados, as avarias em destaque, todos os itens e as assinaturas, e as fotos das avarias se quiser.',
    areas: ['mecanica'],
    rota: '/mecanica/checklists',
    commit: 'Checklist impresso',
    passos: [
      { titulo: 'Abrir o checklist', texto: 'Em Mecânica › Registros › Checklists, clique no checklist que quer imprimir.' },
      { titulo: 'Imprimir', texto: 'Clique em Imprimir, ao lado dos totais. A folha abre numa janela própria, já com a impressão: veículo, motorista, obra, avarias no topo, os itens com OK, AV e N/A e as assinaturas.' },
      { titulo: 'Fotos das avarias', texto: 'Se o checklist tem fotos de avarias, marque "Com as fotos das avarias" antes de imprimir para sair uma segunda página com elas.' },
    ],
  },
  {
    id: 'mecanica-codigo-analise',
    data: '2026-12-21',
    titulo: 'Código das tarefas e Análise Rápida da Mecânica',
    resumo: 'Cada tarefa do Cronograma Mecânica ganha um código MEC (mês, ano e ordem), a tarefa feita fica travada e a nova aba Análise Rápida mostra o mês em gráficos.',
    areas: ['mecanica'],
    rota: '/mecanica/cronograma?aba=analise',
    commit: 'Cronograma Mecânica: código MEC',
    passos: [
      { titulo: 'Código MEC', texto: 'Toda tarefa tem um código como MEC-122601: mês 12, ano 26, a 1ª do mês. Ele aparece na Lista (com ordem pelo título da coluna), na tarefa, no calendário e nas Programadas do mecânico; a busca também acha pelo código.' },
      { titulo: 'Tarefa travada', texto: 'Depois de Feito, a tarefa não muda mais nenhum campo nem pode ser excluída. Começada pelo mecânico, o veículo não pode mais ser trocado.' },
      { titulo: 'Análise Rápida', texto: 'A nova aba mostra as manutenções do mês das setas: quantas abertas e feitas, Fábrica x Terceirizado e Preventivas x Corretivas.' },
    ],
  },
  {
    id: 'checklist-avarias',
    data: '2026-12-17',
    titulo: 'Avaria do checklist vira pedido de compra e manutenção agendada',
    resumo: 'Ao concluir um checklist com avaria, o mecânico abre o pedido da peça e agenda a manutenção, já preenchidos.',
    areas: ['mecanica', 'compras'],
    rota: '/motorista/checklist/historico',
    commit: 'Avarias do checklist',
    passos: [
      { titulo: 'No fim do checklist', texto: 'Com alguma avaria, o app Motorista pergunta "O que fazer com as avarias?". Para cada uma: Abrir pedido de compra (se precisa de peça) e/ou Agendar manutenção (para arrumar). Dá para fazer depois, no Histórico do checklist.' },
      { titulo: 'Pedido quase pronto', texto: 'Vem com o veículo, a descrição da avaria e as fotos. Confira o nome da peça e envie. Esses pedidos não contam no limite de 3 em andamento. Precisa da área Compras (ver).' },
      { titulo: 'Agendar manutenção', texto: 'Escolha a data (hoje ou um dia futuro) e onde: Fábrica ou Terceirizado. A manutenção fica com você no Cronograma Mecânica, como Aguardando peças quando já tem pedido. Precisa editar a área Mecânica.' },
      { titulo: 'Revisão agora é Manutenção', texto: 'No app Motorista, o botão Revisão passou a se chamar Manutenção, como no app do celular.' },
    ],
  },
  {
    id: 'busca-de-paginas',
    data: '2026-12-17',
    titulo: 'Busca de páginas',
    resumo: 'Ache qualquer tela pelo nome ou pelo que ela faz, na Home ou no menu lateral.',
    areas: [],
    commit: 'Busca de páginas',
    passos: [
      { titulo: 'Na Home', texto: 'Escreva no campo à esquerda do cabeçalho o nome da tela ou o que ela faz, como "diesel" ou "fornecedor". Acentos e maiúsculas não importam, e só aparecem as telas que você pode abrir.' },
      { titulo: 'Abrir', texto: 'Clique no resultado, ou tecle Enter para abrir o primeiro. Esc limpa a busca.' },
      { titulo: 'Nas outras telas', texto: 'O menu lateral (o botão de menu no canto do cabeçalho) tem a mesma busca, no topo.' },
    ],
  },
  {
    id: 'mecanica-lista-rapida',
    data: '2026-12-17',
    titulo: 'Lista Rápida da Mecânica',
    resumo: 'Em Registros, a aba Lista Rápida mostra que veículos e máquinas tiveram checklist ou manutenção nos últimos dias ou meses, com um check, e imprime a lista.',
    areas: ['mecanica'],
    rota: '/mecanica/lista-rapida',
    commit: 'Lista Rápida',
    passos: [
      { titulo: 'Filtros', texto: 'Escolha Veículos, Máquinas ou Todos, se quer ver Checklists ou Manutenções e o período: os últimos tantos dias ou meses.' },
      { titulo: 'O check', texto: 'Cada veículo ou máquina ativo da frota aparece numa linha; o check marca quem teve checklist (ou manutenção) no período. O título diz exatamente o que a lista mostra.' },
      { titulo: 'Imprimir', texto: 'O botão Imprimir abre a lista numa página limpa, com o título e o período, pronta para levar à oficina.' },
    ],
  },
  {
    id: 'mecanica-menu-cronograma',
    data: '2026-12-17',
    titulo: 'Cronograma Mecânica',
    resumo: 'A Mecânica ganha o Cronograma, com as tarefas da oficina (as do quadro TAREFAS do Friday vieram junto) e as manutenções do app; as saídas e chegadas viram Viagens, e Registros junta Checklists e Manutenções.',
    areas: ['mecanica'],
    rota: '/mecanica/cronograma',
    commit: 'Cronograma Mecânica',
    passos: [
      { titulo: 'Menu novo', texto: 'Em Mecânica, as saídas e chegadas agora ficam em Viagens (a mesma tela de antes). Registros junta os Checklists e as Manutenções (antes Revisões): troque entre eles pelas abas no topo.' },
      { titulo: 'Tarefas', texto: 'Em Nova tarefa, escolha o veículo, diga o que fazer e marque categoria, prioridade, status e mecânico nos botões; a data é opcional. As tarefas do Friday já estão aqui.' },
      { titulo: 'No app', texto: 'A tarefa com veículo aparece para o mecânico em Manutenção › Programadas; ao tocar Começar, a manutenção abre com o veículo e o motivo, e a tarefa fica Em manutenção até ele fechar. A manutenção aberta direto no app entra como não programada.' },
      { titulo: 'Abas', texto: 'A Lista mostra as abertas, das críticas e mais antigas primeiro; marque Feitos para ver as feitas do mês e clique no título de uma coluna para ordenar. Há também Por veículo, Por status e Calendário.' },
    ],
  },
  {
    id: 'cotacoes-whatsapp',
    data: '2026-12-16',
    titulo: 'WhatsApp das Cotações',
    resumo: 'As conversas do número de WhatsApp das Cotações com os fornecedores chegam à WEB, e dá para responder por ela.',
    areas: ['compras'],
    soQuemEdita: true,
    rota: '/compras/cotacoes',
    commit: 'WhatsApp das Cotações',
    passos: [
      { titulo: 'Abrir as conversas', texto: 'Em Compras › Cotações, a aba Conversas lista quem chamou o número das Cotações, da mais recente para a mais antiga. Busque pelo nome, número, cotação (COT-…) ou texto.' },
      { titulo: 'Estado do número', texto: 'O selo no topo diz se o número está Conectado. Sem sinal do PC quer dizer que o PC de automações parou: avise o responsável, porque nada chega nem sai.' },
      { titulo: 'Responder', texto: 'Escreva embaixo da conversa e tecle Enter (Shift+Enter quebra a linha). A mensagem aparece Na fila e sai pelo número das Cotações em instantes. Se não sair, a bolha fica vermelha com o motivo.' },
      { titulo: 'Fotos e arquivos', texto: 'Fotos, áudios e PDFs que o fornecedor manda aparecem na conversa; clique para abrir. A aba Propostas ainda é de teste.' },
    ],
  },
  {
    id: 'checklist-assinatura-depois',
    data: '2026-12-16',
    titulo: 'Assinatura do motorista depois',
    resumo: 'O checklist concluído com o motorista ausente pode receber a assinatura dele até 48 horas depois, pelo histórico.',
    areas: [],
    rota: '/motorista/checklist/historico',
    commit: 'Assinatura depois',
    passos: [
      { titulo: 'Achar o checklist', texto: 'No app Motorista, em Checklist › Histórico, os checklists concluídos com Motorista ausente mostram o motivo e, por 48 horas depois da conclusão, o botão Colher assinatura com o prazo.' },
      { titulo: 'Colher a assinatura', texto: 'Toque em Colher assinatura, gire o celular e peça para o motorista assinar no quadro branco. Toque em Concluir. Precisa de internet.' },
      { titulo: 'O motivo continua', texto: 'O checklist passa a ter a assinatura, mas guarda o motivo da ausência e quando foi assinado, para se saber por que demorou. Depois de assinado, não muda mais.' },
    ],
  },
  {
    id: 'checklist-obra-saida',
    data: '2026-12-16',
    titulo: 'Obra no checklist de Saída',
    resumo: 'No checklist de Saída, o mecânico informa para qual obra o veículo vai, como já fazia no app.',
    areas: [],
    rota: '/motorista/checklist',
    commit: 'Obra no checklist',
    passos: [
      { titulo: 'Escolher a obra', texto: 'No app Motorista, em Checklist, escolha Saída: abaixo aparece Obra (opcional). Busque por nome, sigla ou local e toque na obra da lista.' },
      { titulo: 'Trocar ou tirar', texto: 'Na página Dados do checklist dá para trocar ou apagar a obra. Na Chegada não há obra: trocar para Chegada tira a que estava escolhida.' },
      { titulo: 'Onde ver', texto: 'A obra aparece no histórico do Checklist, no Meu histórico e, na WEB, em Mecânica › Checklists (coluna Obra e no detalhe).' },
    ],
  },
  {
    id: 'avisos-silenciar-pagina',
    data: '2026-12-15',
    titulo: 'Silenciar uma página nos Avisos',
    resumo: 'Pare de ser interrompido pelos avisos de uma página (o Friday inteiro ou uma tela) sem perder os outros.',
    areas: [],
    commit: 'Silenciar página',
    passos: [
      { titulo: 'Silenciar', texto: 'No sino, clique com o botão direito num aviso (no celular, toque e segure) e escolha Silenciar. Um aviso do Friday silencia o Friday inteiro; nas outras áreas, só a tela de onde ele veio, como o Cronograma Logístico.' },
      { titulo: 'O que muda', texto: 'Os avisos dessa página continuam chegando ao sino, em amarelo e com o sino riscado: o número vermelho conta as outras páginas e um número amarelo conta as silenciadas. Eles só não aparecem mais como notificação no computador ou no celular.' },
      { titulo: 'Reativar', texto: 'Clique com o botão direito num aviso silenciado e escolha Reativar, ou abra o ⋯ do painel de Avisos: em Páginas silenciadas estão todas, cada uma com Reativar.' },
    ],
  },
  {
    id: 'escritorio-controle',
    data: '2026-12-14',
    titulo: 'Controle do escritório',
    resumo: 'Aluguel, água, luz, telefone e alimentação dos mestres em cada obra, num calendário com os vencimentos.',
    areas: ['escritorio'],
    rota: '/escritorio/controle',
    commit: 'Controle do escritório',
    passos: [
      { titulo: 'Lançar', texto: 'Em Escritório › Controle, toque em Novo lançamento (ou no + do dia escolhido). Escolha o tipo, a obra e o mestre, e preencha valor e vencimento. Nada é obrigatório.' },
      { titulo: 'Repetir', texto: 'Em Repetir por, escolha Mês ou Semana e quantas vezes (0 = um só). Cada repetição vira um lançamento próprio: dá para ajustar o valor da luz de um mês sem mexer nos outros.' },
      { titulo: 'Pagar', texto: 'No calendário, toque no dia: a lista abre ao lado. O círculo pergunta se foi pago no Caixa ou no Banco, e o lançamento fica riscado. Tocou errado? Toque de novo. Em cima da lista, Todos | Caixa | Banco mostra a soma do dia.' },
      { titulo: 'Acompanhar', texto: 'Perto de vencer mostra os vencidos e os próximos. Por obra, Por mestre e Por tipo somam o mês, o ano ou tudo; toque numa linha para ver os lançamentos.' },
    ],
  },
  {
    id: 'almoxarifado-manutencao-externa',
    data: '2026-12-14',
    titulo: 'Manutenção externa no almoxarifado',
    resumo: 'Acompanhe o item que vai para a oficina: envio, orçamento, devolução ou descarte.',
    areas: ['almoxarifado'],
    rota: '/almoxarifado/manutencoes',
    commit: 'Manutenção externa no almoxarifado',
    passos: [
      { titulo: 'Registrar', texto: 'Em Almoxarifado › Manutenções, toque em Nova manutenção e escolha Externa (oficina). Preencha o item, o problema e quem trouxe. Ele fica em Aguardando envio.' },
      { titulo: 'Enviar', texto: 'Quando o item for para a oficina, abra a linha dele, toque em Enviar, escreva a oficina e salve. O orçamento pode entrar depois; a tela mostra quanto ele é do preço de um novo.' },
      { titulo: 'Devolvido ou Descartar', texto: 'Na volta, toque em Devolvido e escreva as peças trocadas. Se não valer a pena consertar, toque em Descartar e escreva o motivo. Clicou errado? Voltar etapa desfaz.' },
      { titulo: 'Achar', texto: 'Filtre por internas ou externas, pelo status e pela oficina. O conserto feito aqui dentro continua como antes, em Interna.' },
    ],
  },
  {
    id: 'almoxarifado-movimentacao',
    data: '2026-12-11',
    titulo: 'Movimentação do almoxarifado',
    resumo: 'Registre quem entra no almoxarifado, quando sai e o motivo da visita.',
    areas: ['almoxarifado'],
    rota: '/almoxarifado/movimentacao',
    commit: 'Movimentação do almoxarifado',
    passos: [
      { titulo: 'Entrou', texto: 'Em Almoxarifado › Movimentação, ache a pessoa na lista (a busca é pelo nome) e toque em Entrou. A hora fica registrada na hora.' },
      { titulo: 'Saiu', texto: 'Quem está lá dentro sobe para o topo da lista, com o botão Saiu. Toque nele, escreva o motivo da visita e registre a saída.' },
      { titulo: 'Registros', texto: 'Ao lado, os registros do dia: "Fulano entrou no almoxarifado às 08:05 11/12, saiu às 08:20 11/12. O motivo foi …", com o tempo que ficou. Troque a data para ver outros dias.' },
    ],
  },
  {
    id: 'usar-maquina',
    data: '2026-12-09',
    titulo: 'Usar máquina',
    resumo: 'O operador registra no celular o uso de uma máquina (horímetro, obra e motivo) e o fecha com Parar e o horímetro final.',
    areas: [],
    commit: 'Usar máquina',
    passos: [
      { titulo: 'Começar o uso', texto: 'No app Motorista, toque em Usar máquina. Escolha a máquina, digite o horímetro do painel (sem casas decimais), a obra e o motivo, e toque em Começar uso.' },
      { titulo: 'Parar ao terminar', texto: 'Ao terminar, toque em Parar e digite o horímetro final. Até parar, a máquina fica Em uso no nome de quem começou.' },
      { titulo: 'Uma máquina em uso por vez', texto: 'Se a máquina já estiver em uso, o app mostra quem está usando e oferece parar aquele uso antes de começar outro.' },
      { titulo: 'Onde ver', texto: 'Na WEB, em Mecânica › Registros, o filtro Usos de máquina mostra cada uso com o horímetro do início e do fim. Também aparece no detalhe da máquina e no Meu histórico do operador.' },
    ],
  },
  {
    id: 'marcacao-quem-ve',
    data: '2026-12-09',
    titulo: 'Tarefas da página e quem vê',
    resumo: 'Veja as tarefas da página em que você está e escolha, ao marcar, quem mais pode ver: todos da página ou algumas áreas.',
    areas: [],
    commit: 'Tarefas da página e quem vê',
    passos: [
      { titulo: 'Tarefas da página', texto: 'No sino, ao lado de "Marcar alguém nesta página", o botão "Tarefas da página" lista as tarefas desta tela que você vê. Clique numa para abrir a conversa.' },
      { titulo: 'Escolha quem vê', texto: 'Ao marcar, em "Quem vê": Apenas marcados, Todos com acesso à página ou quem tem acesso à página e uma das áreas que você escolher (ex.: Logística).' },
      { titulo: 'Quem vê pode responder', texto: 'Quem vê a tarefa pela área a acha em Tarefas da página e pode responder; ao responder, entra na conversa. O aviso vai só para os marcados.' },
      { titulo: 'Seus avisos em cada tarefa', texto: 'No alto da conversa, escolha "Todas as notificações" ou "Somente quando marcado". Marcar com @ quem já está na conversa manda o aviso a essa pessoa.' },
    ],
  },
  {
    id: 'marcacao-conversa-updog',
    data: '2026-12-08',
    titulo: 'Conversa na marcação e app UpDog',
    resumo: 'A marcação virou tarefa com conversa: responda, marque mais gente e, quando estiver feito, quem marcou conclui.',
    areas: [],
    commit: 'Conversa na marcação e app UpDog',
    passos: [
      { titulo: 'Abra a marcação pelo aviso', texto: 'Ao clicar no aviso de uma marcação, a página abre com a conversa ao lado: o recado e as respostas de todos.' },
      { titulo: 'Responda e marque mais gente', texto: 'Escreva na caixa de baixo e clique em Enviar (ou Ctrl+Enter). O @ marca mais pessoas: elas entram na conversa e recebem o aviso.' },
      { titulo: 'Quem marcou conclui', texto: 'Quando estiver feito, quem iniciou clica em Concluir. A conversa fecha e todos são avisados.' },
      { titulo: 'UpDog na lateral da tela', texto: 'O app UpDog mostra as suas tarefas e conversas fixadas no canto da tela, com a mesma conta da WEB. Peça a instalação ao TI.' },
    ],
  },
  {
    id: 'marcacao-por-pagina',
    data: '2026-12-08',
    titulo: 'Marcação por página',
    resumo: 'Marque uma pessoa na tela em que você está: ela recebe o aviso e abre a mesma página.',
    areas: [],
    commit: 'Marcação por página',
    passos: [
      { titulo: 'Abra a tela que quer mostrar', texto: 'Vá até a página do assunto (um título, uma obra, um cadastro…) e clique no sino, no alto à direita.' },
      { titulo: 'Marcar alguém nesta página', texto: 'No topo do painel de Avisos, clique em "Marcar alguém nesta página". Escolha as pessoas, diga o campo se quiser (ex.: Preço de venda) e escreva o recado.' },
      { titulo: 'A pessoa recebe e abre a página', texto: 'Quem foi marcado recebe no sino e no celular. O aviso abre exatamente a página em que você estava.' },
      { titulo: 'Piloto de 15 dias', texto: 'Use no lugar do print no WhatsApp. Ao fim do piloto, vemos quanto foi usado e se a marcação fica.' },
    ],
  },
];

// Os lançamentos que a pessoa vê: os de todos e os de alguma área que ela vê (ou edita, nos soQuemEdita).
export const lancamentosPara = (lista: Lancamento[], ve: (area: Area) => boolean, edita: (area: Area) => boolean = ve) =>
  lista.filter((l) => !l.areas.length || l.areas.some(l.soQuemEdita ? edita : ve));

// Tira das Novidades automáticas o commit de cada lançamento (o lançamento já aparece no topo).
export const semCommitsDeLancamentos = <T extends { texto: string }>(novidades: T[], lancamentos: Lancamento[]) =>
  novidades.filter((n) => !lancamentos.some((l) => l.commit && n.texto.startsWith(l.commit)));

// Lançamentos já vistos (tutorial aberto ou destaque dispensado): neste navegador. Sem localStorage, tudo conta como não
// visto, e o destaque volta a aparecer na próxima visita.
const CHAVE_VISTOS = 'ledur:lancamentos-vistos';
export const EVENTO_VISTOS = 'ledur:lancamentos-vistos';
export function lerVistos(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_VISTOS) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}
export function marcarVisto(id: string): string[] {
  const vistos = lerVistos();
  if (vistos.includes(id)) return vistos;
  const novos = [...vistos, id];
  try { localStorage.setItem(CHAVE_VISTOS, JSON.stringify(novos)); } catch { /* só nesta visita */ }
  // O destaque da Home escuta, para sumir também quando o tutorial é aberto pelas Novidades.
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_VISTOS));
  return novos;
}

const DIA = 86_400_000;
// Destaque na Home: o lançamento mais novo ainda não visto, publicado há no máximo 30 dias (quem chega depois não é
// interrompido por lançamento velho; ele continua nas Novidades).
export function lancamentoEmDestaque(lista: Lancamento[], vistos: string[], hoje = new Date()): Lancamento | null {
  return lista.find((l) => !vistos.includes(l.id) && hoje.getTime() - Date.parse(`${l.data}T12:00:00`) <= 30 * DIA) ?? null;
}
