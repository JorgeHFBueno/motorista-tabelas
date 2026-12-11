import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Tabs,
  TextField,
  Typography,
  alpha,
  createFilterOptions,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import LoadingFallback from '../../components/LoadingFallback';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { ouvirManutencoes } from './manutencoesDados';
import { hojeIso, type ManutencaoAlmoxarifado } from './manutencoesDominio';
import {
  CAMPOS_ERP, DESTINOS, LIMITES_MAQUINA, abertasPorMaquina, dataBr, devolver, filtrarMaquinas, fraseRetirada, horaDia, inativar,
  manutencoesDaMaquina, maquinasDaTela, retiradasDaMaquina, retirar, situacaoMaquina, type Estado, type Maquina, type PessoaRetirada,
  type Retirada,
} from './maquinasDominio';
import { estadoExemplo } from './maquinasExemplo';
import { pessoasDaMovimentacao } from './movimentacaoDados';

// Almoxarifado › Máquinas (2026-12-11; The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md#máquinas): ESQUELETO, sem gravação.
// A lista das máquinas, cada uma com as retiradas (Retirar abre, Devolver fecha o mesmo registro), as manutenções reais de
// /almoxarifado/manutencoes com o mesmo número do item, os dados que virão do ERP (pendentes) e Inativar com "que fim levou".
// As máquinas e quem pega virão do ERP por consulta; até lá, exemplos em memória e as pessoas do quadro do Friday.
type Acao = { tipo: 'retirar'; maquina: Maquina } | { tipo: 'devolver'; retirada: Retirada; maquina: Maquina } | { tipo: 'inativar'; maquina: Maquina };

const COR_SITUACAO = { disponivel: 'success', 'em-uso': 'warning', inativa: 'default' } as const;

export default function MaquinasAlmoxarifadoPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'almoxarifado');
  const [estado, setEstado] = useState<Estado>(() => estadoExemplo());
  const [manutencoes, setManutencoes] = useState<ManutencaoAlmoxarifado[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [mostrarInativas, setMostrarInativas] = useState(false);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => ouvirManutencoes(setManutencoes, (err) => {
    console.error('Erro ao carregar as manutenções do almoxarifado', err);
    setManutencoes([]);
    setErro('Não foi possível carregar as manutenções.');
  }), []);

  const maquinas = useMemo(() => maquinasDaTela(estado.maquinas, manutencoes ?? []), [estado.maquinas, manutencoes]);
  const abertas = useMemo(() => abertasPorMaquina(estado.retiradas), [estado.retiradas]);
  const visiveis = useMemo(() => filtrarMaquinas(maquinas, abertas, busca, mostrarInativas), [maquinas, abertas, busca, mostrarInativas]);
  const selecionada = maquinas.find((m) => m.id === selecionadaId) ?? null;

  // As máquinas vindas só do registro de manutenções não estão no estado: entram nele na primeira ação.
  const comMaquina = (e: Estado, m: Maquina): Estado => (e.maquinas.some((x) => x.id === m.id) ? e : { ...e, maquinas: [...e.maquinas, m] });
  function aplicar(r: { estado: Estado } | { erro: string }, mensagem: string): string | null {
    if ('erro' in r) return r.erro;
    setEstado(r.estado);
    setAviso(mensagem);
    setAcao(null);
    return null;
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        Esqueleto em demonstração: as máquinas e as retiradas são exemplos e nada é gravado (some ao sair da tela). As máquinas
        e quem pega virão do ERP. As manutenções são as reais de Almoxarifado › Manutenções, ligadas pelo número do item.
      </Alert>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
        <Paper variant="outlined" sx={{ flex: '0 0 auto', width: { xs: '100%', md: 420 } }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 2, pb: 1 }}>
            <Typography variant="h6" sx={{ flex: 1 }}>Máquinas</Typography>
            <Chip size="small" color={abertas.size ? 'warning' : 'default'} label={`${abertas.size} em uso`} />
          </Stack>
          <Stack spacing={0.5} sx={{ px: 2 }}>
            <TextField size="small" fullWidth placeholder="Buscar número, nome ou quem está com ela" value={busca} onChange={(e) => setBusca(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
            <FormControlLabel control={<Switch size="small" checked={mostrarInativas} onChange={(e) => setMostrarInativas(e.target.checked)} />}
              label={<Typography variant="body2">Mostrar inativas</Typography>} />
          </Stack>
          {!manutencoes ? <LoadingFallback /> : (
            <List dense sx={{ maxHeight: { md: 'calc(100vh - 330px)' }, overflow: 'auto' }}>
              {visiveis.map((m) => {
                const s = situacaoMaquina(m, abertas.get(m.id));
                return (
                  <ListItemButton key={m.id} divider selected={m.id === selecionadaId} onClick={() => setSelecionadaId(m.id)}
                    sx={{ bgcolor: (t) => (s.tipo === 'em-uso' ? alpha(t.palette.warning.main, 0.08) : undefined), opacity: s.tipo === 'inativa' ? 0.7 : 1 }}>
                    <ListItemText primary={`${m.numero} · ${m.nome}`} secondary={s.texto}
                      slotProps={{ primary: { sx: { fontWeight: s.tipo === 'em-uso' ? 700 : 400 } }, secondary: { color: s.tipo === 'em-uso' ? 'warning.dark' : undefined } }} />
                  </ListItemButton>
                );
              })}
              {!visiveis.length && <ListItem><ListItemText secondary="Nenhuma máquina encontrada." /></ListItem>}
            </List>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ flex: 1, width: '100%', minWidth: 0 }}>
          {selecionada ? (
            <FichaMaquina maquina={selecionada} retirada={abertas.get(selecionada.id)} retiradas={retiradasDaMaquina(estado.retiradas, selecionada.id)}
              manutencoes={manutencoesDaMaquina(manutencoes ?? [], selecionada)} podeEditar={podeEditar} onAcao={setAcao} />
          ) : (
            <Typography color="text.secondary" sx={{ p: 3 }}>Escolha uma máquina na lista para ver as retiradas, as manutenções e os dados.</Typography>
          )}
        </Paper>
      </Stack>

      {acao?.tipo === 'retirar' && (
        <RetirarDialog maquina={acao.maquina} onClose={() => setAcao(null)}
          onConfirmar={(pessoa, finalidade, por) => aplicar(
            retirar(comMaquina(estado, acao.maquina), { id: `r-${Date.now()}`, maquinaId: acao.maquina.id, pessoa, finalidade, por, agora: new Date() }),
            `${acao.maquina.nome} retirada por ${pessoa.nome.trim()}.`)} />
      )}
      {acao?.tipo === 'devolver' && (
        <DevolverDialog retirada={acao.retirada} maquina={acao.maquina} onClose={() => setAcao(null)}
          onConfirmar={(observacao, por) => aplicar(devolver(estado, { retiradaId: acao.retirada.id, observacao, por, agora: new Date() }),
            `${acao.maquina.nome} devolvida.`)} />
      )}
      {acao?.tipo === 'inativar' && (
        <InativarDialog maquina={acao.maquina} onClose={() => setAcao(null)}
          onConfirmar={(destino, descricao, data, por) => aplicar(
            inativar(comMaquina(estado, acao.maquina), { maquinaId: acao.maquina.id, destino, descricao, data, por, hoje: hojeIso() }),
            `${acao.maquina.nome} inativada.`)} />
      )}
      <Snackbar open={Boolean(aviso)} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Container>
  );
}

function FichaMaquina({ maquina, retirada, retiradas, manutencoes, podeEditar, onAcao }: {
  maquina: Maquina; retirada: Retirada | undefined; retiradas: Retirada[]; manutencoes: ManutencaoAlmoxarifado[]; podeEditar: boolean; onAcao: (a: Acao) => void;
}) {
  const [aba, setAba] = useState(0);
  const s = situacaoMaquina(maquina, retirada);
  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ p: 2, pb: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6">{maquina.numero} · {maquina.nome}</Typography>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
            <Chip size="small" color={COR_SITUACAO[s.tipo]} label={s.texto} />
            {maquina.doRegistroDeManutencoes && <Chip size="small" variant="outlined" label="Do registro de manutenções" />}
          </Stack>
        </Box>
        {podeEditar && !maquina.fim && (
          <Stack direction="row" spacing={1}>
            {retirada ? (
              <Button variant="contained" color="warning" onClick={() => onAcao({ tipo: 'devolver', retirada, maquina })}>Devolver</Button>
            ) : (
              <Button variant="contained" onClick={() => onAcao({ tipo: 'retirar', maquina })}>Retirar</Button>
            )}
            <Button color="error" disabled={Boolean(retirada)} title={retirada ? 'Registre a devolução antes de inativar' : undefined}
              onClick={() => onAcao({ tipo: 'inativar', maquina })}>Inativar</Button>
          </Stack>
        )}
      </Stack>
      {maquina.fim && (
        <Alert severity="warning" sx={{ mx: 2, mb: 1 }}>
          <strong>Que fim levou: {maquina.fim.destino}</strong>, em {dataBr(maquina.fim.data)}
          {maquina.fim.por ? ` (registrado por ${maquina.fim.por.nome})` : ''}.
          <Box sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{maquina.fim.descricao}</Box>
        </Alert>
      )}
      <Tabs value={aba} onChange={(_, v: number) => setAba(v)} sx={{ px: 1, borderBottom: 1, borderColor: 'divider' }} variant="scrollable">
        <Tab label={`Retiradas (${retiradas.length})`} />
        <Tab label={`Manutenções (${manutencoes.length})`} />
        <Tab label="Dados do ERP" />
      </Tabs>
      {aba === 0 && (
        <List dense>
          {retiradas.map((r) => (
            <ListItem key={r.id} divider alignItems="flex-start" sx={{ bgcolor: (t) => (r.devolvidaEm ? undefined : alpha(t.palette.warning.main, 0.08)) }}>
              <ListItemText primary={fraseRetirada(r)}
                secondary={[
                  r.retiradaPor ? `retirada registrada por ${r.retiradaPor.nome}` : '',
                  r.devolucaoPor ? `devolução por ${r.devolucaoPor.nome}` : '',
                  r.observacao ? `Observação: ${r.observacao}` : '',
                ].filter(Boolean).join(' · ') || undefined}
                slotProps={{ primary: { sx: { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } } }} />
            </ListItem>
          ))}
          {!retiradas.length && <ListItem><ListItemText secondary="Nenhuma retirada desta máquina." /></ListItem>}
        </List>
      )}
      {aba === 1 && (
        <List dense>
          {manutencoes.map((m) => (
            <ListItem key={m.id} divider alignItems="flex-start">
              <ListItemText primary={`${dataBr(m.data)} · ${m.descricao}`}
                secondary={[m.emUsoPor ? `em uso por ${m.emUsoPor}` : '', m.criadoPor ? `registrado por ${m.criadoPor.nome}` : ''].filter(Boolean).join(' · ') || undefined}
                slotProps={{ primary: { sx: { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } } }} />
            </ListItem>
          ))}
          {!manutencoes.length && (
            <ListItem><ListItemText secondary={`Nenhuma manutenção com o número ${maquina.numero} em Almoxarifado › Manutenções.`} /></ListItem>
          )}
        </List>
      )}
      {aba === 2 && (
        <Box sx={{ p: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Estes dados virão do ERP por consulta. Ainda não estão ligados.</Typography>
          <Table size="small">
            <TableBody>
              {CAMPOS_ERP.map((c) => (
                <TableRow key={c}>
                  <TableCell sx={{ fontWeight: 600, width: 240 }}>{c}</TableCell>
                  <TableCell><Typography variant="body2" color="text.disabled">pendente (ERP)</Typography></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Box>
  );
}

// Sugestões sem diferença de acento e maiúsculas; no máximo 50 na lista.
const filtrarPessoas = createFilterOptions<PessoaRetirada>({ limit: 50, stringify: (p) => p.nome });

function RetirarDialog({ maquina, onClose, onConfirmar }: {
  maquina: Maquina; onClose: () => void; onConfirmar: (pessoa: PessoaRetirada, finalidade: string, por: ReturnType<typeof usePessoaAtual>) => string | null;
}) {
  const autor = usePessoaAtual();
  const [pessoas, setPessoas] = useState<PessoaRetirada[]>([]);
  const [pessoa, setPessoa] = useState<PessoaRetirada | null>(null);
  const [nome, setNome] = useState('');
  const [finalidade, setFinalidade] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    pessoasDaMovimentacao().then((p) => { if (ativo) setPessoas(p); })
      .catch((err) => console.error('Erro ao carregar as pessoas do Friday', err));
    return () => { ativo = false; };
  }, []);

  function confirmar() {
    // Escolheu da lista: a pessoa do Friday; escreveu outro nome: só o nome.
    const quem = pessoa && pessoa.nome === nome ? pessoa : { id: '', nome };
    setErro(onConfirmar(quem, finalidade, autor ?? null));
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Retirar {maquina.numero} · {maquina.nome}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Autocomplete freeSolo options={pessoas} filterOptions={filtrarPessoas}
            getOptionLabel={(p) => (typeof p === 'string' ? p : p.nome)} isOptionEqualToValue={(a, b) => a.id === b.id}
            value={pessoa} onChange={(_, v) => setPessoa(v && typeof v !== 'string' ? v : null)}
            inputValue={nome} onInputChange={(_, v) => setNome(v.slice(0, LIMITES_MAQUINA.nomePessoa))}
            renderOption={(props, p) => <li {...props} key={p.id}>{p.nome}</li>}
            renderInput={(params) => (
              <TextField {...params} label="Quem está pegando" required autoFocus autoComplete="off"
                helperText="Por ora, a lista do quadro do Friday (ou escreva o nome). Virá do ERP." />
            )} />
          <TextField label="Finalidade" value={finalidade} onChange={(e) => setFinalidade(e.target.value)} required multiline minRows={2}
            placeholder="Para que vai usar" slotProps={{ htmlInput: { maxLength: LIMITES_MAQUINA.finalidade } }} />
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={confirmar}>Registrar retirada</Button>
      </DialogActions>
    </Dialog>
  );
}

function DevolverDialog({ retirada, maquina, onClose, onConfirmar }: {
  retirada: Retirada; maquina: Maquina; onClose: () => void; onConfirmar: (observacao: string, por: ReturnType<typeof usePessoaAtual>) => string | null;
}) {
  const autor = usePessoaAtual();
  const [observacao, setObservacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Devolver {maquina.numero} · {maquina.nome}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {retirada.pessoa.nome} pegou às {horaDia(retirada.retiradaEm)}. Finalidade: {retirada.finalidade}
          </Typography>
          <TextField label="Observação (opcional)" value={observacao} onChange={(e) => setObservacao(e.target.value)} autoFocus multiline minRows={2}
            placeholder="Como voltou, se faltou algo" slotProps={{ htmlInput: { maxLength: LIMITES_MAQUINA.observacao } }} />
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" color="warning" onClick={() => setErro(onConfirmar(observacao, autor ?? null))}>Registrar devolução</Button>
      </DialogActions>
    </Dialog>
  );
}

function InativarDialog({ maquina, onClose, onConfirmar }: {
  maquina: Maquina; onClose: () => void; onConfirmar: (destino: string, descricao: string, data: string, por: ReturnType<typeof usePessoaAtual>) => string | null;
}) {
  const autor = usePessoaAtual();
  const [destino, setDestino] = useState('');
  const [descricao, setDescricao] = useState('');
  const [data, setData] = useState(() => hojeIso());
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Inativar {maquina.numero} · {maquina.nome}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">Conte que fim levou a máquina. Ela sai da lista (fica em "Mostrar inativas").</Typography>
          <TextField select label="Destino" value={destino} onChange={(e) => setDestino(e.target.value)} required>
            {DESTINOS.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
          </TextField>
          <TextField label="Que fim levou" value={descricao} onChange={(e) => setDescricao(e.target.value)} required multiline minRows={3}
            placeholder="Para quem foi vendida, por que foi descartada…" slotProps={{ htmlInput: { maxLength: LIMITES_MAQUINA.descricaoFim } }} />
          <TextField label="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} required sx={{ maxWidth: 200 }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hojeIso() } }} />
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" color="error" onClick={() => setErro(onConfirmar(destino, descricao, data, autor ?? null))}>Inativar</Button>
      </DialogActions>
    </Dialog>
  );
}
