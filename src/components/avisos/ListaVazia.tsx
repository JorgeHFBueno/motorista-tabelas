import { Stack, Typography } from '@mui/material';
import { GridOverlay, useGridApiContext } from '@mui/x-data-grid';
import Ilustracao from './Ilustracao';

// Tabelas (DataGrid) sem linhas: a prancheta em branco com a lupa (Ilustracao) sobre a mensagem da própria tabela (noRowsLabel ou,
// com filtro, noResultsOverlayLabel). Ligadas a todas as tabelas pelo tema (ledurTheme.ts).
function Vazia({ chave }: { chave: 'noRowsLabel' | 'noResultsOverlayLabel' }) {
  const api = useGridApiContext();
  return (
    <GridOverlay>
      <Stack spacing={1} alignItems="center">
        <Ilustracao aviso="vazio" pixel={3} />
        <Typography variant="body2" color="text.secondary">{api.current.getLocaleText(chave)}</Typography>
      </Stack>
    </GridOverlay>
  );
}

export const SemLinhas = () => <Vazia chave="noRowsLabel" />;
export const SemResultados = () => <Vazia chave="noResultsOverlayLabel" />;
