import { useState, useMemo } from 'react';
import { DataGrid, type GridColDef, useGridApiRef } from '@mui/x-data-grid';
import { ptBR } from '@mui/x-data-grid/locales';
import { gridFilteredSortedRowIdsSelector } from '@mui/x-data-grid/hooks/features/filter';
import dayjs from 'dayjs';
import { Button, Stack, IconButton, Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogActions, TextField } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import useCombustivel from '../hooks/useCombustivel';
import { useAuth } from '../contexts/AuthContext';
import { editaArea } from '../services/credenciais';
import * as XLSX from 'xlsx';
import useOnlineStatus from '../hooks/useOnlineStatus';
import { formatarHorimetroX10, formatarKm, formatarLitrosX10 } from '../utils/formatters';
import AjustesCombustivel from './AjustesCombustivel';

type View = 'principal' | 'ajustes';

const EXCEL_KNOWN_COLUMNS = [
  { field: 'id', label: 'ID' },
  { field: 'data', label: 'Data' },
  { field: 'placa', label: 'Placa' },
  { field: 'extra', label: 'Extra' },
  { field: 'motorista', label: 'Motorista' },
  { field: 'km', label: 'KM' },
  { field: 'li', label: 'Montante Inicial' },
  { field: 'qa', label: 'Quantidade Abastecida' },
  { field: 'lf', label: 'Montante Final' },
  { field: 'arla', label: 'Arla' },
  { field: 'para_quem', label: 'Para quem' },
  { field: 'local', label: 'Local' },
  { field: 'obra', label: 'Obra' },
  { field: 'motivo', label: 'Motivo' },
  { field: 'observacao', label: 'Observacao' },
  { field: 'semKm', label: 'Sem KM' },
  { field: 'valorAbastecimento', label: 'Valor abastecimento' },
  { field: 'horimetro', label: 'Horímetro' },
  { field: 'modalidadeAbastecimento', label: 'Modalidade' },
] as const;

const DECIMAL_TENTH_FIELDS = new Set(['li', 'qa', 'lf', 'arla']);
const CENTAVO_FIELDS = new Set(['valorAbastecimento']);
const IGNORED_EXCEL_FIELDS = new Set(['dataJS', 'actions', 'tipo', 'hnf', 'itemFrota', 'obra', 'frentista', 'paraQuem', 'autorLancamento', 'origemPreco']);
const DATE_FIELD_PATTERN = /(data|date|created|updated|criado|alterado|editado|timestamp)/i;
const BR_THOUSANDS_NUMBER_PATTERN = /^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/;
const DATA_GRID_LOCALE_TEXT = ptBR.components.MuiDataGrid.defaultProps.localeText;

function parseKmNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const normalized = BR_THOUSANDS_NUMBER_PATTERN.test(trimmed)
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function TabelaCombustivel() {
  const { data: rows, loading, remove } = useCombustivel();
  const principalGridApiRef = useGridApiRef();
  const isAdmin = editaArea(useAuth().authorizationProfile, 'logistica');
  const { isOnline } = useOnlineStatus();

  const [view, setView] = useState<View>('principal');
  const [snack, setSnack] = useState<string | null>(null);

  const kmFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

  const [exportOpen, setExportOpen] = useState(false);
  const [fromMonth, setFromMonth] = useState(dayjs().format('YYYY-MM'));
  const [toMonth, setToMonth] = useState(dayjs().format('YYYY-MM'));

  async function handleDelete(id: string) {
    try {
      await remove(id);
      setSnack('Excluído');
    } catch (err: any) {
      setSnack(err.message);
    }
  }

  function toDateAny(raw: any): Date | null {
    if (!raw) return null;
    if (typeof raw.toDate === 'function') return raw.toDate();
    if (raw.seconds != null) return new Date(raw.seconds * 1e3 + (raw.nanoseconds ?? 0) / 1e6);
    if (raw._seconds != null) return new Date(raw._seconds * 1e3 + (raw._nanoseconds ?? 0) / 1e6);
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
  }

  const rowsOk = useMemo(() => rows.map(r => {
    const dataJS = toDateAny((r as any).data);
    if (!dataJS) console.log('Data inválida:', r); // só loga quando realmente falhar
    return { ...r, dataJS };
  }), [rows]);

  function monthRange(fromYM: string, toYM: string) {
    const start = dayjs(`${fromYM}-01`).startOf('month').toDate();
    const end = dayjs(`${toYM}-01`).endOf('month').toDate();
    return { start, end };
  }

  function formatExcelValue(field: string, value: any, row: any) {
    if (value === undefined || value === null || value === '') return '';

    const shouldFormatAsDate =
      field === 'data' ||
      DATE_FIELD_PATTERN.test(field) ||
      value instanceof Date ||
      typeof value?.toDate === 'function' ||
      value?.seconds != null ||
      value?._seconds != null;
    const dateValue = shouldFormatAsDate ? (field === 'data' ? row.dataJS : toDateAny(value)) : null;
    if (dateValue) return excelDateFmt.format(dateValue);

    if (typeof value === 'boolean') return value ? 'Sim' : 'Nao';

    if (DECIMAL_TENTH_FIELDS.has(field)) {
      const numberValue = Number(value);
      return Number.isNaN(numberValue) ? value : numberValue / 10;
    }

    if (CENTAVO_FIELDS.has(field)) {
      const numberValue = Number(value);
      return Number.isNaN(numberValue) ? value : numberValue / 100;
    }

    if (typeof value === 'number') return value;
    if (Array.isArray(value)) return value.map((item) => formatExcelValue(field, item, row)).join(', ');
    if (typeof value === 'object') return JSON.stringify(value);

    return value;
  }

  function getExcelFieldValue(field: string, row: Record<string, unknown>) {
    if (field === 'obra') {
      return typeof row.obra === 'string' ? row.obra.trim() : '';
    }
    if (field === 'placa') return row.identificadorSnapshot;
    if (field === 'motorista') return row.frentista;
    if (field === 'para_quem') return row.paraQuem;
    if (field === 'qa') return row.quantidadeAbastecida;
    if (field === 'li') return row.montanteAntes;
    if (field === 'lf') return row.montanteAposMovimento;
    return row[field];
  }

  function getFilteredPrincipalRows() {
    const api = principalGridApiRef.current;
    if (!api) return rowsOk;

    try {
      const filteredSortedIds = gridFilteredSortedRowIdsSelector(principalGridApiRef);
      return filteredSortedIds
        .map((id) => api.getRow(id))
        .filter(Boolean) as any[];
    } catch {
      return rowsOk;
    }
  }

  function buildExcelColumns(exportRows: any[]) {
    const knownFields = new Set(EXCEL_KNOWN_COLUMNS.map((column) => column.field));
    const extraFields = Array.from(
      exportRows.reduce((fields, row) => {
        Object.keys(row).forEach((field) => {
          if (!knownFields.has(field) && !IGNORED_EXCEL_FIELDS.has(field)) {
            fields.add(field);
          }
        });
        return fields;
      }, new Set<string>()),
    ).sort((a, b) => a.localeCompare(b));

    return [
      ...EXCEL_KNOWN_COLUMNS,
      ...extraFields.map((field) => ({ field, label: field })),
    ];
  }

  function formatKmValue(value: unknown) {
    const numericValue = parseKmNumber(value);
    if (numericValue !== null) return kmFormatter.format(numericValue);
    if (typeof value === 'string' && value.trim()) return value.trim();
    return '—';
  }

  function exportExcel() {
    // validação simples
    if (fromMonth > toMonth) {
      alert('Mês inicial não pode ser maior que o final.');
      return;
    }

    const { start, end } = monthRange(fromMonth, toMonth);
    const sourceRows: any[] = view === 'principal' ? getFilteredPrincipalRows() : rowsOk;

    // usa seus rows já normalizados (rowsOk)
    const rowsFiltrados = sourceRows.filter(r =>
      r.dataJS && r.dataJS >= start && r.dataJS <= end
    );

    // mapeia para objetos “planos” (Excel)
    const excelColumns = buildExcelColumns(rowsFiltrados);
    const dataForExcel = rowsFiltrados.map((r: any) => (
      excelColumns.reduce<Record<string, any>>((acc, column) => {
        acc[column.label] = formatExcelValue(column.field, getExcelFieldValue(column.field, r), r);
        return acc;
      }, {})
    ));

    // cria workbook e planilha
    const ws = XLSX.utils.json_to_sheet(dataForExcel);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Combustível');

    // salva arquivo
    const nome = `combustivel_${fromMonth}_a_${toMonth}.xlsx`;
    XLSX.writeFile(wb, nome);

    setExportOpen(false);
  }

  const dateFmt = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit'
  });

  const excelDateFmt = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });

  const colunas: GridColDef[] = [
    { field: 'tipo', headerName: 'Tipo', minWidth: 90, flex: .6, valueGetter: (_v, row) => row.foraDoContrato ? 'Fora do contrato' : row.schema === 'entrada-v2' ? 'Entrada' : 'Saída' },
    {
      field: 'dataJS',
      headerName: 'Data',
      minWidth: 160,
      flex: 1.2,
      renderCell: (params) => {
        const v = params.row.dataJS as Date | null;
        return v ? dateFmt.format(v) : '—';
      },
      sortComparator: (a, b) => {
        const ta = a instanceof Date ? a.getTime() : 0;
        const tb = b instanceof Date ? b.getTime() : 0;
        return ta - tb;
      },
    },
    {
      field: 'lf',
      headerName: 'Montante Final',
      minWidth: 120,
      flex: 1,
      renderCell: (params) => {
        const value = params?.value;
        if (value === null || value === undefined || isNaN(Number(value))) return '—';
        return formatarLitrosX10(value);
      },
    },
    {
      field: 'qa',
      headerName: 'Qnt. Abastecida',
      minWidth: 120,
      flex: 1,
      renderCell: (params) => {
        const value = params?.value;
        if (value === null || value === undefined || isNaN(Number(value))) return '—';
        return formatarLitrosX10(value);
      },
    },
    {
      field: 'li',
      headerName: 'Montante Inicial',
      minWidth: 120,
      flex: 1,
      renderCell: (params) => {
        const value = params?.value;
        if (value === null || value === undefined || isNaN(Number(value))) return '—';
        return formatarLitrosX10(value);
      },
    },
    {
      field: 'arla',
      headerName: 'Arla',
      minWidth: 80,
      flex: 1,
      renderCell: (params) => {
        const value = params?.value;
        if (value === null || value === undefined || isNaN(Number(value))) return '—';
        return formatarLitrosX10(value);
      },
    },
    { field: 'motorista', headerName: 'Frentista', minWidth: 150, flex: 1.2 },
    { field: 'para_quem', headerName: 'Operador', minWidth: 150, flex: 1.2 },
    { field: 'autorLancamento', headerName: 'Autor lançamento', minWidth: 160, flex: 1.2 },
    { field: 'placa', headerName: 'Placa', minWidth: 120, flex: 1 },
    { field: 'extra', headerName: 'Extra', minWidth: 170, flex: 1.2 },
    { field: 'itemFrotaTipo', headerName: 'Tipo frota', minWidth: 110, flex: .8, valueGetter: (_v, row) => row.itemFrotaTipo === 'veiculo' ? 'Veículo' : row.itemFrotaTipo === 'maquina' ? 'Máquina' : '' },
    { field: 'modalidadeAbastecimento', headerName: 'Modalidade', minWidth: 110, flex: .8, valueGetter: (_v, row) => row.modalidadeAbastecimento === 'galao' ? 'Galão' : row.modalidadeAbastecimento === 'direto' ? 'Direto' : '' },
    {
      field: 'km',
      headerName: 'KM',
      minWidth: 100,
      flex: 0.8,
      renderCell: ({ value, row }) => row.itemFrotaTipo === 'maquina' ? '—' : formatarKm(value),
      sortComparator: (a, b) => {
        const aNumber = parseKmNumber(a);
        const bNumber = parseKmNumber(b);
        if (aNumber !== null && bNumber !== null) return aNumber - bNumber;
        if (aNumber !== null) return 1;
        if (bNumber !== null) return -1;
        return String(a ?? '').localeCompare(String(b ?? ''));
      },
    },
    { field: 'horimetro', headerName: 'Horímetro', minWidth: 110, flex: .8, renderCell: ({ value, row }) => row.itemFrotaTipo === 'maquina' ? formatarHorimetroX10(value) : '—' },
    { field: 'local', headerName: 'Destino', minWidth: 180, flex: 1.5 },
    { field: 'motivo', headerName: 'Motivo', minWidth: 200, flex: 1.5 },
    { field: 'observacao', headerName: 'Obs', minWidth: 220, flex: 2 },
  ];

  if (isAdmin) {
    colunas.push({
      field: 'actions',
      headerName: 'Excluir',
      width: 80,
      renderCell: (params) => (
        <IconButton onClick={() => handleDelete(params.row.id)}>
          <DeleteIcon />
        </IconButton>
      ),
    });
  }

  
  return (
    <>
      {!isOnline && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Você está offline. Os dados exibidos podem estar em cache e novas alterações serão sincronizadas quando a conexão voltar.
        </Alert>
      )}
      <Stack direction="row" spacing={2} mt={2}>
        {isAdmin && (
          <Button variant="contained" href="/logistica/combustivel/registros/novo" sx={{ mb: 1 }}>
            Novo
          </Button>
        )}
        <Button
          variant={view === 'principal' ? 'contained' : 'outlined'}
          onClick={() => setView('principal')}
        >
          Principal
        </Button>
        <Button
          variant={view === 'ajustes' ? 'contained' : 'outlined'}
          onClick={() => setView('ajustes')}
        >
          Ajustes
        </Button>
      </Stack>

      {view === 'principal' && (
        <div style={{ height: 700, width: '100%' }}>
          <DataGrid
            apiRef={principalGridApiRef}
            rows={rowsOk}
            columns={colunas}
            localeText={DATA_GRID_LOCALE_TEXT}
            loading={loading}
            getRowId={(row) => row.id}
            disableRowSelectionOnClick
            density="compact"
            getRowHeight={() => 'auto'}
            initialState={{ sorting: { sortModel: [{ field: 'dataJS', sort: 'desc' }] } }}
            getRowClassName={({ row }) =>
              (row as any).foraDoContrato || (row as any).para_quem === 'ERRO' ? 'row-error' : ''
            }
            sx={{
              '& .row-error': { bgcolor: 'rgba(255,0,0,0.6)' },
            }}
          />
        </div>
      )}


      {view === 'ajustes' && <AjustesCombustivel rows={rowsOk} loading={loading} podeEditar={isAdmin} />}

      <Stack direction="row" spacing={2} mt={2}>
        <Button variant="outlined" onClick={() => setExportOpen(true)} sx={{ mb: 1, ml: 1 }}>
          Exportar Excel
        </Button>
      </Stack>

      <Snackbar
        open={!!snack}
        onClose={() => setSnack(null)}
        message={snack}
        autoHideDuration={4000}
      />

      <Dialog open={exportOpen} onClose={() => setExportOpen(false)}>
        <DialogTitle>Exportar para Excel</DialogTitle>
        <DialogContent>
          <Stack direction="row" spacing={2} mt={1}>
            <TextField
              type="month"
              label="Mês inicial"
              value={fromMonth}
              onChange={(e) => setFromMonth(e.target.value)}
              InputLabelProps={{ shrink: true }}
              slotProps={{ htmlInput: { lang: 'pt-BR' } }}
            />
            <TextField
              type="month"
              label="Mês final"
              value={toMonth}
              onChange={(e) => setToMonth(e.target.value)}
              InputLabelProps={{ shrink: true }}
              slotProps={{ htmlInput: { lang: 'pt-BR' } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExportOpen(false)}>Cancelar</Button>
          <Button variant="contained" onClick={exportExcel}>Exportar</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
