import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import Ilustracao from '../components/avisos/Ilustracao';
import { ehAppMotorista } from '../features/saida-chegada/appMotorista';

// Endereço que não existe na WEB (antes, a tela ficava em branco). O cone e a placa de desvio (Ilustracao).
export default function PaginaNaoEncontradaPage() {
  const navigate = useNavigate();
  // No app Motorista instalado, o início é /motorista.
  const inicio = ehAppMotorista() ? '/motorista' : '/';
  return (
    <Box sx={{ minHeight: 'calc(100vh - 72px)', display: 'grid', placeItems: 'center', p: 2 }}>
      <Paper sx={{ p: 3, maxWidth: 560, width: '100%' }} elevation={3}>
        <Stack spacing={2}>
          <Ilustracao aviso="naoEncontrada" />
          <Typography variant="h5" fontWeight={700}>Página não encontrada</Typography>
          <Typography variant="body1">Este endereço não existe. Confira o link ou volte para o início.</Typography>
          <Stack direction="row" justifyContent="flex-end">
            <Button variant="contained" onClick={() => navigate(inicio)}>Ir para o início</Button>
          </Stack>
        </Stack>
      </Paper>
    </Box>
  );
}
