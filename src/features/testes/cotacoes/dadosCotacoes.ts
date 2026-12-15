// /testes/cotacoes: dados fictícios das cotações (em memória; nada vem do Firestore, das Functions nem do WhatsApp). Fornecedores,
// preços e conversas são inventados. A "última compra" imita o que viria do retrato de /almoxarifado/compras (preço médio do último mês
// comprado), sem lê-lo.

export type Situacao = 'emails' | 'whatsapp' | 'negociando' | 'pronta' | 'decidida';

export const SITUACOES: Record<Situacao, { rotulo: string; cor: 'default' | 'info' | 'warning' | 'success' | 'primary' }> = {
  emails: { rotulo: 'Enviando e-mails', cor: 'default' },
  whatsapp: { rotulo: 'Aguardando WhatsApp', cor: 'info' },
  negociando: { rotulo: 'IA cotando', cor: 'warning' },
  pronta: { rotulo: 'Pronta para decidir', cor: 'success' },
  decidida: { rotulo: 'Decidida', cor: 'primary' },
};

export type Oferta = {
  id: string;
  fornecedor: string;
  cidade: string;
  contato: string;
  /** Preço por unidade da cotação, à vista. */
  precoUn: number;
  /** Preço por unidade a prazo, quando o fornecedor deu. */
  precoPrazo?: { valor: number; condicao: string };
  frete: number;
  prazoDias: number;
  validade: string;
  /** Quanto a IA confia na leitura (0 a 1); abaixo de 0,8 pede conferência. */
  confianca: number;
  conferida: boolean;
  observacao?: string;
  /** Respondeu por foto ou PDF do orçamento (a IA leu o anexo). */
  anexo?: string;
};

export type UltimaCompra = { fornecedor: string; mes: string; precoUn: number; quantidade: number };

export type Cotacao = {
  id: string;
  item: string;
  quantidade: number;
  unidade: string;
  obra: string;
  pedidoFriday: string;
  situacao: Situacao;
  abertaEm: string;
  /** Funil do robô: e-mails enviados → responderam no WhatsApp → cotaram. */
  funil: { emails: number; whatsapp: number; cotaram: number };
  ultimaCompra: UltimaCompra | null;
  ofertas: Oferta[];
  /** Fornecedor escolhido, quando a cotação foi decidida. */
  vencedora?: string;
};

let n = 0;
const of = (o: Omit<Oferta, 'id'>): Oferta => ({ id: `of-${++n}`, ...o });

export const COTACOES: Cotacao[] = [
  {
    id: 'COT-0418', item: 'Cimento CP-II-F-32 (saco 50 kg)', quantidade: 400, unidade: 'sc', obra: 'ARROIO DO TIGRE 112/2026',
    pedidoFriday: 'Cimento para fundações – Arroio do Tigre', situacao: 'pronta', abertaEm: '2026-12-08T08:10:00',
    funil: { emails: 186, whatsapp: 23, cotaram: 6 },
    ultimaCompra: { fornecedor: 'Cimentos do Vale Distribuidora', mes: 'out/2026', precoUn: 36.9, quantidade: 320 },
    ofertas: [
      of({ fornecedor: 'Depósito Serra Gaúcha', cidade: 'Lajeado - RS', contato: 'Marcos', precoUn: 35.4, precoPrazo: { valor: 36.2, condicao: '28 dias' }, frete: 380, prazoDias: 3, validade: '2026-12-12', confianca: 0.96, conferida: true }),
      of({ fornecedor: 'Cimentos do Vale Distribuidora', cidade: 'Estrela - RS', contato: 'Fernanda', precoUn: 36.9, frete: 0, prazoDias: 2, validade: '2026-12-15', confianca: 0.98, conferida: true, observacao: 'Frete grátis acima de 300 sacos' }),
      of({ fornecedor: 'MegaObra Atacado', cidade: 'Santa Cruz do Sul - RS', contato: 'Juliano', precoUn: 34.8, frete: 890, prazoDias: 5, validade: '2026-12-10', confianca: 0.91, conferida: true }),
      of({ fornecedor: 'Comercial Taquari', cidade: 'Teutônia - RS', contato: 'Rose', precoUn: 37.5, precoPrazo: { valor: 38.9, condicao: '30/60 dias' }, frete: 250, prazoDias: 4, validade: '2026-12-11', confianca: 0.88, conferida: false }),
      of({ fornecedor: 'Ferragens Boa Vista', cidade: 'Encantado - RS', contato: 'Paulo', precoUn: 36.0, frete: 420, prazoDias: 3, validade: '2026-12-09', confianca: 0.72, conferida: false, anexo: 'orcamento_1187.pdf', observacao: 'Leu do PDF; a unidade estava como "UN"' }),
      of({ fornecedor: 'Constrular Venâncio', cidade: 'Venâncio Aires - RS', contato: 'Tiago', precoUn: 38.4, frete: 300, prazoDias: 7, validade: '2026-12-18', confianca: 0.93, conferida: true }),
    ],
  },
  {
    id: 'COT-0417', item: 'Vergalhão CA-50 10,0 mm (barra 12 m)', quantidade: 250, unidade: 'br', obra: 'PM ALEGRIA 141/2026',
    pedidoFriday: 'Aço para as vigas – PM Alegria', situacao: 'negociando', abertaEm: '2026-12-08T14:30:00',
    funil: { emails: 142, whatsapp: 15, cotaram: 4 },
    ultimaCompra: { fornecedor: 'Aços Pampa', mes: 'set/2026', precoUn: 54.8, quantidade: 180 },
    ofertas: [
      of({ fornecedor: 'Aços Pampa', cidade: 'Venâncio Aires - RS', contato: 'Renato', precoUn: 57.3, frete: 0, prazoDias: 2, validade: '2026-12-13', confianca: 0.95, conferida: true }),
      of({ fornecedor: 'Metalúrgica Rio Pardo', cidade: 'Rio Pardo - RS', contato: 'Silvia', precoUn: 55.1, frete: 520, prazoDias: 4, validade: '2026-12-12', confianca: 0.9, conferida: true }),
      of({ fornecedor: 'MegaObra Atacado', cidade: 'Santa Cruz do Sul - RS', contato: 'Juliano', precoUn: 54.9, frete: 640, prazoDias: 6, validade: '2026-12-10', confianca: 0.76, conferida: false, observacao: 'Disse "54,90 a barra de 6 m?" – IA perguntou de novo' }),
      of({ fornecedor: 'Ferragens Boa Vista', cidade: 'Encantado - RS', contato: 'Paulo', precoUn: 58.0, frete: 300, prazoDias: 3, validade: '2026-12-11', confianca: 0.84, conferida: false, anexo: 'foto_orcamento.jpg' }),
    ],
  },
  {
    id: 'COT-0416', item: 'Brita 1', quantidade: 60, unidade: 'm³', obra: 'ARROIO DO TIGRE 112/2026',
    pedidoFriday: 'Brita para o concreto – Arroio do Tigre', situacao: 'pronta', abertaEm: '2026-12-05T09:00:00',
    funil: { emails: 64, whatsapp: 9, cotaram: 3 },
    ultimaCompra: { fornecedor: 'Pedreira Linha Nova', mes: 'nov/2026', precoUn: 118, quantidade: 45 },
    ofertas: [
      of({ fornecedor: 'Pedreira Linha Nova', cidade: 'Sobradinho - RS', contato: 'Edson', precoUn: 118, frete: 0, prazoDias: 1, validade: '2026-12-20', confianca: 0.97, conferida: true, observacao: 'Preço já entregue na obra' }),
      of({ fornecedor: 'Mineração Botucaraí', cidade: 'Candelária - RS', contato: 'Luana', precoUn: 104, frete: 1150, prazoDias: 2, validade: '2026-12-14', confianca: 0.94, conferida: true }),
      of({ fornecedor: 'Britas Segredo', cidade: 'Segredo - RS', contato: 'Valdir', precoUn: 112, frete: 380, prazoDias: 2, validade: '2026-12-16', confianca: 0.89, conferida: true }),
    ],
  },
  {
    id: 'COT-0415', item: 'Tela soldada Q-92 (painel 2 × 3 m)', quantidade: 80, unidade: 'pç', obra: 'PM ALEGRIA 141/2026',
    pedidoFriday: 'Tela para o piso – PM Alegria', situacao: 'whatsapp', abertaEm: '2026-12-09T07:45:00',
    funil: { emails: 97, whatsapp: 4, cotaram: 1 },
    ultimaCompra: { fornecedor: 'Aços Pampa', mes: 'ago/2026', precoUn: 89.5, quantidade: 60 },
    ofertas: [
      of({ fornecedor: 'Aços Pampa', cidade: 'Venâncio Aires - RS', contato: 'Renato', precoUn: 92.4, frete: 0, prazoDias: 3, validade: '2026-12-16', confianca: 0.93, conferida: true }),
    ],
  },
  {
    id: 'COT-0414', item: 'Disco de corte 7" (180 mm) para aço', quantidade: 200, unidade: 'un', obra: 'Almoxarifado',
    pedidoFriday: 'Reposição de discos – Almoxarifado', situacao: 'decidida', abertaEm: '2026-12-01T10:20:00',
    funil: { emails: 118, whatsapp: 14, cotaram: 5 },
    ultimaCompra: { fornecedor: 'Ferragens Boa Vista', mes: 'jul/2026', precoUn: 9.8, quantidade: 150 },
    vencedora: 'Ferramentas Gaúcha',
    ofertas: [
      of({ fornecedor: 'Ferragens Boa Vista', cidade: 'Encantado - RS', contato: 'Paulo', precoUn: 9.8, frete: 60, prazoDias: 2, validade: '2026-12-05', confianca: 0.95, conferida: true }),
      of({ fornecedor: 'Ferramentas Gaúcha', cidade: 'Lajeado - RS', contato: 'Bruna', precoUn: 8.9, frete: 45, prazoDias: 3, validade: '2026-12-06', confianca: 0.97, conferida: true }),
      of({ fornecedor: 'MegaObra Atacado', cidade: 'Santa Cruz do Sul - RS', contato: 'Juliano', precoUn: 9.2, frete: 90, prazoDias: 4, validade: '2026-12-04', confianca: 0.92, conferida: true }),
      of({ fornecedor: 'Comercial Taquari', cidade: 'Teutônia - RS', contato: 'Rose', precoUn: 10.4, frete: 0, prazoDias: 2, validade: '2026-12-07', confianca: 0.9, conferida: true }),
      of({ fornecedor: 'Industrial Abrasivos Sul', cidade: 'Caxias do Sul - RS', contato: 'Diego', precoUn: 8.7, frete: 210, prazoDias: 8, validade: '2026-12-08', confianca: 0.86, conferida: true }),
    ],
  },
  {
    id: 'COT-0419', item: 'Manta asfáltica 4 mm (rolo 10 m²)', quantidade: 35, unidade: 'rl', obra: 'ARROIO DO TIGRE 112/2026',
    pedidoFriday: 'Impermeabilização da laje – Arroio do Tigre', situacao: 'negociando', abertaEm: '2026-12-09T08:05:00',
    funil: { emails: 88, whatsapp: 6, cotaram: 2 },
    ultimaCompra: null,
    ofertas: [
      of({ fornecedor: 'Impermeabilizantes Vale', cidade: 'Lajeado - RS', contato: 'Cláudia', precoUn: 289, frete: 150, prazoDias: 5, validade: '2026-12-19', confianca: 0.9, conferida: true }),
      of({ fornecedor: 'Constrular Venâncio', cidade: 'Venâncio Aires - RS', contato: 'Tiago', precoUn: 312, frete: 0, prazoDias: 3, validade: '2026-12-17', confianca: 0.81, conferida: false }),
    ],
  },
  {
    id: 'COT-0420', item: 'Arame recozido nº 18', quantidade: 150, unidade: 'kg', obra: 'Almoxarifado',
    pedidoFriday: 'Arame para amarração – Almoxarifado', situacao: 'emails', abertaEm: '2026-12-09T10:40:00',
    funil: { emails: 74, whatsapp: 0, cotaram: 0 },
    ultimaCompra: { fornecedor: 'Ferragens Boa Vista', mes: 'out/2026', precoUn: 17.9, quantidade: 100 },
    ofertas: [],
  },
];

/** Total da oferta à vista: preço × quantidade + frete. */
export const totalOferta = (o: Oferta, quantidade: number) => o.precoUn * quantidade + o.frete;

/** Preço por unidade já com o frete rateado: o que se compara com a última compra. */
export const precoEfetivo = (o: Oferta, quantidade: number) => totalOferta(o, quantidade) / quantidade;

export type Comparacao = { variacao: number; rotulo: 'Mais barato' | 'Igual' | 'Mais caro' };

/** Diferença para a última compra; até ±1% conta como igual. */
export function comparar(precoUn: number, ultima: UltimaCompra | null): Comparacao | null {
  if (!ultima) return null;
  const variacao = precoUn / ultima.precoUn - 1;
  return { variacao, rotulo: Math.abs(variacao) <= 0.01 ? 'Igual' : variacao < 0 ? 'Mais barato' : 'Mais caro' };
}

/** Ofertas do menor total para o maior. */
export const ordenarOfertas = (c: Cotacao) => [...c.ofertas].sort((a, b) => totalOferta(a, c.quantidade) - totalOferta(b, c.quantidade));

/** Economia da melhor oferta frente a repetir a última compra (positivo = economiza). */
export function economia(c: Cotacao): number | null {
  const melhor = ordenarOfertas(c)[0];
  if (!melhor || !c.ultimaCompra) return null;
  return c.ultimaCompra.precoUn * c.quantidade - totalOferta(melhor, c.quantidade);
}

// ---- Conversas (montadas a partir da oferta; o texto do fornecedor varia para parecer gente de verdade) ----

export type Autor = 'ia' | 'fornecedor' | 'comprador' | 'sistema';
export type Mensagem = { autor: Autor; hora: string; texto: string; anexo?: string; /** Enviada pelo celular (coexistência), não pela API. */ celular?: boolean };

const r2 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function conversaDaOferta(c: Cotacao, o: Oferta, indice: number): Mensagem[] {
  const h = (min: number) => { const t = 8 * 60 + 12 + indice * 17 + min; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const informal = indice % 2 === 1;
  const m: Mensagem[] = [
    { autor: 'sistema', hora: h(0), texto: `O fornecedor chamou no WhatsApp pelo link do e-mail da ${c.id}.` },
    { autor: 'fornecedor', hora: h(0), texto: informal ? `boa tarde, recebi o email da cotação ${c.id}` : `Olá, recebemos o e-mail de cotação ${c.id}. Podemos atender.` },
    { autor: 'ia', hora: h(1), texto: `Olá, ${o.contato}! Sou o assistente de compras da Ledur (uma IA; uma pessoa do setor acompanha). A cotação é de ${c.quantidade} ${c.unidade} de ${c.item}, entrega ${c.obra === 'Almoxarifado' ? 'no almoxarifado' : `na obra ${c.obra}`}. Qual o preço por ${c.unidade}, o frete e o prazo de entrega?` },
  ];
  if (o.anexo) {
    m.push({ autor: 'fornecedor', hora: h(9), texto: informal ? 'segue o orçamento' : 'Segue nosso orçamento em anexo.', anexo: o.anexo });
    m.push({ autor: 'ia', hora: h(10), texto: `Obrigado! Li no orçamento R$ ${r2(o.precoUn)} por ${c.unidade}, frete R$ ${r2(o.frete)} e entrega em ${o.prazoDias} dias. A unidade é mesmo por ${c.unidade}?` });
    m.push({ autor: 'fornecedor', hora: h(14), texto: informal ? 'isso' : 'Correto.' });
  } else {
    const prazo = o.precoPrazo ? (informal ? `, ${r2(o.precoPrazo.valor)} em ${o.precoPrazo.condicao}` : ` à vista ou R$ ${r2(o.precoPrazo.valor)} em ${o.precoPrazo.condicao}`) : (informal ? ' a vista' : ' à vista');
    const frete = o.frete === 0 ? (informal ? 'frete por nossa conta' : 'Frete incluso') : (informal ? `frete ${r2(o.frete)}` : `Frete R$ ${r2(o.frete)}`);
    m.push({ autor: 'fornecedor', hora: h(7), texto: informal ? `sai ${r2(o.precoUn)} o ${c.unidade}${prazo}. ${frete}. entrego em ${o.prazoDias} dias` : `R$ ${r2(o.precoUn)} por ${c.unidade}${prazo}. ${frete}. Entrega em ${o.prazoDias} dias úteis.` });
    m.push({ autor: 'ia', hora: h(8), texto: `Anotado: R$ ${r2(o.precoUn)}/${c.unidade} à vista${o.precoPrazo ? ` (R$ ${r2(o.precoPrazo.valor)} em ${o.precoPrazo.condicao})` : ''}, ${o.frete === 0 ? 'frete incluso' : `frete R$ ${r2(o.frete)}`}, entrega em ${o.prazoDias} dias. Até quando vale esse preço?` });
    m.push({ autor: 'fornecedor', hora: h(12), texto: informal ? `ate ${dataCurta(o.validade)}` : `Válido até ${dataCurta(o.validade)}.` });
  }
  if (o.observacao) m.push({ autor: 'sistema', hora: h(13), texto: `Observação da IA: ${o.observacao}.` });
  m.push({ autor: 'ia', hora: h(15), texto: 'Perfeito, obrigado! Vamos comparar as propostas e o setor de Compras retorna por aqui.' });
  if (!o.conferida) m.push({ autor: 'sistema', hora: h(15), texto: 'Leitura com confiança baixa: aguardando a conferência de uma pessoa.' });
  return m;
}

// ---- Opções de API do WhatsApp (o que muda em cada uma, para os mocks da aba Conversas) ----

export type OpcaoApi = 'cloud' | 'coexistencia' | 'provedor' | 'naoOficial';

export const OPCOES_API: Record<OpcaoApi, {
  titulo: string; selo: string; seloCor: 'success' | 'info' | 'warning' | 'error';
  comoFunciona: string; enxerga: string; custo: string; riscos: string; interno: string;
}> = {
  cloud: {
    titulo: 'API oficial (Cloud API da Meta)', selo: 'Recomendada', seloCor: 'success',
    comoFunciona: 'Um número dedicado a Compras, ligado à Cloud API. Cada mensagem chega numa Function nossa (webhook) e vai para o Firestore; a IA do robô responde pela API.',
    enxerga: 'Só as conversas desse número, a partir do dia em que foi ligado. O número deixa de funcionar no celular.',
    custo: 'Como o fornecedor chama primeiro (pelo link do e-mail), as respostas dentro de 24 h são grátis. Só a mensagem que reabre a conversa depois de 24 h é cobrada (modelo aprovado).',
    riscos: 'Baixo. Exige a conta Business verificada na Meta e modelos aprovados para retomar conversas.',
    interno: 'A caixa de conversas e os filtros são nossos, dentro da cotação.',
  },
  coexistencia: {
    titulo: 'Coexistência (WhatsApp Business + API)', selo: 'Se o número já é WA Business', seloCor: 'info',
    comoFunciona: 'O mesmo número continua no app WhatsApp Business do celular e também ligado à Cloud API. O que a pessoa digita no celular também chega ao webhook.',
    enxerga: 'As conversas individuais desse número; ao ligar, dá para trazer até 6 meses de histórico (sem grupos).',
    custo: 'O app continua grátis; o que sai pela API segue a tabela da Cloud API (as mesmas regras das 24 h).',
    riscos: 'Médio. Limite de 20 mensagens por segundo; o app precisa ficar instalado (desinstalar desliga a API). IA e pessoa podem responder ao mesmo tempo.',
    interno: 'Igual à oficial, mas cada mensagem mostra se saiu da IA (API) ou do celular.',
  },
  provedor: {
    titulo: 'Provedor sobre a API oficial (BSP)', selo: 'Alternativa', seloCor: 'warning',
    comoFunciona: 'Um provedor homologado pela Meta (Twilio, 360dialog, Zenvia, Wati…) hospeda o número e entrega uma caixa de entrada pronta; ele repassa as mensagens ao nosso webhook.',
    enxerga: 'O mesmo que a oficial (ou a coexistência, se o provedor oferecer).',
    custo: 'Tarifa da Meta + mensalidade do provedor (por usuário ou por número).',
    riscos: 'Baixo na Meta; as conversas ficam também no provedor e dependemos dele.',
    interno: 'A cotação lê o que o provedor repassa; a conversa completa fica na tela dele.',
  },
  naoOficial: {
    titulo: 'Não oficial (WhatsApp Web emulado)', selo: 'Não recomendada', seloCor: 'error',
    comoFunciona: 'Bibliotecas como Evolution API, Z-API ou WPPConnect imitam o WhatsApp Web lendo o QR Code de um celular.',
    enxerga: 'Tudo do número: todas as conversas, grupos e histórico, inclusive o que não é de Compras.',
    custo: 'Barato (servidor próprio ou mensalidade baixa).',
    riscos: 'Alto. Viola os termos do WhatsApp: o número pode ser bloqueado sem aviso, e lemos conversas pessoais.',
    interno: 'Precisaria filtrar o que é cotação no meio de todas as conversas.',
  },
};

/** Conversas que não são de Compras: só aparecem na opção não oficial, que lê tudo do número. */
export const CONVERSAS_ALHEIAS = [
  { nome: 'Grupo Obra Alegria', ultima: 'Mestre: chegou a betoneira' },
  { nome: 'Contabilidade', ultima: 'Segue a guia do mês' },
  { nome: 'Pessoal – Família', ultima: 'Domingo almoço aí?' },
];

// ---- Custo do WhatsApp (simulação; tarifas da Meta para o Brasil, em US$, a conferir na tabela oficial) ----

export const TARIFA_UTILIDADE = 0.0068;
export const TARIFA_MARKETING = 0.0625;

/** Custo mensal: só as retomadas fora da janela de 24 h pagam (o fornecedor que chama primeiro abre a janela grátis). */
export function custoMensal(cotacoesMes: number, fornecedoresPorCotacao: number, retomadasPct: number, marketing: boolean) {
  const conversas = cotacoesMes * fornecedoresPorCotacao;
  const retomadas = Math.round(conversas * retomadasPct);
  return { conversas, retomadas, dolares: retomadas * (marketing ? TARIFA_MARKETING : TARIFA_UTILIDADE) };
}
