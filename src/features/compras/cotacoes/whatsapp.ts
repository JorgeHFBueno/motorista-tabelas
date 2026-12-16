// WhatsApp das Cotações (/compras/cotacoes, aba Conversas; The Manuscript, 01_FIRESTORE/COLECOES/whatsapp-conversas.md):
// regras puras sobre o que a ponte do PC de automações grava (whatsapp-sessao, whatsapp-conversas e mensagens) e sobre a
// fila de saída (whatsapp-saida). Sem Firebase aqui: teste em tests/cotacoes-whatsapp.test.ts.

export const SESSAO = 'cotacoes';
/** A ponte grava o pulso a cada 5 minutos; passado disso com folga, o PC, o WSL ou a ponte pararam. */
export const PULSO_PARADO_MS = 15 * 60_000;
export const TEXTO_MAX = 4096;

/** Timestamp do Firestore (ou o que der para ler como milissegundos). */
type Instante = { toMillis: () => number } | null | undefined;
const ms = (v: unknown): number | null =>
  v && typeof (v as { toMillis?: unknown }).toMillis === 'function' ? (v as Exclude<Instante, null | undefined>).toMillis() : null;
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

export type Sessao = { estado: string; estadoEm: number | null; pulso: number | null; numero: string | null; nome: string | null; motor: string | null };
export type Conversa = { id: string; numero: string | null; nome: string | null; cotacao: string | null; ultimaTexto: string; ultimaDe: 'fornecedor' | 'nos'; ultimaEm: number };
export type Midia = { caminho: string; tipo: string; nome: string | null; tamanho: number };
export type Mensagem = {
  id: string; de: 'fornecedor' | 'nos'; texto: string; em: number; origem: 'celular' | 'api' | null; ack: number | null;
  midia: Midia | null; midiaErro: string | null;
};
export type EstadoSaida = 'pendente' | 'enviando' | 'enviada' | 'erro';
export type Saida = { id: string; chatId: string; texto: string; estado: EstadoSaida; criadaEm: number; erro: string | null };

export const sessaoDoDocumento = (d: Record<string, unknown>): Sessao => ({
  estado: texto(d.estado) ?? 'DESCONHECIDO', estadoEm: ms(d.estadoEm), pulso: ms(d.pulso),
  numero: texto(d.numero), nome: texto(d.nome), motor: texto(d.motor),
});

export const conversaDoDocumento = (id: string, d: Record<string, unknown>): Conversa => ({
  id, numero: texto(d.numero), nome: texto(d.nome), cotacao: texto(d.cotacao), ultimaTexto: typeof d.ultimaTexto === 'string' ? d.ultimaTexto : '',
  ultimaDe: d.ultimaDe === 'nos' ? 'nos' : 'fornecedor', ultimaEm: ms(d.ultimaEm) ?? 0,
});

export function mensagemDoDocumento(id: string, d: Record<string, unknown>): Mensagem {
  const m = d.midia as Record<string, unknown> | null | undefined;
  return {
    id, de: d.de === 'nos' ? 'nos' : 'fornecedor', texto: typeof d.texto === 'string' ? d.texto : '', em: ms(d.em) ?? 0,
    origem: d.origem === 'celular' || d.origem === 'api' ? d.origem : null,
    ack: typeof d.ack === 'number' ? d.ack : null,
    midia: m && typeof m.caminho === 'string'
      ? { caminho: m.caminho, tipo: typeof m.tipo === 'string' ? m.tipo : '', nome: texto(m.nome), tamanho: typeof m.tamanho === 'number' ? m.tamanho : 0 }
      : null,
    midiaErro: texto(d.midiaErro),
  };
}

export const saidaDoDocumento = (id: string, d: Record<string, unknown>): Saida => ({
  id, chatId: typeof d.chatId === 'string' ? d.chatId : '', texto: typeof d.texto === 'string' ? d.texto : '',
  estado: d.estado === 'enviando' || d.estado === 'enviada' || d.estado === 'erro' ? d.estado : 'pendente',
  criadaEm: ms(d.criadaEm) ?? 0, erro: texto(d.erro),
});

// ---- Datas em Brasília ----

const diaBr = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaBr = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

/** "14:05" no mesmo dia; "12/12 14:05" em outro; vazio sem data. */
export function quando(t: number | null, agora: number): string {
  if (!t) return '';
  if (diaBr(t) === diaBr(agora)) return horaBr(t);
  const d = diaBr(t);
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${horaBr(t)}`;
}

// ---- Número e nome ----

/** 5551999998888 → +55 (51) 99999-8888; outros países, só com o +. */
export function formatarNumero(numero: string | null): string {
  const d = (numero ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) {
    const local = d.slice(4);
    return `+55 (${d.slice(2, 4)}) ${local.slice(0, local.length - 4)}-${local.slice(-4)}`;
  }
  return `+${d}`;
}

export const nomeDaConversa = (c: Pick<Conversa, 'nome' | 'numero'>) => c.nome ?? (formatarNumero(c.numero) || 'Contato sem número');

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca por nome, número (só os dígitos), cotação ou última mensagem; e, se escolhida, só a cotação. Mais recente primeiro. */
export function filtrarConversas(conversas: readonly Conversa[], busca: string, cotacao: string | null): Conversa[] {
  const termo = normalizar(busca.trim());
  const digitos = busca.replace(/\D/g, '');
  return conversas
    .filter((c) => !cotacao || c.cotacao === cotacao)
    .filter((c) => !termo
      || normalizar(`${c.nome ?? ''} ${c.cotacao ?? ''} ${c.ultimaTexto}`).includes(termo)
      || (digitos.length >= 3 && (c.numero ?? '').includes(digitos)))
    .sort((a, b) => b.ultimaEm - a.ultimaEm);
}

/** As cotações citadas nas conversas, para o filtro. */
export const cotacoesCitadas = (conversas: readonly Conversa[]) =>
  [...new Set(conversas.map((c) => c.cotacao).filter((c): c is string => Boolean(c)))].sort().reverse();

// ---- Estado do número ----

export type Cor = 'success' | 'info' | 'warning' | 'error' | 'default';
export type EstadoNumero = { rotulo: string; cor: Cor; detalhe: string; conectado: boolean };

const ESTADOS: Record<string, Omit<EstadoNumero, 'conectado'>> = {
  WORKING: { rotulo: 'Conectado', cor: 'success', detalhe: 'As mensagens chegam e saem.' },
  STARTING: { rotulo: 'Conectando', cor: 'info', detalhe: 'O WAHA está abrindo a sessão do número.' },
  SCAN_QR_CODE: { rotulo: 'Aguardando o QR Code', cor: 'warning', detalhe: 'Leia o QR Code do painel do WAHA no celular do número (WhatsApp › Dispositivos conectados).' },
  PASSKEY_REQUIRED: { rotulo: 'Pedindo a chave de acesso', cor: 'warning', detalhe: 'O WhatsApp pediu a chave de acesso (passkey) do celular: tire a passkey no celular e vincule de novo.' },
  STOPPED: { rotulo: 'Parado', cor: 'warning', detalhe: 'A sessão está parada no WAHA: inicie-a pelo painel do WAHA no PC de automações.' },
  FAILED: { rotulo: 'Caiu', cor: 'error', detalhe: 'A sessão falhou: reinicie-a pelo painel do WAHA; se o celular desconectou, leia o QR Code de novo.' },
  SEM_SESSAO: { rotulo: 'Número não vinculado', cor: 'warning', detalhe: 'A sessão "cotacoes" ainda não existe no WAHA (passo 3 de tools/waha/README.md).' },
  SEM_WAHA: { rotulo: 'WAHA fora do ar', cor: 'error', detalhe: 'A ponte está ligada, mas não alcança o WAHA no PC de automações.' },
};

/** O que mostrar sobre o número: o pulso parado vale mais que o último estado gravado (ninguém o atualiza). */
export function estadoDoNumero(s: Sessao | null, agora: number): EstadoNumero {
  if (!s) return { rotulo: 'Ponte nunca conectou', cor: 'default', detalhe: 'O PC de automações ainda não gravou o estado do número.', conectado: false };
  if (!s.pulso || agora - s.pulso > PULSO_PARADO_MS) {
    return {
      rotulo: 'Sem sinal do PC', cor: 'error', conectado: false,
      detalhe: `Último sinal da ponte${s.pulso ? ` em ${quando(s.pulso, agora)}` : ''}. O PC de automações, o WSL ou a ponte pararam: as mensagens não chegam nem saem.`,
    };
  }
  const e = ESTADOS[s.estado] ?? { rotulo: s.estado, cor: 'default' as Cor, detalhe: 'Estado do WAHA sem descrição aqui.' };
  return { ...e, conectado: s.estado === 'WORKING' };
}

// ---- Mensagens ----

/** Confirmação do WhatsApp nas nossas mensagens (ack): -1 erro, 0 pendente, 1 servidor, 2 entregue, 3 lida, 4 ouvida. */
export function confirmacao(ack: number | null): { marca: string; dica: string; lida: boolean } | null {
  switch (ack) {
    case -1: return { marca: '!', dica: 'Não saiu', lida: false };
    case 0: return { marca: '🕓', dica: 'Pendente', lida: false };
    case 1: return { marca: '✓', dica: 'Enviada', lida: false };
    case 2: return { marca: '✓✓', dica: 'Entregue', lida: false };
    case 3: return { marca: '✓✓', dica: 'Lida', lida: true };
    case 4: return { marca: '✓✓', dica: 'Ouvida', lida: true };
    default: return null;
  }
}

export const tamanhoArquivo = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Valida a resposta antes de pôr na fila (as Rules pedem de 1 a 4096 caracteres). */
export function validarResposta(t: string): string | null {
  if (!t.trim()) return 'Escreva a mensagem.';
  if (t.length > TEXTO_MAX) return `A mensagem passa de ${TEXTO_MAX} caracteres.`;
  return null;
}

/** O que dizer de uma mensagem na fila (a enviada some da fila e aparece nas mensagens, gravada pela ponte). */
export function situacaoSaida(s: Saida, conectado: boolean): string {
  if (s.estado === 'erro') return `Não saiu${s.erro ? `: ${s.erro}` : ''}`;
  if (s.estado === 'enviando') return 'Enviando…';
  return conectado ? 'Na fila' : 'Na fila: sai quando o número voltar';
}
