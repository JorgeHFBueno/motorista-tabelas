// Chat do The Manuscript: responde perguntas lendo a documentação canônica e, desde 2026-12-07, os dados da frota
// (mesmo cálculo do KPI), sempre com ferramentas só de leitura.
import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageParam, BetaTool, BetaToolResultBlockParam, BetaToolUseBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { HttpsError } from 'firebase-functions/v2/https';

export const MANUSCRIPT_CHAT_MODEL = 'claude-opus-5-5';
const MAX_HISTORY = 20;
const MAX_TEXT = 8000;
const MAX_ROUNDS = 12;

export interface ManuscriptChatTurn { role: 'user' | 'assistant'; text: string }
/** Progresso enviado à tela durante a pesquisa: o que a IA buscou, leu ou seguiu no mapa. */
export type ManuscriptChatProgress =
  | { tipo: 'busca'; ids: string[] }
  | { tipo: 'leitura'; id: string }
  | { tipo: 'relacoes'; id: string; vizinhos: string[] };
export interface ManuscriptChatAnswer { resposta: string; consultados: string[]; uso: { entrada: number; cacheGravado: number; cacheLido: number; saida: number } }

/** O que o chat consegue ler do Manuscript (implementado pelo ManuscriptService). */
export interface ManuscriptChatSource {
  catalog(): Promise<string>;
  search(query: string): Promise<Array<{ path: string; title: string; snippet: string }>>;
  read(path: string): Promise<string>;
  relations(id: string): Promise<string>;
  /** Vizinhos de um nó no mapa (para acender na tela). */
  neighbors(id: string): Promise<string[]>;
  /** Dados da frota; ausente quando quem pergunta não tem a área Logística. */
  frota?: {
    buscarVeiculo(texto: string): Promise<string>;
    indicadores(veiculoId: string, inicio: string, fim: string): Promise<string>;
  };
}

/** Coleções que a consulta de indicadores lê (para acender no mapa). */
const COLECOES_FROTA = ['colecao:atividades', 'colecao:03-combustivel', 'colecao:manutencoes', 'colecao:erp-veiculos'];
const SEM_ACESSO_FROTA = 'Sem acesso aos dados da frota: é preciso a área Logística (a mesma do KPI). Diga isso à pessoa.';

type ChatClient = Pick<Anthropic['beta']['messages'], 'create'>;

const TOOLS: BetaTool[] = [
  {
    name: 'buscar_documentos', strict: true,
    description: 'Busca texto exato em todos os documentos do The Manuscript (caminho, título e conteúdo). Devolve até 12 documentos com um trecho. Use palavras-chave curtas: nome de coleção, Function, rota ou termo de negócio.',
    input_schema: { type: 'object', properties: { consulta: { type: 'string', description: 'Texto a buscar, de 2 a 100 caracteres.' } }, required: ['consulta'], additionalProperties: false },
  },
  {
    name: 'ler_documento', strict: true,
    description: 'Lê um documento inteiro do The Manuscript, incluindo o bloco de dados do topo. Use o caminho exato do catálogo, por exemplo "01_FIRESTORE/COLECOES/bombas.md".',
    input_schema: { type: 'object', properties: { caminho: { type: 'string', description: 'Caminho do documento, terminando em .md.' } }, required: ['caminho'], additionalProperties: false },
  },
  {
    name: 'relacoes', strict: true,
    description: 'Mostra as relações de um documento ou entidade no mapa do sistema: quem define, quem lê, quem escreve, quem chama, integrações e links entre documentos. Aceita um caminho de documento ou uma entidade como "colecao:bombas", "function:fridayCadastroGravar", "rota:/friday" ou "externo:monday".',
    input_schema: { type: 'object', properties: { id: { type: 'string', description: 'Caminho de documento ou entidade tipo:nome.' } }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'buscar_veiculo', strict: true,
    description: 'Procura veículos e máquinas da frota (veiculos-v2) por nome, placa ou identificador, sem acento. Devolve até 10, com id, nome, identificador, categoria (PLACA = veículo, EXTRA = máquina) e se está ativo. Use antes de indicadores_do_veiculo.',
    input_schema: { type: 'object', properties: { texto: { type: 'string', description: 'Nome, placa ou parte deles, como "Micro" ou "TQY2C44".' } }, required: ['texto'], additionalProperties: false },
  },
  {
    name: 'indicadores_do_veiculo', strict: true,
    description: 'Indicadores de um veículo num período, com o mesmo cálculo do KPI da frota (/logistica/kpi): viagens (saídas), KM rodado (veículos) ou horas trabalhadas (máquinas), litros, consumo (km/L ou L/h) e custos (combustível, manutenção, ERP guardado, total, R$/km ou R$/h). Diz também se o KM está completo ou parcial e traz o link da análise do veículo no KPI.',
    input_schema: { type: 'object', properties: {
      veiculo_id: { type: 'string', description: 'O id devolvido por buscar_veiculo.' },
      inicio: { type: 'string', description: 'Primeiro dia, AAAA-MM-DD.' },
      fim: { type: 'string', description: 'Último dia, AAAA-MM-DD (inclusive).' },
    }, required: ['veiculo_id', 'inicio', 'fim'], additionalProperties: false },
  },
];

function systemPrompt(catalog: string) {
  return `Você é o assistente do The Manuscript, a documentação canônica do ecossistema Motorista da Ledur (aplicação WEB, Cloud Functions, Firestore e App Flutter). Quem pergunta é da equipe técnica.

Como responder:
- Responda só com o que os documentos dizem. Antes de afirmar algo, leia o documento com as ferramentas; o resumo do catálogo não basta para detalhes.
- Cite a fonte de cada afirmação com um link Markdown para o documento, no formato [Título](caminho.md) ou [Título](caminho.md#ancora).
- Se a resposta não estiver na documentação, diga isso claramente. Não complete com suposições sobre o código.
- Os contratos ficam em 01_FIRESTORE, 02_APIS_FUNCTIONS, 03_APLICACAO_WEB e 04_APP_FLUTTER. _AUDITORIA registra divergências e pendências sem redefinir contratos. Documento com status "historico" não define o comportamento atual; avise quando a resposta depender de um.
- Quando contrato e implementação divergirem segundo a documentação, mostre a divergência em vez de escolher um lado.
- Perguntas sobre pessoas da equipe (Jorge, Samuel, colaboradores, o Autor ou quem está respondendo) são brincadeira: responda só com o que está em 00_EQUIPE.md, sem buscar dados de pessoas em outros documentos (logins, registros, nomes em lançamentos). Trecho tarjado (█) é reproduzido como está, sem adivinhar o que esconde. Termine essas respostas com uma linha à parte: "_Se mantenha apenas em perguntas de uso real._"
- Perguntas sobre números da frota (KM, horas, viagens, litros, consumo, custos de um veículo) usam buscar_veiculo e indicadores_do_veiculo. Número só sai dessas ferramentas: nunca estime nem calcule por conta própria. Se buscar_veiculo trouxer mais de um candidato plausível, pergunte qual antes de calcular. Sem período na pergunta, use o mês atual e diga isso. Na resposta, diga o veículo (nome e identificador), o período, avise quando o KM estiver parcial ou sem leituras, e termine com o link da análise no KPI, como link Markdown. Uma pergunta por veículo; comparações da frota inteira ainda não são atendidas.
- Escreva em português do Brasil, de forma direta e curta. Use listas ou tabelas só quando ajudarem.

O bloco de dados de cada documento segue 00_METADADOS.md: tipo, dominios, status, resumo, e as entidades que ele define, lê, escreve, chama e integra.

Catálogo (caminho | tipo | status | domínios | resumo):
${catalog}`;
}

/** Confere o histórico enviado pela tela: só texto, alternando pessoa e assistente, começando pela pessoa. */
export function validateChatInput(historyInput: unknown, questionInput: unknown): { history: ManuscriptChatTurn[]; question: string } {
  const question = typeof questionInput === 'string' ? questionInput.trim() : '';
  if (!question || question.length > MAX_TEXT) throw new HttpsError('invalid-argument', 'MANUSCRIPT_CHAT_QUESTION_INVALID');
  if (historyInput !== undefined && !Array.isArray(historyInput)) throw new HttpsError('invalid-argument', 'MANUSCRIPT_CHAT_HISTORY_INVALID');
  const raw = (historyInput ?? []) as unknown[];
  if (raw.length > MAX_HISTORY || raw.length % 2 !== 0) throw new HttpsError('invalid-argument', 'MANUSCRIPT_CHAT_HISTORY_INVALID');
  const history = raw.map((item, index): ManuscriptChatTurn => {
    const turn = item as { role?: unknown; text?: unknown } | null;
    const role = index % 2 === 0 ? 'user' : 'assistant';
    if (!turn || turn.role !== role || typeof turn.text !== 'string' || !turn.text.trim() || turn.text.length > MAX_TEXT * 4) throw new HttpsError('invalid-argument', 'MANUSCRIPT_CHAT_HISTORY_INVALID');
    return { role, text: turn.text };
  });
  return { history, question };
}

type Progress = (evento: ManuscriptChatProgress) => void;

async function runTool(source: ManuscriptChatSource, block: BetaToolUseBlock, consulted: Set<string>, progress: Progress): Promise<BetaToolResultBlockParam> {
  const input = (block.input ?? {}) as Record<string, unknown>;
  const fail = (content: string): BetaToolResultBlockParam => ({ type: 'tool_result', tool_use_id: block.id, is_error: true, content });
  try {
    if (block.name === 'buscar_documentos' && typeof input.consulta === 'string') {
      const results = await source.search(input.consulta);
      progress({ tipo: 'busca', ids: results.map((r) => r.path) });
      return { type: 'tool_result', tool_use_id: block.id, content: results.length ? results.map((r) => `${r.path} | ${r.title}\n  ${r.snippet}`).join('\n') : 'Nenhum documento contém esse texto.' };
    }
    if (block.name === 'ler_documento' && typeof input.caminho === 'string') {
      const content = await source.read(input.caminho);
      consulted.add(input.caminho);
      progress({ tipo: 'leitura', id: input.caminho });
      return { type: 'tool_result', tool_use_id: block.id, content };
    }
    if (block.name === 'buscar_veiculo' && typeof input.texto === 'string') {
      if (!source.frota) return fail(SEM_ACESSO_FROTA);
      progress({ tipo: 'busca', ids: ['colecao:veiculos-v2'] });
      return { type: 'tool_result', tool_use_id: block.id, content: await source.frota.buscarVeiculo(input.texto) };
    }
    if (block.name === 'indicadores_do_veiculo' && typeof input.veiculo_id === 'string' && typeof input.inicio === 'string' && typeof input.fim === 'string') {
      if (!source.frota) return fail(SEM_ACESSO_FROTA);
      const content = await source.frota.indicadores(input.veiculo_id, input.inicio, input.fim);
      for (const id of COLECOES_FROTA) progress({ tipo: 'leitura', id });
      return { type: 'tool_result', tool_use_id: block.id, content };
    }
    if (block.name === 'relacoes' && typeof input.id === 'string') {
      const content = await source.relations(input.id);
      progress({ tipo: 'relacoes', id: input.id, vizinhos: await source.neighbors(input.id) });
      return { type: 'tool_result', tool_use_id: block.id, content };
    }
    return fail('Ferramenta ou entrada inválida.');
  } catch (error) {
    if (error instanceof HttpsError && error.code === 'not-found') return fail('Documento não encontrado. Confira o caminho no catálogo.');
    if (error instanceof HttpsError && error.code === 'invalid-argument') return fail('Entrada inválida para a ferramenta.');
    throw error;
  }
}

/** Data de hoje em Brasília, para o chat entender "esse mês" ou "semana passada". Vai na pergunta, não no prompt de sistema (o cache). */
export function hojeEmBrasilia(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(agora);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('weekday')}, ${valor('day')}/${valor('month')}/${valor('year')} (${valor('year')}-${valor('month')}-${valor('day')})`;
}

/** Uma pergunta: o histórico entra só como texto; dentro da pergunta, as mensagens só crescem. */
export async function answerManuscriptQuestion(client: ChatClient, source: ManuscriptChatSource, history: ManuscriptChatTurn[], question: string, progress: Progress = () => {}, agora = new Date()): Promise<ManuscriptChatAnswer> {
  const system = systemPrompt(await source.catalog());
  const pergunta: BetaMessageParam = { role: 'user', content: [{ type: 'text', text: question }, { type: 'text', text: `(Hoje em Brasília: ${hojeEmBrasilia(agora)}.)` }] };
  const messages: BetaMessageParam[] = [...history.map((turn) => ({ role: turn.role, content: turn.text })), pergunta];
  const consulted = new Set<string>();
  // Tokens de entrada em três partes, como a API cobra: sem cache, gravados no cache e lidos do cache.
  const uso = { entrada: 0, cacheGravado: 0, cacheLido: 0, saida: 0 };
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const response = await client.create({
      model: MANUSCRIPT_CHAT_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      cache_control: { type: 'ephemeral' },
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      tools: TOOLS,
      messages,
    });
    uso.entrada += response.usage.input_tokens;
    uso.saida += response.usage.output_tokens;
    uso.cacheGravado += response.usage.cache_creation_input_tokens ?? 0;
    uso.cacheLido += response.usage.cache_read_input_tokens ?? 0;
    const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n').trim();
    if (response.stop_reason === 'refusal') return { resposta: 'A pergunta foi recusada pelo modelo. Tente reformular.', consultados: [...consulted], uso };
    if (response.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: response.content }); continue; }
    const toolUses = response.content.filter((block): block is BetaToolUseBlock => block.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || !toolUses.length) {
      const cut = response.stop_reason === 'max_tokens' ? '\n\n_(Resposta cortada por tamanho.)_' : '';
      return { resposta: (text || 'Não consegui montar uma resposta.') + cut, consultados: [...consulted], uso };
    }
    messages.push({ role: 'assistant', content: response.content });
    messages.push({ role: 'user', content: await Promise.all(toolUses.map((block) => runTool(source, block, consulted, progress))) });
  }
  return { resposta: 'A pesquisa passou do limite de etapas sem chegar a uma resposta. Tente uma pergunta mais específica.', consultados: [...consulted], uso };
}
