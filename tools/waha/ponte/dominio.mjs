// Ponte do WhatsApp das Cotações: regras sem rede, testadas em dominio.test.mjs. O WAHA manda os eventos (message.any,
// message.ack, session.status) e a ponte grava no formato que as Rules aceitam (Manuscript whatsapp-conversas.md).

/** Só conversas com pessoas: número (@c.us) ou LID (@lid). Grupos, canais e status ficam de fora. */
export const CHAT = /^[0-9]{5,20}@(c\.us|lid)$/;
export const TAMANHO_MAXIMO_MIDIA = 32 * 1024 * 1024;

const corte = (v, max) => String(v ?? '').slice(0, max);

/** A conversa do evento: quem mandou, ou para quem nós mandamos. */
export function conversaDoEvento(p) {
  const chat = p?.fromMe === true ? p?.to : p?.from;
  return typeof chat === 'string' && CHAT.test(chat) ? chat : null;
}

/** O id da mensagem (o WAHA manda texto; alguns motores, { _serialized }). */
export function idDaMensagem(id) {
  const v = typeof id === 'string' ? id : id?._serialized;
  return typeof v === 'string' ? v : '';
}

/** Id do documento a partir do id do WhatsApp: só letras, números e _ @ . -, até 150. */
export const idDoc = (id) => String(id ?? '').replace(/[^A-Za-z0-9_@.-]/g, '_').slice(0, 150);

export const numeroDoChat = (chat) => (chat.endsWith('@c.us') ? chat.slice(0, -'@c.us'.length) : null);

/** O código da cotação que o link do e-mail põe na primeira mensagem ("COT-0418", "cot 418", "COT0418"). */
export function cotacaoNoTexto(texto) {
  const m = /\bCOT[\s-]?(\d{3,6})\b/i.exec(String(texto ?? ''));
  return m ? `COT-${m[1].padStart(4, '0')}` : null;
}

/** O nome que o contato pôs no WhatsApp, quando o motor manda (cada motor põe num lugar). */
export function nomeDoContato(p) {
  const d = p?._data ?? {};
  const nome = d.notifyName ?? d.pushName ?? d.PushName ?? d.Info?.PushName ?? null;
  return typeof nome === 'string' && nome.trim() ? nome.trim().slice(0, 120) : null;
}

/** A mensagem no formato de whatsapp-conversas/{conversa}/mensagens/{id}, sem a mídia e sem a hora de chegada. */
export function mensagemDoEvento(p) {
  const nos = p?.fromMe === true;
  return {
    id: corte(idDaMensagem(p?.id), 200),
    de: nos ? 'nos' : 'fornecedor',
    texto: corte(p?.body, 10000),
    emMs: Number.isFinite(p?.timestamp) ? Math.round(p.timestamp * 1000) : Date.now(),
    origem: nos ? (p?.source === 'api' ? 'api' : 'celular') : null,
    ack: nos && Number.isInteger(p?.ack) && p.ack >= -1 && p.ack <= 4 ? p.ack : null,
  };
}

/** A linha da lista de conversas: o começo do texto, ou "[arquivo]" quando só veio arquivo. */
export function resumo(texto, temMidia) {
  const t = String(texto ?? '').trim().replace(/\s+/g, ' ');
  return corte(t || (temMidia ? '[arquivo]' : ''), 200);
}

const EXTENSOES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf',
  'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'video/mp4': 'mp4', 'text/plain': 'txt',
  'application/msword': 'doc', 'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/** Nome do arquivo no Storage: o id da mensagem e a extensão (do tipo; senão, do nome original; senão, .bin). */
export function nomeDoArquivo(mensagemId, tipo, nomeOriginal) {
  const doTipo = EXTENSOES[String(tipo ?? '').split(';')[0].trim().toLowerCase()];
  const doNome = /\.([A-Za-z0-9]{1,8})$/.exec(String(nomeOriginal ?? ''))?.[1]?.toLowerCase();
  return `${mensagemId}.${doTipo ?? doNome ?? 'bin'}`;
}

/** Tempo "digitando…" antes de mandar: 1,5 s mais 40 ms por letra, até 8 s. */
export const tempoDigitando = (texto) => Math.min(8000, 1500 + 40 * String(texto ?? '').length);

/** O estado do número como o WAHA dá (STOPPED, SCAN_QR_CODE, WORKING, FAILED…). */
export const estadoValido = (s) => (typeof s === 'string' && /^[A-Z_]{2,40}$/.test(s) ? s : 'DESCONHECIDO');

/** O número vinculado: "5551…@c.us" ou "5551…:12@s.whatsapp.net". */
export function numeroDoMe(me) {
  const m = /^(\d{5,20})[@:]/.exec(typeof me?.id === 'string' ? me.id : '');
  return m ? m[1] : null;
}

export const nomeDoMe = (me) => (typeof me?.pushName === 'string' && me.pushName.trim() ? me.pushName.trim().slice(0, 120) : null);

/** O motor: o envelope do evento traz "GOWS"; a sessão, { engine: "GOWS" }. */
export function motorDe(engine) {
  const v = typeof engine === 'string' ? engine : engine?.engine;
  return typeof v === 'string' && /^[A-Z]{2,20}$/.test(v) ? v : null;
}
