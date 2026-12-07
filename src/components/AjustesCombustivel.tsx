import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataGrid, type GridColDef, type GridRowSelectionModel } from '@mui/x-data-grid';
import { ptBR } from '@mui/x-data-grid/locales';
import { Alert, Button, Paper, Stack, Tooltip, Typography } from '@mui/material';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { formatarLitrosX10 } from '../utils/formatters';
import { urlSubstituirAjustes, type Movimento } from '../utils/combustivelRegistros';

// Aba Ajustes de /logistica/combustivel/registros: os ajustes automáticos de montante ainda no histórico; um ou mais
// seguidos são substituídos pelos abastecimentos reais em /registros/novo (The Manuscript, 03_APLICACAO_WEB/03_COMBUSTIVEL.md).

const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const vazia: GridRowSelectionModel = { type: 'include', ids: new Set() };

export default function AjustesCombustivel({ movimentos, loading, podeEditar }: { movimentos: Movimento[]; loading: boolean; podeEditar: boolean }) {
  const navigate = useNavigate();
  const [selecao, setSelecao] = useState<GridRowSelectionModel>(vazia);
  const historico = useMemo(() => movimentos.filter((m) => m.data).sort((a, b) => (a.data as Date).getTime() - (b.data as Date).getTime()), [movimentos]);
  const ajustes = useMemo(() => historico.filter((m) => m.tipo === 'ajuste').reverse(), [historico]);
  const total = ajustes.reduce((soma, a) => soma + (a.litros ?? 0), 0);

  const escolhidos = useMemo(() => {
    const ids = selecao.type === 'include' ? selecao.ids : new Set(ajustes.filter((a) => !selecao.ids.has(a.id)).map((a) => a.id));
    return historico.map((m, index) => ({ m, index })).filter(({ m }) => ids.has(m.id));
  }, [selecao, ajustes, historico]);
  const seguidos = escolhidos.every(({ index }, i) => i === 0 || index === escolhidos[i - 1].index + 1);
  const litrosEscolhidos = escolhidos.reduce((soma, { m }) => soma + (m.litros ?? 0), 0);

  const colunas: GridColDef<Movimento>[] = [
    { field: 'data', headerName: 'Data', width: 140, valueFormatter: (v: Date | null) => (v ? dataHora.format(v) : '—') },
    { field: 'litros', headerName: 'Litros', width: 100, type: 'number', renderCell: ({ row }) => <strong>{formatarLitrosX10(row.litros)}</strong> },
    { field: 'montanteAntes', headerName: 'Montante', width: 200, valueGetter: (_v, row) => `${formatarLitrosX10(row.montanteAntes)} → ${formatarLitrosX10(row.montanteFinal)}` },
    { field: 'autor', headerName: 'Chamado aberto por', minWidth: 180, flex: 1 },
    {
      field: 'observacao', headerName: 'Observação', minWidth: 260, flex: 2,
      renderCell: ({ value }) => <Tooltip title={value || ''}><Typography variant="body2" noWrap sx={{ lineHeight: '46px' }}>{value || ''}</Typography></Tooltip>,
    },
  ];

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
          <Stack sx={{ flex: 1 }}>
            <Typography variant="subtitle1" fontWeight={600}>
              {ajustes.length} {ajustes.length === 1 ? 'ajuste' : 'ajustes'} no histórico · {formatarLitrosX10(total)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              O app grava um ajuste quando o montante da bomba passa do sistema e ninguém sabe quem abasteceu.
              {podeEditar && ' Marque um ajuste, ou vários seguidos, e clique em Substituir para lançar os abastecimentos reais no lugar deles.'}
            </Typography>
          </Stack>
          {podeEditar && (
            <Button
              variant="contained"
              startIcon={<SwapHorizIcon />}
              disabled={!escolhidos.length || !seguidos}
              onClick={() => navigate(urlSubstituirAjustes(escolhidos.map(({ m }) => m.id), escolhidos[0].m.data as Date))}
            >
              {escolhidos.length ? `Substituir ${escolhidos.length > 1 ? `${escolhidos.length} ajustes` : 'ajuste'} (${formatarLitrosX10(litrosEscolhidos)})` : 'Substituir'}
            </Button>
          )}
        </Stack>
        {escolhidos.length > 1 && !seguidos && (
          <Alert severity="warning" sx={{ mt: 2 }}>Só dá para juntar ajustes seguidos, sem outro registro entre eles.</Alert>
        )}
      </Paper>
      <Paper sx={{ height: 'max(460px, calc(100vh - 330px))' }}>
        <DataGrid
          rows={ajustes}
          columns={colunas}
          localeText={ptBR.components.MuiDataGrid.defaultProps.localeText}
          loading={loading}
          checkboxSelection={podeEditar}
          rowSelectionModel={selecao}
          onRowSelectionModelChange={setSelecao}
          disableColumnFilter
          rowHeight={46}
          sx={{ border: 0 }}
        />
      </Paper>
    </Stack>
  );
}
