import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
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
  ToggleButton,
  ToggleButtonGroup,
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
  LIMITES, SEM_FILTROS, STATUS_EXTERNA, dataBr, externaVazia, filtrarManutencoes, formVazio, hojeIso, manutencaoParaForm, oficinasUsadas,
  percentualDoNovo, quando, textoManutencao, validarManutencao,
  type Externa, type Filtros, type ManutencaoAlmoxarifado, type ManutencaoForm, type StatusExterna,
} from './manutencoesDominio';
import { CamposCompra, CamposEtapas, EtapaExterna } from './ManutencaoExternaCampos';
import StatusExternaChip from './StatusExternaChip';
import { reais } from './maquinasDominio';

import LoadingFallback from '../../components/LoadingFallback';
// Almoxarifado › Manutenções (2026-12-02; The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md): a lista das manutenções
// dos itens, digitada à mão — número e nome do item, o que foi feito, quando e quem estava usando. Área almoxarifado: 'ver' lê, 'editar' grava.
// Desde 2026-12-14, também as externas: o item vai a uma oficina e o registro anda por etapas (Enviar, Devolvido, Descartar).
export default function ManutencoesAlmoxarifadoPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'almoxarifado');
  const [lista, setLista] = useState<ManutencaoAlmoxarifado[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  const [aberto, setAberto] = useState<{ manutencao: ManutencaoAlmoxarifado | null } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => ouvirManutencoes(setLista, (err) => {
    console.error('Erro ao carregar as manutenções do almoxarifado', err);
    setErro('Não foi possível carregar as manutenções.');
  }), []);

  const visiveis = useMemo(() => filtrarManutencoes(lista ?? [], busca, filtros), [lista, busca, filtros]);
  const oficinas = useMemo(() => oficinasUsadas(lista ?? []), [lista]);

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        <TextField size="small" placeholder="Buscar número, nome, problema, oficina ou quem usa" value={busca} onChange={(e) => setBusca(e.target.value)} sx={{ flex: 1 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
        {podeEditar && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAberto({ manutencao: null })}>Nova manutenção</Button>}
      </Stack>
      <Stack direction="row" spacing={1.5} alignItems="center" useFlexGap flexWrap="wrap" sx={{ mt: 1.5 }}>
        <ToggleButtonGroup size="small" exclusive value={filtros.onde} aria-label="Onde foi feita"
          onChange={(_, onde: Filtros['onde'] | null) => { if (onde) setFiltros(onde === 'internas' ? { ...SEM_FILTROS, onde } : { ...filtros, onde }); }}>
          <ToggleButton value="todas">Todas</ToggleButton>
          <ToggleButton value="internas">Internas</ToggleButton>
          <ToggleButton value="externas">Externas</ToggleButton>
        </ToggleButtonGroup>
        {filtros.onde !== 'internas' && (
          <>
            <TextField select size="small" label="Status" value={filtros.status} sx={{ minWidth: 180 }}
              onChange={(e) => setFiltros({ ...filtros, status: e.target.value as StatusExterna | '' })}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(STATUS_EXTERNA).map(([chave, nome]) => <MenuItem key={chave} value={chave}>{nome}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Oficina" value={filtros.oficina} sx={{ minWidth: 180 }}
              onChange={(e) => setFiltros({ ...filtros, oficina: e.target.value })}>
              <MenuItem value="">Todas</MenuItem>
              {oficinas.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
            </TextField>
          </>
        )}
        {lista && <Typography variant="body2" color="text.secondary">{visiveis.length === 1 ? '1 manutenção' : `${visiveis.length} manutenções`}</Typography>}
      </Stack>

      {erro && <Alert severity="error" sx={{ mt: 2 }}>{erro}</Alert>}
      {!lista ? (
        !erro && <LoadingFallback />
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ mt: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {['Quando', 'Nº do item', 'Nome', 'Problema / o que foi feito', 'Onde', 'Status', 'Em uso por', 'Registrado por'].map((t) => <TableCell key={t} sx={{ fontWeight: 700 }}>{t}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {visiveis.map((m) => (
                <TableRow key={m.id} hover sx={{ cursor: 'pointer' }} onClick={() => setAberto({ manutencao: m })}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{dataBr(quando(m))}</TableCell>
                  <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{m.numeroItem}</TableCell>
                  <TableCell>{m.nomeItem}</TableCell>
                  <TableCell sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{textoManutencao(m)}</TableCell>
                  <TableCell>{m.externa ? <OndeExterna externa={m.externa} /> : 'Interna'}</TableCell>
                  <TableCell>{m.externa ? <StatusExternaChip status={m.externa.status} /> : '—'}</TableCell>
                  <TableCell>{m.emUsoPor || '—'}</TableCell>
                  <TableCell>{m.criadoPor?.nome ?? '—'}</TableCell>
                </TableRow>
              ))}
              {!visiveis.length && (
                <TableRow><TableCell colSpan={8}><Typography variant="body2" color="text.secondary">
                  {lista.length ? 'Nenhuma manutenção encontrada.' : 'Nenhuma manutenção registrada ainda.'}
                </Typography></TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {aberto && <ManutencaoDialog manutencao={aberto.manutencao} oficinas={oficinas} podeEditar={podeEditar} onClose={() => setAberto(null)} onAviso={setAviso} />}
      <Snackbar open={Boolean(aviso)} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Container>
  );
}

function OndeExterna({ externa }: { externa: Externa }) {
  const percentual = percentualDoNovo(externa.orcamento, externa.precoNovo);
  return (
    <>
      {externa.oficina || 'Externa'}
      {externa.orcamento != null && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ whiteSpace: 'nowrap' }}>
          {reais(externa.orcamento)}{percentual != null ? ` · ${percentual}% de um novo` : ''}
        </Typography>
      )}
    </>
  );
}

// Sugestões sem diferença de acento e maiúsculas; no máximo 50 na lista.
const filtrarSugestoes = createFilterOptions<string>({ limit: 50 });

function ManutencaoDialog({ manutencao, oficinas, podeEditar, onClose, onAviso }: {
  manutencao: ManutencaoAlmoxarifado | null; oficinas: string[]; podeEditar: boolean; onClose: () => void; onAviso: (m: string) => void;
}) {
  const autor = usePessoaAtual();
  const [form, setForm] = useState<ManutencaoForm>(() => (manutencao ? manutencaoParaForm(manutencao) : formVazio()));
  const [ocupado, setOcupado] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sugestoes, setSugestoes] = useState<string[]>([]);
  const set = <K extends keyof ManutencaoForm>(campo: K, valor: ManutencaoForm[K]) => setForm((f) => ({ ...f, [campo]: valor }));

  const { externa } = form;

  // Num registro já aberto, o que falta preencher é a etapa: ela vem antes dos dados do item. No novo, vem depois.
  const etapas = externa && (
    <CamposEtapas externa={externa} descricao={form.descricao} oficinas={oficinas} podeEditar={podeEditar}
      onChange={(e) => set('externa', e)} onDescricao={(t) => set('descricao', t)} />
  );

  // O texto já escrito acompanha a troca: "o que foi feito" (interna) ou "problema" (externa).
  const trocarOnde = (paraExterna: boolean) => setForm((f) => (paraExterna
    ? { ...f, descricao: '', externa: { ...externaVazia(), problema: f.descricao.slice(0, LIMITES.problema) } }
    : { ...f, descricao: f.externa?.problema ?? '', externa: null }));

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
          {!manutencao && (
            <ToggleButtonGroup size="small" exclusive fullWidth value={externa ? 'externa' : 'interna'} aria-label="Onde"
              onChange={(_, onde: string | null) => { if (onde && (onde === 'externa') !== Boolean(externa)) trocarOnde(onde === 'externa'); }}>
              <ToggleButton value="interna">Interna (feita aqui)</ToggleButton>
              <ToggleButton value="externa">Externa (oficina)</ToggleButton>
            </ToggleButtonGroup>
          )}
          {externa && <EtapaExterna externa={externa} gravada={manutencao?.externa?.status ?? null} podeEditar={podeEditar} onChange={(e) => set('externa', e)} />}
          {manutencao && etapas}
          {manutencao && externa && <Typography variant="subtitle2">Item</Typography>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Nº do item" value={form.numeroItem} onChange={(e) => set('numeroItem', e.target.value)} required disabled={!podeEditar}
              autoFocus={!manutencao} sx={{ minWidth: { sm: 160 } }} slotProps={{ htmlInput: { maxLength: LIMITES.numeroItem } }} />
            <TextField label="Nome do item" value={form.nomeItem} onChange={(e) => set('nomeItem', e.target.value)} required disabled={!podeEditar} fullWidth
              slotProps={{ htmlInput: { maxLength: LIMITES.nomeItem } }} />
          </Stack>
          {externa ? (
            <TextField label="Problema" value={externa.problema} onChange={(e) => set('externa', { ...externa, problema: e.target.value })} required disabled={!podeEditar}
              multiline minRows={2} slotProps={{ htmlInput: { maxLength: LIMITES.problema } }} />
          ) : (
            <TextField label="O que foi feito" value={form.descricao} onChange={(e) => set('descricao', e.target.value)} required disabled={!podeEditar}
              multiline minRows={3} slotProps={{ htmlInput: { maxLength: LIMITES.descricao } }} />
          )}
          <TextField label={externa ? 'Quando foi trazido' : 'Quando foi feito'} type="date" value={form.data} onChange={(e) => set('data', e.target.value)} required disabled={!podeEditar}
            sx={{ maxWidth: 200 }} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hojeIso() } }} />
          <Autocomplete freeSolo options={sugestoes} filterOptions={filtrarSugestoes} disabled={!podeEditar}
            inputValue={form.emUsoPor} onInputChange={(_, valor) => set('emUsoPor', valor.slice(0, LIMITES.emUsoPor))}
            renderInput={(params) => (
              <TextField {...params} label={externa ? 'Trazido por' : 'Em uso por'} autoComplete="off"
                helperText={podeEditar ? `${externa ? 'Quem usava ou trouxe o item' : 'Quem está ou estava usando'}. Escreva ou escolha um nome do Friday.` : undefined} />
            )} />
          {externa && <CamposCompra externa={externa} podeEditar={podeEditar} onChange={(e) => set('externa', e)} />}
          {!manutencao && etapas}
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
