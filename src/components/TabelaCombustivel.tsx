import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { ptBR } from '@mui/x-data-grid/locales';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, Drawer, IconButton,
  InputAdornment, MenuItem, Paper, Snackbar, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import * as XLSX from 'xlsx';
import useCombustivel from '../hooks/useCombustivel';
import useOnlineStatus from '../hooks/useOnlineStatus';
import { useAuth } from '../contexts/AuthContext';
import { editaArea } from '../services/credenciais';
import { formatarHorimetroX10, formatarKm, formatarLitrosX10, formatarMoedaCentavos } from '../utils/formatters';
import {
  filtrarPeriodoEBusca, filtrarTipo, movimentoDe, resumir, urlSubstituirAjustes,
  type Filtros, type Movimento, type Periodo, type TipoFiltro, type TipoMovimento,
} from '../utils/combustivelRegistros';
import AjustesCombustivel from './AjustesCombustivel';

// /logistica/combustivel/registros (The Manuscript, 03_APLICACAO_WEB/03_COMBUSTIVEL.md): consulta do histórico V2
// com busca, período e tipo, resumo do recorte, detalhe do registro e a aba Ajustes.

const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: 'hoje', rotulo: 'Hoje' }, { valor: '7d', rotulo: 'Últimos 7 dias' }, { valor: '30d', rotulo: 'Últimos 30 dias' },
  { valor: 'mes', rotulo: 'Este mês' }, { valor: 'mesPassado', rotulo: 'Mês passado' }, { valor: 'ano', rotulo: 'Este ano' },
  { valor: 'tudo', rotulo: 'Tudo' }, { valor: 'personalizado', rotulo: 'Personalizado' },
];
const TIPOS: Record<TipoMovimento, { rotulo: string; plural: string; cor: 'default' | 'secondary' | 'warning' | 'error' }> = {
  saida: { rotulo: 'Saída', plural: 'Saídas', cor: 'default' },
  entrada: { rotulo: 'Entrada', plural: 'Entradas', cor: 'secondary' },
  ajuste: { rotulo: 'Ajuste', plural: 'Ajustes', cor: 'warning' },
  fora: { rotulo: 'Fora do contrato', plural: 'Fora do contrato', cor: 'error' },
};
const FILTROS_PADRAO: Filtros = { busca: '', periodo: '30d', de: '', ate: '', tipo: 'todos' };
const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

const medidor = (m: Movimento) => (m.km != null ? `${formatarKm(m.km)} km` : m.horimetro != null ? formatarHorimetroX10(m.horimetro) : m.semOdometro ? 'Sem odômetro' : '—');
const montante = (m: Movimento) => (m.montanteAntes == null ? '—' : m.tipo === 'entrada' ? formatarLitrosX10(m.montanteAntes) : `${formatarLitrosX10(m.montanteAntes)} → ${formatarLitrosX10(m.montanteFinal)}`);
const itemDescricao = (m: Movimento) => [m.itemTipo === 'veiculo' ? 'Veículo' : m.itemTipo === 'maquina' ? 'Máquina' : '', m.galao ? 'galão' : ''].filter(Boolean).join(' · ');

function exportar(lista: Movimento[]) {
  const L = (v: number | null) => (v == null ? '' : v / 10);
  const R = (v: number | null) => (v == null ? '' : v / 100);
  const linhas = [...lista].sort((a, b) => (b.data?.getTime() ?? 0) - (a.data?.getTime() ?? 0)).map((m) => ({
    Data: m.data ? dataHora.format(m.data) : '', Tipo: TIPOS[m.tipo].rotulo, Item: m.item, 'Tipo frota': itemDescricao(m),
    Litros: L(m.litros), ARLA: L(m.arla), 'Montante inicial': L(m.montanteAntes), 'Montante final': L(m.montanteFinal),
    'Estoque antes': L(m.estoqueAntes), 'Estoque depois': L(m.estoqueFinal), KM: m.km ?? '', Horímetro: L(m.horimetro), 'Sem odômetro': m.semOdometro ? 'Sim' : '',
    'Motorista/operador': m.operador, Frentista: m.frentista, Obra: m.obra, Local: m.local, Motivo: m.motivo, Observação: m.observacao,
    'Valor (R$)': R(m.valor), 'Preço/L (R$)': R(m.precoLitro), Lote: m.lote, 'Lançado por': m.autor, ID: m.id,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), 'Combustível');
  XLSX.writeFile(wb, `combustivel_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{rotulo}</Typography>
      <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{valor || '—'}</Typography>
    </Box>
  );
}

function Detalhe({ m, podeEditar, onFechar, onExcluir }: { m: Movimento; podeEditar: boolean; onFechar: () => void; onExcluir: () => void }) {
  const navigate = useNavigate();
  const grade = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 };
  return (
    <Stack spacing={2} sx={{ width: { xs: '100vw', sm: 420 }, p: 2.5 }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Chip size="small" label={TIPOS[m.tipo].rotulo} color={TIPOS[m.tipo].cor} />
        <Typography variant="h6" sx={{ flex: 1 }} noWrap>{m.item || '—'}</Typography>
        <IconButton onClick={onFechar} aria-label="Fechar"><CloseIcon /></IconButton>
      </Stack>
      <Typography variant="body2" color="text.secondary">{m.data ? dataHora.format(m.data) : 'Sem data'}{itemDescricao(m) && ` · ${itemDescricao(m)}`}</Typography>
      <Box sx={grade}>
        <Campo rotulo="Litros" valor={formatarLitrosX10(m.litros)} />
        <Campo rotulo="Valor" valor={m.valor == null ? '' : formatarMoedaCentavos(m.valor)} />
        <Campo rotulo="Medidor" valor={m.tipo === 'saida' ? medidor(m) : ''} />
        <Campo rotulo="ARLA" valor={m.arla ? formatarLitrosX10(m.arla) : ''} />
        <Campo rotulo="Preço por litro" valor={m.precoLitro == null ? '' : formatarMoedaCentavos(m.precoLitro)} />
        <Campo rotulo="Lote" valor={m.lote} />
      </Box>
      <Divider />
      <Box sx={grade}>
        <Campo rotulo="Montante da bomba" valor={montante(m)} />
        <Campo rotulo="Estoque" valor={m.estoqueAntes == null ? '' : `${formatarLitrosX10(m.estoqueAntes)} → ${formatarLitrosX10(m.estoqueFinal)}`} />
      </Box>
      <Divider />
      <Box sx={grade}>
        <Campo rotulo="Motorista/operador" valor={m.operador} />
        <Campo rotulo="Frentista" valor={m.frentista} />
        <Campo rotulo="Obra" valor={m.obra} />
        <Campo rotulo="Local" valor={m.local} />
        <Campo rotulo="Motivo" valor={m.motivo} />
        <Campo rotulo="Lançado por" valor={m.autor} />
      </Box>
      <Campo rotulo="Observação" valor={m.observacao} />
      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>ID {m.id}</Typography>
      {podeEditar && (
        <Stack direction="row" spacing={1}>
          {m.tipo === 'ajuste' && m.data && (
            <Button variant="contained" startIcon={<SwapHorizIcon />} onClick={() => navigate(urlSubstituirAjustes([m.id], m.data as Date))}>Substituir</Button>
          )}
          <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={onExcluir}>Excluir</Button>
        </Stack>
      )}
    </Stack>
  );
}

export default function TabelaCombustivel() {
  const navigate = useNavigate();
  const { data: registros, loading, remove, load } = useCombustivel();
  const podeEditar = editaArea(useAuth().authorizationProfile, 'logistica');
  const { isOnline } = useOnlineStatus();
  const [aba, setAba] = useState<'registros' | 'ajustes'>('registros');
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_PADRAO);
  const [aberto, setAberto] = useState<Movimento | null>(null);
  const [excluir, setExcluir] = useState<Movimento | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const movimentos = useMemo(() => registros.map(movimentoDe), [registros]);
  const recorte = useMemo(() => filtrarPeriodoEBusca(movimentos, filtros, new Date()), [movimentos, filtros]);
  const resumo = useMemo(() => resumir(recorte), [recorte]);
  const linhas = useMemo(() => filtrarTipo(recorte, filtros.tipo), [recorte, filtros.tipo]);
  const ajustesNoHistorico = useMemo(() => movimentos.filter((m) => m.tipo === 'ajuste').length, [movimentos]);
  const mudar = (patch: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...patch }));
  const filtrado = JSON.stringify(filtros) !== JSON.stringify(FILTROS_PADRAO);

  const confirmarExclusao = async () => {
    if (!excluir) return;
    try {
      await remove(excluir.id);
      setSnack('Registro excluído.');
      setAberto(null);
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Não foi possível excluir.');
    } finally {
      setExcluir(null);
    }
  };

  const colunas: GridColDef<Movimento>[] = [
    { field: 'data', headerName: 'Data', width: 130, valueFormatter: (v: Date | null) => (v ? dataHora.format(v) : '—') },
    {
      field: 'tipo', headerName: 'Tipo', width: 130,
      renderCell: ({ row }) => <Chip size="small" variant={row.tipo === 'saida' ? 'outlined' : 'filled'} color={TIPOS[row.tipo].cor} label={TIPOS[row.tipo].rotulo} />,
    },
    {
      field: 'item', headerName: 'Item', minWidth: 150, flex: 1,
      renderCell: ({ row }) => (
        <Stack justifyContent="center" sx={{ height: '100%', lineHeight: 1.2 }}>
          <Typography variant="body2" fontWeight={600} noWrap>{row.item || '—'}</Typography>
          {itemDescricao(row) && <Typography variant="caption" color="text.secondary" noWrap>{itemDescricao(row)}</Typography>}
        </Stack>
      ),
    },
    { field: 'litros', headerName: 'Litros', width: 100, type: 'number', renderCell: ({ row }) => <strong>{formatarLitrosX10(row.litros)}</strong> },
    { field: 'medidor', headerName: 'Medidor', width: 120, sortable: false, valueGetter: (_v, row) => (row.tipo === 'saida' ? medidor(row) : '') },
    { field: 'operador', headerName: 'Motorista/operador', minWidth: 150, flex: 1 },
    { field: 'frentista', headerName: 'Frentista', minWidth: 140, flex: 0.9 },
    { field: 'obra', headerName: 'Obra', minWidth: 170, flex: 1.1 },
    { field: 'motivo', headerName: 'Motivo', minWidth: 150, flex: 1 },
    { field: 'montanteAntes', headerName: 'Montante', width: 190, renderCell: ({ row }) => <Typography variant="body2" color="text.secondary" sx={{ lineHeight: '46px' }}>{montante(row)}</Typography> },
    { field: 'valor', headerName: 'Valor', width: 110, type: 'number', valueFormatter: (v: number | null) => (v == null ? '—' : formatarMoedaCentavos(v)) },
    {
      field: 'observacao', headerName: 'Observação', minWidth: 180, flex: 1.2,
      renderCell: ({ value }) => <Tooltip title={value || ''}><Typography variant="body2" noWrap sx={{ lineHeight: '46px' }}>{value || ''}</Typography></Tooltip>,
    },
  ];

  const cartoes: { titulo: string; valor: string; detalhe: string; tipo: TipoFiltro; cor: 'primary' | 'secondary' | 'warning' }[] = [
    { titulo: 'Saídas', valor: formatarLitrosX10(resumo.saida.litros), detalhe: `${resumo.saida.quantidade} abastecimentos · ${formatarMoedaCentavos(resumo.saida.valor)}`, tipo: 'saida', cor: 'primary' },
    { titulo: 'Ajustes automáticos', valor: formatarLitrosX10(resumo.ajuste.litros), detalhe: `${resumo.ajuste.quantidade} sem abastecimento identificado`, tipo: 'ajuste', cor: 'warning' },
    { titulo: 'Total que saiu da bomba', valor: formatarLitrosX10(resumo.saida.litros + resumo.ajuste.litros), detalhe: 'saídas + ajustes', tipo: 'todos', cor: 'primary' },
    { titulo: 'Entradas', valor: formatarLitrosX10(resumo.entrada.litros), detalhe: `${resumo.entrada.quantidade} compras · ${formatarMoedaCentavos(resumo.entrada.valor)}`, tipo: 'entrada', cor: 'secondary' },
  ];

  return (
    <Stack spacing={2} sx={{ mt: 1 }}>
      {!isOnline && <Alert severity="info">Você está offline. Os dados podem estar desatualizados.</Alert>}

      <Stack direction="row" alignItems="center" spacing={1} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ flex: 1, minHeight: 44 }}>
          <Tab value="registros" label="Registros" sx={{ minHeight: 44 }} />
          <Tab
            value="ajustes"
            sx={{ minHeight: 44 }}
            label={<Stack direction="row" spacing={1} alignItems="center"><span>Ajustes</span>{ajustesNoHistorico > 0 && <Chip size="small" color="warning" label={ajustesNoHistorico} />}</Stack>}
          />
        </Tabs>
        <Tooltip title="Recarregar"><span><IconButton onClick={() => void load()} disabled={loading}><RefreshIcon /></IconButton></span></Tooltip>
        {podeEditar && <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/logistica/combustivel/registros/novo')} sx={{ mb: 0.5 }}>Novo</Button>}
      </Stack>

      {aba === 'ajustes' && <AjustesCombustivel movimentos={movimentos} loading={loading} podeEditar={podeEditar} />}

      {aba === 'registros' && (
        <>
          <Paper sx={{ p: 2 }}>
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  placeholder="Buscar por placa, máquina, motorista, frentista, obra, motivo, observação ou data (dd/mm/aa)"
                  value={filtros.busca}
                  onChange={(e) => mudar({ busca: e.target.value })}
                  size="small"
                  fullWidth
                  slotProps={{
                    input: {
                      startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
                      endAdornment: filtros.busca
                        ? <InputAdornment position="end"><IconButton size="small" onClick={() => mudar({ busca: '' })} aria-label="Limpar busca"><CloseIcon fontSize="small" /></IconButton></InputAdornment>
                        : null,
                    },
                  }}
                />
                <TextField select size="small" label="Período" value={filtros.periodo} onChange={(e) => mudar({ periodo: e.target.value as Periodo })} sx={{ minWidth: 180 }}>
                  {PERIODOS.map((p) => <MenuItem key={p.valor} value={p.valor}>{p.rotulo}</MenuItem>)}
                </TextField>
                {filtros.periodo === 'personalizado' && (
                  <>
                    <TextField size="small" type="date" label="De" value={filtros.de} onChange={(e) => mudar({ de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} sx={{ minWidth: 150 }} />
                    <TextField size="small" type="date" label="Até" value={filtros.ate} onChange={(e) => mudar({ ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} sx={{ minWidth: 150 }} />
                  </>
                )}
              </Stack>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
                <ToggleButtonGroup size="small" exclusive value={filtros.tipo} onChange={(_, v: TipoFiltro | null) => v && mudar({ tipo: v })} sx={{ flexWrap: 'wrap' }}>
                  <ToggleButton value="todos">Todos ({recorte.length})</ToggleButton>
                  {(Object.keys(TIPOS) as TipoMovimento[]).filter((t) => t !== 'fora' || resumo.fora.quantidade > 0).map((t) => (
                    <ToggleButton key={t} value={t}>{TIPOS[t].plural} ({resumo[t].quantidade})</ToggleButton>
                  ))}
                </ToggleButtonGroup>
                <Box sx={{ flex: 1 }} />
                {filtrado && <Button size="small" onClick={() => setFiltros(FILTROS_PADRAO)}>Limpar filtros</Button>}
                <Button size="small" variant="outlined" startIcon={<FileDownloadOutlinedIcon />} disabled={!linhas.length} onClick={() => exportar(linhas)}>
                  Exportar Excel ({linhas.length})
                </Button>
              </Stack>
            </Stack>
          </Paper>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
            {cartoes.map((c) => (
              <Paper
                key={c.titulo}
                onClick={() => mudar({ tipo: c.tipo })}
                sx={{
                  p: 1.5, cursor: 'pointer', borderLeft: 4, borderLeftColor: `${c.cor}.main`,
                  bgcolor: (t) => (filtros.tipo === c.tipo ? alpha(t.palette.secondary.main, 0.08) : undefined),
                }}
              >
                <Typography variant="caption" color="text.secondary">{c.titulo}</Typography>
                <Typography variant="h6" sx={{ lineHeight: 1.3 }}>{c.valor}</Typography>
                <Typography variant="caption" color="text.secondary">{c.detalhe}</Typography>
              </Paper>
            ))}
          </Box>

          <Paper sx={{ height: 'max(460px, calc(100vh - 400px))' }}>
            <DataGrid
              rows={linhas}
              columns={colunas}
              loading={loading}
              localeText={ptBR.components.MuiDataGrid.defaultProps.localeText}
              initialState={{ sorting: { sortModel: [{ field: 'data', sort: 'desc' }] }, pagination: { paginationModel: { pageSize: 50 } } }}
              pageSizeOptions={[25, 50, 100]}
              disableColumnFilter
              disableRowSelectionOnClick
              rowHeight={46}
              onRowClick={({ row }) => setAberto(row)}
              getRowClassName={({ row }) => `tipo-${row.tipo}`}
              sx={{
                border: 0,
                '& .MuiDataGrid-row': { cursor: 'pointer' },
                '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': { outline: 'none' },
                '& .tipo-ajuste': { bgcolor: (t) => alpha(t.palette.warning.main, 0.12) },
                '& .tipo-fora': { bgcolor: (t) => alpha(t.palette.error.main, 0.12) },
              }}
            />
          </Paper>
        </>
      )}

      <Drawer anchor="right" open={!!aberto} onClose={() => setAberto(null)}>
        {aberto && <Detalhe m={aberto} podeEditar={podeEditar} onFechar={() => setAberto(null)} onExcluir={() => setExcluir(aberto)} />}
      </Drawer>

      <Dialog open={!!excluir} onClose={() => setExcluir(null)}>
        <DialogTitle>Excluir registro?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {excluir && `${TIPOS[excluir.tipo].rotulo} de ${excluir.data ? dataHora.format(excluir.data) : 'data desconhecida'} · ${excluir.item || '—'} · ${formatarLitrosX10(excluir.litros)}.`}
            {' '}A exclusão não recalcula o montante nem o estoque da bomba e dos registros seguintes. Para trocar um ajuste por abastecimentos reais, use Substituir.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExcluir(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={() => void confirmarExclusao()}>Excluir</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!snack} onClose={() => setSnack(null)} message={snack} autoHideDuration={4000} />
    </Stack>
  );
}
