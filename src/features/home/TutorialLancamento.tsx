import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MobileStepper, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import type { Lancamento } from './lancamentos';

// Tutorial de um lançamento: um passo por vez, com Voltar/Próximo; no fim, "Abrir a tela" (quando há rota) ou "Entendi".
export default function TutorialLancamento({ lancamento, onClose }: { lancamento: Lancamento | null; onClose: () => void }) {
  const navigate = useNavigate();
  const [passo, setPasso] = useState(0);
  const total = lancamento?.passos.length ?? 0;
  const atual = lancamento?.passos[Math.min(passo, Math.max(total - 1, 0))];
  const fechar = () => { onClose(); setPasso(0); };
  const ultimo = passo >= total - 1;

  return (
    <Dialog open={Boolean(lancamento)} onClose={fechar} fullWidth maxWidth="xs">
      <DialogTitle sx={{ pr: 6 }}>
        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontWeight: 700 }}>Como usar · Novo recurso</Typography>
        {lancamento?.titulo}
        <IconButton aria-label="Fechar" onClick={fechar} sx={{ position: 'absolute', right: 8, top: 8 }}><CloseRoundedIcon /></IconButton>
      </DialogTitle>
      <DialogContent>
        {atual && (
          <Box sx={{ minHeight: 120 }}>
            <Typography sx={{ fontWeight: 700, mb: 0.75 }}>{passo + 1}. {atual.titulo}</Typography>
            <Typography variant="body2" color="text.secondary">{atual.texto}</Typography>
          </Box>
        )}
        <MobileStepper variant="dots" steps={total} position="static" activeStep={passo} sx={{ bgcolor: 'transparent', justifyContent: 'center', px: 0 }}
          backButton={null} nextButton={null} />
      </DialogContent>
      <DialogActions>
        <Button disabled={passo === 0} onClick={() => setPasso((p) => p - 1)}>Voltar</Button>
        <Box sx={{ flex: 1 }} />
        {!ultimo && <Button variant="contained" onClick={() => setPasso((p) => p + 1)}>Próximo</Button>}
        {ultimo && lancamento?.rota && <Button variant="contained" onClick={() => { const rota = lancamento.rota!; fechar(); navigate(rota); }}>Abrir a tela</Button>}
        {ultimo && !lancamento?.rota && <Button variant="contained" onClick={fechar}>Entendi</Button>}
      </DialogActions>
    </Dialog>
  );
}
