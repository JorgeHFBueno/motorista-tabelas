import { Stack, Typography } from '@mui/material';
import Ilustracao from './avisos/Ilustracao';

// Carregando do sistema: páginas, validação de acesso e o Friday. Enquanto espera, a ponte e o galpão se montam (Ilustracao).
export default function LoadingFallback({ label }: { label?: string }) {
  return (
    <Stack spacing={1} alignItems="center" justifyContent="center" p={3} role="status">
      <Ilustracao aviso="carregando" pixel={3} />
      <Typography variant="body2">{label ?? 'Carregando...'}</Typography>
    </Stack>
  );
}
