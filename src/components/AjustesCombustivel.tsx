import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataGrid, type GridColDef, type GridRowSelectionModel } from '@mui/x-data-grid';
import { ptBR } from '@mui/x-data-grid/locales';
import { Alert, Button, Stack, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { AJUSTE_MOTIVO } from '../utils/combustivelLancamento';
import { formatarLitrosX10 } from '../utils/formatters';

// Aba Ajustes de /logistica/combustivel/registros: os ajustes automáticos de montante ainda no histórico; um ou mais
// seguidos são substituídos pelos abastecimentos reais em /registros/novo (The Manuscript, 03_APLICACAO_WEB/03_COMBUSTIVEL.md).
type Linha = { id: string; dataJS: Date | null; motivo?: string; isFuelOutput?: boolean };

const dataFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const litros = (value: unknown) => (typeof value === 'number' ? formatarLitrosX10(value) : '—');
const vazia: GridRowSelectionModel = { type: 'include', ids: new Set() };

/** Data do formulário: o minuto do primeiro ajuste, ou o anterior se o ajuste caiu no segundo zero (tem de ficar antes dele). */
function dataAntesDe(data: Date) {
  const minuto = dayjs(data).startOf('minute');
  return (minuto.valueOf() === data.getTime() ? minuto.subtract(1, 'minute') : minuto).format('YYYY-MM-DDTHH:mm');
}

export default function AjustesCombustivel({ rows, loading, podeEditar }: { rows: Linha[]; loading: boolean; podeEditar: boolean }) {
  const navigate = useNavigate();
  const [selecao, setSelecao] = useState<GridRowSelectionModel>(vazia);
  const historico = useMemo(() => rows.filter((r) => r.dataJS).sort((a, b) => (a.dataJS as Date).getTime() - (b.dataJS as Date).getTime()), [rows]);
  const ajustes = useMemo(() => historico.filter((r) => r.motivo === AJUSTE_MOTIVO && r.isFuelOutput !== false).reverse(), [historico]);

  const escolhidos = useMemo(() => {
    const ids = selecao.type === 'include' ? selecao.ids : new Set(ajustes.filter((a) => !selecao.ids.has(a.id)).map((a) => a.id));
    return historico.map((r, index) => ({ r, index })).filter(({ r }) => ids.has(r.id));
  }, [selecao, ajustes, historico]);
  const seguidos = escolhidos.every(({ index }, i) => i === 0 || index === escolhidos[i - 1].index + 1);

  const substituir = () => {
    const ids = escolhidos.map(({ r }) => r.id).join(',');
    navigate(`/logistica/combustivel/registros/novo?ajustes=${ids}&data=${dataAntesDe(escolhidos[0].r.dataJS as Date)}`);
  };

  const colunas: GridColDef[] = [
    { field: 'dataJS', headerName: 'Data', minWidth: 150, flex: 1, renderCell: ({ row }) => (row.dataJS ? dataFmt.format(row.dataJS) : '—'), sortComparator: (a, b) => (a?.getTime?.() ?? 0) - (b?.getTime?.() ?? 0) },
    { field: 'qa', headerName: 'Litros', minWidth: 100, flex: 0.7, renderCell: ({ value }) => litros(value) },
    { field: 'li', headerName: 'Montante inicial', minWidth: 130, flex: 1, renderCell: ({ value }) => litros(value) },
    { field: 'lf', headerName: 'Montante final', minWidth: 130, flex: 1, renderCell: ({ value }) => litros(value) },
    { field: 'autorLancamento', headerName: 'Chamado aberto por', minWidth: 180, flex: 1.2 },
    { field: 'observacao', headerName: 'Obs', minWidth: 260, flex: 2 },
  ];

  return (
    <Stack spacing={1} mt={2}>
      <Typography variant="body2" color="text.secondary">
        O app grava um ajuste quando o montante da bomba passa do sistema e ninguém sabe quem abasteceu.
        {podeEditar && ' Marque um ajuste, ou vários seguidos, e clique em Substituir para lançar os abastecimentos reais no lugar deles.'}
      </Typography>
      {podeEditar && (
        <Stack direction="row" spacing={2} alignItems="center">
          <Button variant="contained" disabled={!escolhidos.length || !seguidos} onClick={substituir}>
            {escolhidos.length > 1 ? `Substituir ${escolhidos.length} ajustes` : 'Substituir'}
          </Button>
          {escolhidos.length > 1 && !seguidos && (
            <Alert severity="warning" sx={{ py: 0 }}>Só dá para juntar ajustes seguidos, sem outro registro entre eles.</Alert>
          )}
        </Stack>
      )}
      <div style={{ height: 600, width: '100%' }}>
        <DataGrid
          rows={ajustes}
          columns={colunas}
          localeText={ptBR.components.MuiDataGrid.defaultProps.localeText}
          loading={loading}
          checkboxSelection={podeEditar}
          rowSelectionModel={selecao}
          onRowSelectionModelChange={setSelecao}
          density="compact"
          getRowHeight={() => 'auto'}
        />
      </div>
    </Stack>
  );
}
