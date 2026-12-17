import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, IconButton, Stack, Typography } from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea, veArea } from '../../services/credenciais';
import { fundoSuave, TEXTO_MARINHO } from '../../theme/cores';
import { COR_LANCAMENTO, EVENTO_VISTOS, LANCAMENTOS, lancamentoEmDestaque, lancamentosPara, lerVistos, marcarVisto, type Lancamento } from './lancamentos';
import TutorialLancamento from './TutorialLancamento';

// Destaque único no topo da Home: o lançamento mais novo que a pessoa ainda não viu (até 30 dias). Some quando ela abre
// o "Como usar" ou dispensa; a escolha fica neste navegador (lancamentos.ts).
export default function DestaqueLancamento() {
  const { authorizationProfile } = useAuth();
  const [vistos, setVistos] = useState(lerVistos);
  const [tutorial, setTutorial] = useState<Lancamento | null>(null);
  useEffect(() => {
    const recarregar = () => setVistos(lerVistos());
    window.addEventListener(EVENTO_VISTOS, recarregar);
    return () => window.removeEventListener(EVENTO_VISTOS, recarregar);
  }, []);
  const destaque = useMemo(
    () => lancamentoEmDestaque(lancamentosPara(LANCAMENTOS, (a) => veArea(authorizationProfile, a), (a) => editaArea(authorizationProfile, a)), vistos),
    [authorizationProfile, vistos],
  );
  const ver = (l: Lancamento) => setVistos(marcarVisto(l.id));

  return (
    <>
      {destaque && (
        <Card elevation={1} sx={{ mb: 3, p: { xs: 1.5, sm: 2 }, borderLeft: `4px solid ${COR_LANCAMENTO}`, bgcolor: fundoSuave('#FDF6EA', '#E79A25', 14) }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 2 }} alignItems={{ sm: 'center' }}>
            <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ flex: 1, minWidth: 0, color: TEXTO_MARINHO }}>
              <Box sx={{ display: 'flex', color: COR_LANCAMENTO, mt: 0.25 }}><AutoAwesomeOutlinedIcon /></Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700 }}>Novo recurso: {destaque.titulo}</Typography>
                <Typography variant="body2" color="text.secondary">{destaque.resumo}</Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ alignSelf: { xs: 'flex-end', sm: 'center' } }}>
              <Button variant="contained" size="small" onClick={() => { ver(destaque); setTutorial(destaque); }}>Como usar</Button>
              <IconButton aria-label="Dispensar" size="small" onClick={() => ver(destaque)}><CloseRoundedIcon fontSize="small" /></IconButton>
            </Stack>
          </Stack>
        </Card>
      )}
      <TutorialLancamento lancamento={tutorial} onClose={() => setTutorial(null)} />
    </>
  );
}
