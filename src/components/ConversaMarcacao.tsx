import { useEffect, useRef, useState } from 'react';
import {
  Alert, Autocomplete, Avatar, Box, Button, Chip, CircularProgress, Drawer, IconButton, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { AtSign, BellRing, CheckCircle2, Lock, MapPin, Send, Users, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { concluirTarefa, mudarNotificacao, observarMensagens, observarTarefa, pessoasMarcaveis, responderNaTarefa, type PessoaMarcavel } from '../services/marcacoes';
import { MAX_PARA, MAX_TEXTO, notificacaoDe, podeConcluir, type Marcacao, type MensagemDaTarefa, type Notificacao } from '../services/marcacoesCore';
import { AREAS } from '../services/areasWeb';
import { tempoRelativo } from '../services/avisosCore';

// Conversa da tarefa (marcação versão 2, UpDog, 2026-12-08): abre ao lado da página quando a pessoa chega por um aviso
// de marcação (?marcacao=<id>). Mostra o recado e as respostas em tempo real (escuta só enquanto está aberta), deixa
// responder e marcar mais gente (marcacaoResponder) e, para quem iniciou, concluir (marcacaoConcluir). Concluída, a
// conversa fica só para leitura. Quem vê a tarefa pela área (2026-12-09) também responde e, ao responder, entra na
// conversa. Cada participante escolhe receber o aviso de toda resposta ou só quando é marcado; marcar quem já está na
// conversa manda o aviso para ele. Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.

type Props = { id: string; uid: string; onFechar: () => void };

const mensagemDeErro = (e: unknown, padrao: string) => {
  const msg = e instanceof Error ? e.message : '';
  return msg && !/^internal$/i.test(msg) ? msg : padrao;
};
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';
const rotuloDaArea = (a: string) => AREAS.find((x) => x.chave === a)?.rotulo ?? a;
const quemVe = (m: Marcacao) =>
  m.visibilidade === 'todos' ? 'Todos com acesso à página'
    : m.visibilidade === 'areas' ? `Áreas: ${m.areas.map(rotuloDaArea).join(', ')}`
      : 'Só os marcados';
const hora = (d: Date | null) => (d ? `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '');

export default function ConversaMarcacao({ id, uid, onFechar }: Props) {
  const navigate = useNavigate();
  const local = useLocation();
  const [tarefa, setTarefa] = useState<Marcacao | null | undefined>(undefined);
  const [mensagens, setMensagens] = useState<MensagemDaTarefa[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [marcar, setMarcar] = useState<PessoaMarcavel[]>([]);
  const [mostrarMarcar, setMostrarMarcar] = useState(false);
  const [pessoas, setPessoas] = useState<PessoaMarcavel[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTarefa(undefined); setMensagens([]); setErro(null); setTexto(''); setMarcar([]); setMostrarMarcar(false);
    const falhou = (e: Error) => { console.warn('[marcacao] conversa indisponível', e); setErro('Não foi possível abrir esta tarefa.'); setTarefa(null); };
    const pararTarefa = observarTarefa(id, setTarefa, falhou);
    const pararMensagens = observarMensagens(id, setMensagens, falhou);
    return () => { pararTarefa(); pararMensagens(); };
  }, [id]);

  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }); }, [mensagens.length]);

  useEffect(() => {
    if (!mostrarMarcar || pessoas) return;
    pessoasMarcaveis().then(setPessoas, (e) => { console.warn('[marcacao] pessoas indisponíveis', e); setPessoas([]); });
  }, [mostrarMarcar, pessoas]);

  const aberta = tarefa?.situacao === 'aberta';
  const podeEnviar = aberta && texto.trim() !== '' && !enviando;
  const enviar = async () => {
    if (!podeEnviar) return;
    setEnviando(true); setErro(null);
    try {
      await responderNaTarefa(id, texto.trim(), marcar.map(p => p.uid));
      setTexto(''); setMarcar([]); setMostrarMarcar(false);
    } catch (e) {
      console.warn('[marcacao] resposta não gravada', e);
      setErro(mensagemDeErro(e, 'Não foi possível enviar. Tente de novo.'));
    } finally {
      setEnviando(false);
    }
  };
  const concluir = async () => {
    if (!tarefa || !podeConcluir(tarefa, uid) || enviando) return;
    if (!window.confirm('Concluir a tarefa? A conversa fecha e todos são avisados.')) return;
    setEnviando(true); setErro(null);
    try {
      await concluirTarefa(id);
    } catch (e) {
      console.warn('[marcacao] não concluída', e);
      setErro(mensagemDeErro(e, 'Não foi possível concluir. Tente de novo.'));
    } finally {
      setEnviando(false);
    }
  };
  const participo = Boolean(tarefa?.participantes.includes(uid));
  const notificacao: Notificacao = tarefa ? notificacaoDe(tarefa, uid) : 'todas';
  const mudarAvisos = (valor: Notificacao | null) => {
    if (!valor || valor === notificacao) return;
    mudarNotificacao(id, uid, valor).catch((e) => { console.warn('[marcacao] escolha de aviso não gravada', e); setErro('Não foi possível mudar os avisos.'); });
  };
  const naPagina = tarefa ? `${local.pathname}${local.search}` === tarefa.rota : true;

  return (
    <Drawer anchor="right" open onClose={onFechar} slotProps={{ paper: { sx: { width: 420, maxWidth: '100vw', display: 'flex', flexDirection: 'column' } } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, px: 2, pt: 1.75, pb: 1.25, borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h3" sx={{ fontSize: 18, fontWeight: 600, lineHeight: 1.3 }}>{tarefa?.titulo ?? 'Tarefa'}</Typography>
          {tarefa && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.5, color: 'text.secondary', fontSize: 13, flexWrap: 'wrap' }}>
              {tarefa.campo && <><MapPin size={13} />{tarefa.campo}<span>·</span></>}
              <span>iniciada por {tarefa.deNome}</span>
              <span>·</span><Users size={13} />{quemVe(tarefa)}
              {tarefa.situacao === 'concluida' && <Chip size="small" color="success" icon={<CheckCircle2 size={14} />} label="Concluída" />}
            </Box>
          )}
          {tarefa && participo && tarefa.situacao === 'aberta' && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1, fontSize: 13, color: 'text.secondary' }}>
              <BellRing size={14} />
              <ToggleButtonGroup size="small" exclusive value={notificacao} onChange={(_, v: Notificacao | null) => mudarAvisos(v)} aria-label="Avisos desta tarefa">
                <ToggleButton value="todas" sx={{ py: 0.25, px: 1, fontSize: 12, textTransform: 'none' }}>Todas as notificações</ToggleButton>
                <ToggleButton value="marcado" sx={{ py: 0.25, px: 1, fontSize: 12, textTransform: 'none' }}>Somente quando marcado</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          )}
        </Box>
        <Tooltip title="Fechar">
          <IconButton size="small" aria-label="Fechar a conversa" onClick={onFechar}><X size={18} /></IconButton>
        </Tooltip>
      </Box>
      {tarefa && !naPagina && (
        <Box sx={{ px: 2, pt: 1 }}>
          <Button size="small" startIcon={<MapPin size={14} />} onClick={() => navigate(tarefa.rota)}>Ir para a página da tarefa</Button>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 2, py: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {tarefa === undefined && <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box>}
        {tarefa && <Balao nome={tarefa.deNome} texto={tarefa.mensagem} quando={tarefa.criadoEm} minha={tarefa.deUid === uid} />}
        {mensagens.map(m => <Balao key={m.id} nome={m.deNome} texto={m.texto} quando={m.criadoEm} minha={m.deUid === uid} marcou={m.marcou.length} />)}
        <div ref={fim} />
      </Box>
      <Box sx={{ borderTop: 1, borderColor: 'divider', px: 2, pt: 1.25, pb: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {erro && <Alert severity="error">{erro}</Alert>}
        {tarefa?.situacao === 'concluida' && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary', fontSize: 13 }}>
            <Lock size={14} />Tarefa concluída{tarefa.concluidaEm ? ` ${tempoRelativo(tarefa.concluidaEm)}` : ''}: a conversa está fechada.
          </Box>
        )}
        {aberta && !participo && (
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Você vê esta tarefa pela sua área. Ao responder, entra na conversa.</Typography>
        )}
        {aberta && (
          <>
            {mostrarMarcar && (
              <Autocomplete
                multiple size="small" options={pessoas ?? []} loading={pessoas === null} value={marcar}
                onChange={(_, v) => setMarcar(v.slice(0, MAX_PARA))}
                getOptionLabel={(p) => p.nome} isOptionEqualToValue={(a, b) => a.uid === b.uid}
                noOptionsText="Ninguém encontrado" loadingText="Carregando as pessoas…"
                renderInput={(params) => <TextField {...params} label="Marcar alguém" helperText="Quem já está na conversa recebe o aviso mesmo com Somente quando marcado." placeholder={marcar.length ? '' : 'Digite o nome'} autoFocus />}
              />
            )}
            <TextField
              placeholder="Responder…" multiline minRows={2} maxRows={6} size="small" value={texto}
              onChange={(e) => setTexto(e.target.value.slice(0, MAX_TEXTO))}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void enviar(); }}
            />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Tooltip title="Marcar alguém">
                <IconButton size="small" aria-label="Marcar alguém" onClick={() => setMostrarMarcar(v => !v)} color={mostrarMarcar ? 'primary' : 'default'}><AtSign size={18} /></IconButton>
              </Tooltip>
              {tarefa && podeConcluir(tarefa, uid) && (
                <Button size="small" color="success" startIcon={<CheckCircle2 size={16} />} onClick={() => void concluir()} disabled={enviando}>Concluir</Button>
              )}
              <Box sx={{ flex: 1 }} />
              <Button variant="contained" size="small" endIcon={<Send size={15} />} onClick={() => void enviar()} disabled={!podeEnviar}>
                {enviando ? 'Enviando…' : 'Enviar'}
              </Button>
            </Box>
          </>
        )}
      </Box>
    </Drawer>
  );
}

function Balao({ nome, texto, quando, minha, marcou = 0 }: { nome: string; texto: string; quando: Date | null; minha: boolean; marcou?: number }) {
  return (
    <Box sx={{ display: 'flex', gap: 1, flexDirection: minha ? 'row-reverse' : 'row', alignItems: 'flex-end' }}>
      {!minha && <Avatar sx={{ width: 28, height: 28, fontSize: 11 }}>{iniciais(nome)}</Avatar>}
      <Box sx={{ maxWidth: '80%', px: 1.5, py: 1, borderRadius: 2, bgcolor: minha ? 'primary.main' : 'action.hover', color: minha ? 'primary.contrastText' : 'text.primary' }}>
        {!minha && <Typography sx={{ fontSize: 12, fontWeight: 700, mb: 0.25 }}>{nome}</Typography>}
        <Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{texto}</Typography>
        <Typography sx={{ fontSize: 11, opacity: 0.75, mt: 0.25, textAlign: 'right' }}>
          {marcou > 0 ? `marcou ${marcou === 1 ? '1 pessoa' : `${marcou} pessoas`} · ` : ''}{hora(quando)}
        </Typography>
      </Box>
    </Box>
  );
}
