import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  createFilterOptions,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { criarManutencao, editarManutencao, excluirManutencao, ouvirManutencoes, sugestoesEmUsoPor } from './manutencoesDados';
import {
  LIMITES, dataBr, filtrarManutencoes, formVazio, hojeIso, manutencaoParaForm, validarManutencao,
  type ManutencaoAlmoxarifado, type ManutencaoForm,
} from './manutencoesDominio';

// Almoxarifado › Manutenções (2026-12-02; The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md): a lista das manutenções
// dos itens, digitada à mão — número e nome do item, o que foi feito, quando e quem estava usando. Área almoxarifado: 'ver' lê, 'editar' grava.
export default function ManutencoesAlmoxarifadoPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'almoxarifado');
  const [lista, setLista] = useState<ManutencaoAlmoxarifado[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<{ manutencao: ManutencaoAlmoxarifado | null } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => ouvirManutencoes(setLista, (err) => {
    console.error('Erro ao carregar as manutenções do almoxarifado', err);
    setErro('Não foi possível carregar as manutenções.');
  }), []);

  const visiveis = useMemo(() => filtrarManutencoes(lista ?? [], busca), [lista, busca]);

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        <TextField size="small" placeholder="Buscar número, nome, o que foi feito ou quem usa" value={busca} onChange={(e) => setBusca(e.target.value)} sx={{ flex: 1 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
        {podeEditar && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAberto({ manutencao: null })}>Nova manutenção</Button>}
      </Stack>

      {erro && <Alert severity="error" sx={{ mt: 2 }}>{erro}</Alert>}
      {!lista ? (
        !erro && <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ mt: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {['Quando', 'Nº do item', 'Nome', 'O que foi feito', 'Em uso por', 'Registrado por'].map((t) => <TableCell key={t} sx={{ fontWeight: 700 }}>{t}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {visiveis.map((m) => (
                <TableRow key={m.id} hover sx={{ cursor: 'pointer' }} onClick={() => setAberto({ manutencao: m })}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{dataBr(m.data)}</TableCell>
                  <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{m.numeroItem}</TableCell>
                  <TableCell>{m.nomeItem}</TableCell>
                  <TableCell sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{m.descricao}</TableCell>
                  <TableCell>{m.emUsoPor || '—'}</TableCell>
                  <TableCell>{m.criadoPor?.nome ?? '—'}</TableCell>
                </TableRow>
              ))}
              {!visiveis.length && (
                <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">
                  {lista.length ? 'Nenhuma manutenção encontrada.' : 'Nenhuma manutenção registrada ainda.'}
                </Typography></TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {aberto && <ManutencaoDialog manutencao={aberto.manutencao} podeEditar={podeEditar} onClose={() => setAberto(null)} onAviso={setAviso} />}
      <Snackbar open={Boolean(aviso)} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Container>
  );
}

// Sugestões sem diferença de acento e maiúsculas; no máximo 50 na lista.
const filtrarSugestoes = createFilterOptions<string>({ limit: 50 });

function ManutencaoDialog({ manutencao, podeEditar, onClose, onAviso }: {
  manutencao: ManutencaoAlmoxarifado | null; podeEditar: boolean; onClose: () => void; onAviso: (m: string) => void;
}) {
  const autor = usePessoaAtual();
  const [form, setForm] = useState<ManutencaoForm>(() => (manutencao ? manutencaoParaForm(manutencao) : formVazio()));
  const [ocupado, setOcupado] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sugestoes, setSugestoes] = useState<string[]>([]);
  const set = <K extends keyof ManutencaoForm>(campo: K, valor: ManutencaoForm[K]) => setForm((f) => ({ ...f, [campo]: valor }));

  useEffect(() => {
    if (!podeEditar) return;
    let ativo = true;
    sugestoesEmUsoPor().then((nomes) => { if (ativo) setSugestoes(nomes); })
      .catch((err) => console.error('Erro ao carregar as sugestões do "Em uso por"', err));
    return () => { ativo = false; };
  }, [podeEditar]);

  async function executar(acao: () => Promise<unknown>, mensagem: string) {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
      onAviso(mensagem);
      onClose();
    } catch (err) {
      console.error('Erro ao gravar a manutenção do almoxarifado', err);
      setErro('Não foi possível gravar. Tente novamente.');
      setOcupado(false);
    }
  }

  function salvar() {
    const problema = validarManutencao(form);
    if (problema) { setErro(problema); return; }
    if (!autor) return;
    void executar(() => (manutencao ? editarManutencao(manutencao.id, form, autor) : criarManutencao(form, autor)),
      manutencao ? 'Manutenção salva.' : 'Manutenção registrada.');
  }

  return (
    <Dialog open onClose={ocupado ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{manutencao ? `${manutencao.numeroItem} · ${manutencao.nomeItem}` : 'Nova manutenção'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Nº do item" value={form.numeroItem} onChange={(e) => set('numeroItem', e.target.value)} required disabled={!podeEditar}
              autoFocus={!manutencao} sx={{ minWidth: { sm: 160 } }} slotProps={{ htmlInput: { maxLength: LIMITES.numeroItem } }} />
            <TextField label="Nome do item" value={form.nomeItem} onChange={(e) => set('nomeItem', e.target.value)} required disabled={!podeEditar} fullWidth
              slotProps={{ htmlInput: { maxLength: LIMITES.nomeItem } }} />
          </Stack>
          <TextField label="O que foi feito" value={form.descricao} onChange={(e) => set('descricao', e.target.value)} required disabled={!podeEditar}
            multiline minRows={3} slotProps={{ htmlInput: { maxLength: LIMITES.descricao } }} />
          <TextField label="Quando foi feito" type="date" value={form.data} onChange={(e) => set('data', e.target.value)} required disabled={!podeEditar}
            sx={{ maxWidth: 200 }} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hojeIso() } }} />
          <Autocomplete freeSolo options={sugestoes} filterOptions={filtrarSugestoes} disabled={!podeEditar}
            inputValue={form.emUsoPor} onInputChange={(_, valor) => set('emUsoPor', valor.slice(0, LIMITES.emUsoPor))}
            renderInput={(params) => (
              <TextField {...params} label="Em uso por" autoComplete="off"
                helperText={podeEditar ? 'Quem está ou estava usando. Escreva ou escolha um nome do Friday.' : undefined} />
            )} />
          {manutencao && (
            <Typography variant="caption" color="text.secondary">
              Registrado por {manutencao.criadoPor?.nome ?? '—'}
              {manutencao.atualizadoPor && manutencao.atualizadoPor.uid !== manutencao.criadoPor?.uid ? ` · alterado por ${manutencao.atualizadoPor.nome}` : ''}
            </Typography>
          )}
          {confirmarExclusao && (
            <Alert severity="warning" action={
              <Button color="error" size="small" disabled={ocupado}
                onClick={() => void executar(() => excluirManutencao(manutencao!.id), 'Manutenção excluída.')}>Excluir</Button>
            }>Excluir esta manutenção? Não dá para desfazer.</Alert>
          )}
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Box>
          {manutencao && podeEditar && !confirmarExclusao && (
            <Button color="error" disabled={ocupado} onClick={() => setConfirmarExclusao(true)}>Excluir</Button>
          )}
        </Box>
        <Box>
          <Button onClick={onClose} disabled={ocupado}>{podeEditar ? 'Cancelar' : 'Fechar'}</Button>
          {podeEditar && <Button variant="contained" onClick={salvar} disabled={ocupado || !autor} sx={{ ml: 1 }}>{manutencao ? 'Salvar' : 'Registrar'}</Button>}
        </Box>
      </DialogActions>
    </Dialog>
  );
}
