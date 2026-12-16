import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Divider, InputAdornment, List, ListItemButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import SendRounded from '@mui/icons-material/SendRounded';
import { useAuth } from '../../../contexts/AuthContext';
import {
  PULSO_PARADO_MS, TEXTO_MAX, confirmacao, cotacoesCitadas, estadoDoNumero, filtrarConversas, formatarNumero, nomeDaConversa, quando, situacaoSaida,
  tamanhoArquivo, validarResposta, type Conversa, type Mensagem, type Midia, type Saida, type Sessao,
} from './whatsapp';
import { linkDoArquivo, ouvirConversas, ouvirFila, ouvirMensagens, ouvirSessao, responder } from './whatsappDados';

/**
 * Aba Conversas de /compras/cotacoes (2026-12-16): o WhatsApp do número das Cotações, de verdade. A ponte do PC de automações
 * (tools/waha) grava as conversas, as mensagens e o estado do número; aqui se lê e se responde (a resposta entra na fila
 * whatsapp-saida e a ponte a entrega). Só quem edita a área Compras abre.
 */
export default function ConversasWhatsapp({ cotacaoInicial }: { cotacaoInicial: string | null }) {
  const { currentUser } = useAuth();
  const [sessao, setSessao] = useState<Sessao | null | undefined>(undefined);
  const [conversas, setConversas] = useState<Conversa[] | null>(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [cotacao, setCotacao] = useState(cotacaoInicial ?? 'todas');
  const [sel, setSel] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    const falhou = (e: Error) => setErro(`Não deu para ler o WhatsApp: ${e.message}`);
    const pararSessao = ouvirSessao(setSessao, falhou);
    const pararConversas = ouvirConversas(setConversas, falhou);
    // O pulso parado só aparece se o relógio andar: confere a cada minuto.
    const relogio = window.setInterval(() => setAgora(Date.now()), 60_000);
    return () => { pararSessao(); pararConversas(); window.clearInterval(relogio); };
  }, []);

  const estado = estadoDoNumero(sessao ?? null, agora);
  const lista = useMemo(() => filtrarConversas(conversas ?? [], busca, cotacao === 'todas' ? null : cotacao), [conversas, busca, cotacao]);
  const citadas = useMemo(() => cotacoesCitadas(conversas ?? []), [conversas]);
  const atual = lista.find((c) => c.id === sel) ?? lista[0] ?? null;

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
          <Chip label={sessao === undefined ? 'Lendo…' : estado.rotulo} color={sessao === undefined ? 'default' : estado.cor} sx={{ fontWeight: 700 }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography fontWeight={700}>
              {sessao?.numero ? formatarNumero(sessao.numero) : 'Número das Cotações'}
              {sessao?.nome && <Typography component="span" color="text.secondary"> · {sessao.nome}</Typography>}
            </Typography>
            {sessao !== undefined && <Typography variant="body2" color="text.secondary">{estado.detalhe}</Typography>}
          </Box>
          {/* Com o pulso parado, a hora do último sinal já está no texto. */}
          {sessao?.pulso && agora - sessao.pulso <= PULSO_PARADO_MS && (
            <Tooltip title="A ponte do PC de automações grava um sinal a cada 5 minutos">
              <Typography variant="caption" color="text.secondary">último sinal {quando(sessao.pulso, agora)}</Typography>
            </Tooltip>
          )}
        </Stack>
      </Paper>

      {erro && <Alert severity="error" onClose={() => setErro('')}>{erro}</Alert>}

      <Paper variant="outlined" sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, height: { md: 600 }, overflow: 'hidden' }}>
        <Stack sx={{ width: { xs: '100%', md: 340 }, flexShrink: 0, borderRight: { md: 1 }, borderColor: 'divider', minHeight: 0, maxHeight: { xs: 360, md: 'none' } }}>
          <Stack spacing={1} sx={{ p: 1.5 }}>
            <TextField size="small" placeholder="Buscar nome, número, cotação ou texto" value={busca} onChange={(e) => setBusca(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }} />
            <TextField select size="small" label="Cotação" value={cotacao} onChange={(e) => setCotacao(e.target.value)}>
              <MenuItem value="todas">Todas</MenuItem>
              {cotacao !== 'todas' && !citadas.includes(cotacao) && <MenuItem value={cotacao}>{cotacao}</MenuItem>}
              {citadas.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
          </Stack>
          <Divider />
          <List disablePadding sx={{ overflowY: 'auto', flex: 1 }}>
            {conversas === null && <Stack alignItems="center" sx={{ p: 3 }}><CircularProgress size={24} /></Stack>}
            {lista.map((c) => (
              <ListItemButton key={c.id} selected={c.id === atual?.id} onClick={() => setSel(c.id)} divider sx={{ display: 'block' }}>
                <Stack direction="row" justifyContent="space-between" spacing={1}>
                  <Typography fontWeight={700} variant="body2" noWrap>{nomeDaConversa(c)}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>{quando(c.ultimaEm, agora)}</Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block" noWrap>
                  {c.ultimaDe === 'nos' ? 'Nós: ' : ''}{c.ultimaTexto}
                </Typography>
                {c.cotacao && <Chip size="small" variant="outlined" label={c.cotacao} sx={{ mt: 0.5 }} />}
              </ListItemButton>
            ))}
            {conversas !== null && lista.length === 0 && (
              <Typography color="text.secondary" sx={{ p: 2 }}>
                {conversas.length === 0 ? 'Nenhuma conversa ainda. Elas aparecem aqui quando um fornecedor chamar o número das Cotações.' : 'Nenhuma conversa com esses filtros.'}
              </Typography>
            )}
          </List>
        </Stack>

        <Stack sx={{ flex: 1, minWidth: 0, minHeight: { xs: 460, md: 0 } }}>
          {atual
            ? <ConversaAberta key={atual.id} c={atual} agora={agora} conectado={estado.conectado} uid={currentUser?.uid ?? ''} />
            : <Typography color="text.secondary" sx={{ p: 3 }}>Escolha uma conversa.</Typography>}
        </Stack>
      </Paper>
    </Stack>
  );
}

function ConversaAberta({ c, agora, conectado, uid }: { c: Conversa; agora: number; conectado: boolean; uid: string }) {
  const [mensagens, setMensagens] = useState<Mensagem[] | null>(null);
  const [fila, setFila] = useState<Saida[]>([]);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const falhou = (e: Error) => setErro(`Não deu para ler a conversa: ${e.message}`);
    const pararMensagens = ouvirMensagens(c.id, setMensagens, falhou);
    const pararFila = ouvirFila(c.id, setFila, falhou);
    return () => { pararMensagens(); pararFila(); };
  }, [c.id]);

  // Rola a caixa (não a página) até a última mensagem quando chega uma nova ou entra uma na fila.
  const total = (mensagens?.length ?? 0) + fila.length;
  useEffect(() => { if (caixa.current) caixa.current.scrollTop = caixa.current.scrollHeight; }, [total]);

  const enviar = async () => {
    const problema = validarResposta(texto);
    if (problema) { setErro(problema); return; }
    setEnviando(true);
    try {
      await responder(c.id, texto, uid);
      setTexto('');
      setErro('');
    } catch (e) {
      setErro(`A mensagem não entrou na fila: ${(e as Error).message}`);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1.25 }} flexWrap="wrap" useFlexGap>
        <Box sx={{ flex: 1, minWidth: 180 }}>
          <Typography fontWeight={700}>{nomeDaConversa(c)}</Typography>
          <Typography variant="caption" color="text.secondary">{formatarNumero(c.numero) || c.id}</Typography>
        </Box>
        {c.cotacao && <Chip size="small" variant="outlined" label={`Cotação ${c.cotacao}`} />}
      </Stack>
      <Divider />
      <div className="cot-conversa" style={{ flex: 1 }} ref={caixa}>
        {mensagens === null && <Stack alignItems="center" sx={{ p: 3 }}><CircularProgress size={24} /></Stack>}
        {mensagens?.length === 200 && <div className="cot-bolha sistema">Mostrando as 200 mensagens mais recentes.</div>}
        {mensagens?.map((m) => <Bolha key={m.id} m={m} nome={nomeDaConversa(c)} agora={agora} />)}
        {fila.map((s) => (
          <div key={s.id} className={`cot-bolha nos fila${s.estado === 'erro' ? ' erro' : ''}`}>
            <span className="cot-bolha-autor">Nós · {situacaoSaida(s, conectado)}</span>
            {s.texto}
            <span className="cot-bolha-hora">{quando(s.criadaEm, agora)}</span>
          </div>
        ))}
      </div>
      <Divider />
      {erro && <Alert severity="error" onClose={() => setErro('')} sx={{ borderRadius: 0 }}>{erro}</Alert>}
      <Stack direction="row" spacing={1} sx={{ p: 1.5 }} alignItems="flex-end">
        <TextField size="small" fullWidth multiline maxRows={5} placeholder="Responder pelo número das Cotações" value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(); } }}
          helperText={!conectado ? 'O número não está conectado: a mensagem fica na fila e sai quando ele voltar.' : texto.length > TEXTO_MAX * 0.9 ? `${texto.length} de ${TEXTO_MAX} caracteres` : undefined}
          disabled={enviando || !uid} />
        <Button variant="contained" endIcon={<SendRounded />} onClick={() => void enviar()} disabled={enviando || !texto.trim() || !uid} sx={{ mb: !conectado ? 2.75 : 0 }}>
          Enviar
        </Button>
      </Stack>
    </>
  );
}

function Bolha({ m, nome, agora }: { m: Mensagem; nome: string; agora: number }) {
  const ack = m.de === 'nos' ? confirmacao(m.ack) : null;
  return (
    <div className={`cot-bolha ${m.de}`}>
      <span className="cot-bolha-autor">
        {m.de === 'fornecedor' ? nome : `Nós${m.origem === 'celular' ? ' · pelo celular' : m.origem === 'api' ? ' · pelo sistema' : ''}`}
      </span>
      {m.midia && <Arquivo midia={m.midia} />}
      {m.midiaErro && <span className="cot-anexo"><AttachFileRounded fontSize="inherit" />Arquivo não veio: {m.midiaErro}</span>}
      {m.texto}
      <span className="cot-bolha-hora">
        {quando(m.em, agora)}
        {ack && <Tooltip title={ack.dica}><span className={`cot-ack${ack.lida ? ' lida' : ''}`}>{ack.marca}</span></Tooltip>}
      </span>
    </div>
  );
}

/** Foto, áudio, vídeo ou documento da mensagem: o link do Storage é pedido só quando a bolha aparece. */
function Arquivo({ midia }: { midia: Midia }) {
  const [url, setUrl] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    linkDoArquivo(midia.caminho).then((u) => { if (vivo) setUrl(u); }, () => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [midia.caminho]);

  const nome = midia.nome ?? midia.caminho.split('/').pop() ?? 'arquivo';
  if (falhou) return <span className="cot-anexo"><AttachFileRounded fontSize="inherit" />{nome} (não abriu)</span>;
  if (!url) return <span className="cot-anexo"><CircularProgress size={12} />{nome}</span>;
  if (midia.tipo.startsWith('image/')) return <a href={url} target="_blank" rel="noopener"><img className="cot-imagem" src={url} alt={nome} /></a>;
  if (midia.tipo.startsWith('audio/')) return <audio className="cot-audio" controls src={url} />;
  if (midia.tipo.startsWith('video/')) return <video className="cot-imagem" controls src={url} />;
  return (
    <a className="cot-anexo" href={url} target="_blank" rel="noopener">
      <AttachFileRounded fontSize="inherit" />{nome} · {tamanhoArquivo(midia.tamanho)}
    </a>
  );
}
