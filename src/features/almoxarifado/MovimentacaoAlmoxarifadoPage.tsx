import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  List,
  ListItem,
  ListItemText,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
  alpha,
} from '@mui/material';
import LoginIcon from '@mui/icons-material/Login';
import LogoutIcon from '@mui/icons-material/Logout';
import SearchIcon from '@mui/icons-material/Search';
import LoadingFallback from '../../components/LoadingFallback';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { ouvirAbertas, ouvirDoDia, pessoasDaMovimentacao, registrarEntrada, registrarSaida } from './movimentacaoDados';
import {
  LIMITE_MOTIVO, abertasPorPessoa, aberta, fraseMovimentacao, hojeIso, horaDia, ordenarMovimentacoes, pessoasDaTela, tempoDentro,
  validarMotivo, type Movimentacao, type PessoaFriday,
} from './movimentacaoDominio';

// Almoxarifado › Movimentação (2026-12-11; The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md): quem entra no
// almoxarifado, quando sai e por quê. "Entrou" abre a visita; "Saiu" pede o motivo e fecha. Área almoxarifado: 'ver' lê,
// 'editar' registra.
export default function MovimentacaoAlmoxarifadoPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'almoxarifado');
  const autor = usePessoaAtual();
  const [pessoas, setPessoas] = useState<PessoaFriday[] | null>(null);
  const [abertas, setAbertas] = useState<Movimentacao[] | null>(null);
  const [dia, setDia] = useState(() => hojeIso());
  const [doDia, setDoDia] = useState<Movimentacao[] | null>(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [saida, setSaida] = useState<Movimentacao | null>(null);
  const [gravando, setGravando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [, setRelogio] = useState(0);

  useEffect(() => {
    let ativo = true;
    pessoasDaMovimentacao().then((p) => { if (ativo) setPessoas(p); }).catch((err) => {
      console.error('Erro ao carregar as pessoas do Friday', err);
      if (ativo) { setPessoas([]); setErro('Não foi possível carregar a lista de pessoas do Friday.'); }
    });
    return () => { ativo = false; };
  }, []);

  useEffect(() => ouvirAbertas(setAbertas, (err) => {
    console.error('Erro ao carregar quem está no almoxarifado', err);
    setErro('Não foi possível carregar as movimentações.');
  }), []);

  useEffect(() => {
    setDoDia(null);
    return ouvirDoDia(dia, setDoDia, (err) => {
      console.error('Erro ao carregar as movimentações do dia', err);
      setErro('Não foi possível carregar as movimentações do dia.');
    });
  }, [dia]);

  // O tempo de quem está lá dentro anda sozinho.
  useEffect(() => {
    const id = window.setInterval(() => setRelogio((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const abertasMapa = useMemo(() => abertasPorPessoa(abertas ?? []), [abertas]);
  const visiveis = useMemo(() => pessoasDaTela(pessoas ?? [], abertasMapa, busca), [pessoas, abertasMapa, busca]);
  const registros = useMemo(() => ordenarMovimentacoes(doDia ?? []), [doDia]);

  async function entrar(pessoa: PessoaFriday) {
    if (!autor) return;
    setGravando(pessoa.id);
    try {
      await registrarEntrada(pessoa, autor);
      setAviso(`${pessoa.nome} entrou.`);
    } catch (err) {
      console.error('Erro ao registrar a entrada no almoxarifado', err);
      setAviso('Não foi possível registrar a entrada. Tente novamente.');
    } finally {
      setGravando(null);
    }
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
        <Paper variant="outlined" sx={{ flex: 1, width: '100%', minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 2, pb: 1 }}>
            <Typography variant="h6" sx={{ flex: 1 }}>Pessoas</Typography>
            <Chip size="small" color={abertasMapa.size ? 'warning' : 'default'}
              label={`${abertasMapa.size} no almoxarifado agora`} />
          </Stack>
          <Box sx={{ px: 2 }}>
            <TextField size="small" fullWidth placeholder="Buscar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
          </Box>
          {pessoas === null && abertas && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, pt: 1 }}>Carregando as pessoas do Friday…</Typography>
          )}
          {!abertas ? <LoadingFallback /> : (
            <List dense sx={{ maxHeight: { md: 'calc(100vh - 260px)' }, overflow: 'auto' }}>
              {visiveis.map((p) => {
                const m = abertasMapa.get(p.id);
                return (
                  <ListItem key={p.id} divider sx={{ bgcolor: (t) => (m ? alpha(t.palette.warning.main, 0.08) : undefined) }}
                    secondaryAction={podeEditar && (m ? (
                      <Button size="small" variant="contained" color="warning" startIcon={<LogoutIcon />} onClick={() => setSaida(m)}>Saiu</Button>
                    ) : (
                      <Button size="small" variant="outlined" startIcon={<LoginIcon />} disabled={!autor || gravando === p.id}
                        onClick={() => void entrar(p)}>Entrou</Button>
                    ))}>
                    <ListItemText primary={p.nome}
                      secondary={m ? `Entrou às ${horaDia(m.entrouEm)} · há ${tempoDentro(m)}` : undefined}
                      slotProps={{ primary: { sx: { fontWeight: m ? 700 : 400 } }, secondary: { color: 'warning.dark' } }}
                      sx={{ pr: podeEditar ? 12 : 0 }} />
                  </ListItem>
                );
              })}
              {!visiveis.length && (
                <ListItem><ListItemText secondary={busca ? 'Ninguém encontrado.' : pessoas === null ? '' : 'Nenhuma pessoa na lista.'} /></ListItem>
              )}
            </List>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ flex: 1, width: '100%', minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 2, pb: 1 }}>
            <Typography variant="h6" sx={{ flex: 1 }}>Registros</Typography>
            <TextField size="small" type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)}
              slotProps={{ htmlInput: { max: hojeIso() } }} />
          </Stack>
          {!doDia ? <LoadingFallback /> : (
            <List dense sx={{ maxHeight: { md: 'calc(100vh - 210px)' }, overflow: 'auto' }}>
              {registros.map((m) => (
                <ListItem key={m.id} divider alignItems="flex-start">
                  <ListItemText primary={fraseMovimentacao(m)}
                    secondary={aberta(m)
                      ? `Ainda no almoxarifado · há ${tempoDentro(m)} · entrada por ${m.entradaPor?.nome ?? '—'}`
                      : `Ficou ${tempoDentro(m)} · entrada por ${m.entradaPor?.nome ?? '—'} · saída por ${m.saidaPor?.nome ?? '—'}`}
                    slotProps={{ primary: { sx: { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } } }} />
                </ListItem>
              ))}
              {!registros.length && <ListItem><ListItemText secondary="Nenhuma entrada neste dia." /></ListItem>}
            </List>
          )}
        </Paper>
      </Stack>

      {saida && <SaidaDialog movimentacao={saida} onClose={() => setSaida(null)} onAviso={setAviso} />}
      <Snackbar open={Boolean(aviso)} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Container>
  );
}

function SaidaDialog({ movimentacao, onClose, onAviso }: { movimentacao: Movimentacao; onClose: () => void; onAviso: (m: string) => void }) {
  const autor = usePessoaAtual();
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    const problema = validarMotivo(motivo);
    if (problema) { setErro(problema); return; }
    if (!autor) return;
    setOcupado(true);
    setErro(null);
    try {
      await registrarSaida(movimentacao.id, motivo, autor);
      onAviso(`${movimentacao.pessoa.nome} saiu.`);
      onClose();
    } catch (err) {
      console.error('Erro ao registrar a saída do almoxarifado', err);
      setErro('Não foi possível registrar a saída. Tente novamente.');
      setOcupado(false);
    }
  }

  return (
    <Dialog open onClose={ocupado ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Saída de {movimentacao.pessoa.nome}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Entrou às {horaDia(movimentacao.entrouEm)} · está há {tempoDentro(movimentacao)}.
          </Typography>
          <TextField label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} required autoFocus multiline minRows={2}
            placeholder="O que veio buscar ou fazer" slotProps={{ htmlInput: { maxLength: LIMITE_MOTIVO } }} />
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={ocupado}>Cancelar</Button>
        <Button variant="contained" onClick={() => void salvar()} disabled={ocupado || !autor}>Registrar saída</Button>
      </DialogActions>
    </Dialog>
  );
}
