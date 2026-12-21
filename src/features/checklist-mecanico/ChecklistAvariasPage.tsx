import { useEffect, useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import LoadingFallback from '../../components/LoadingFallback';
import { obterChecklist } from '../../services/checklists.service';
import PaginaMotorista from '../saida-chegada/components/PaginaMotorista';
import EncaminharAvarias from './components/EncaminharAvarias';
import { listarPendentes } from './data/armazenamentoLocal';
import { avariasDoChecklist, avariasDoPendente, type ChecklistDasAvarias } from './domain/avarias';

/**
 * /motorista/checklist/avarias/:id: ao concluir um checklist com avaria, "O que fazer com as avarias?" (2026-12-17). Lê o
 * checklist deste aparelho (ainda na fila) ou, já enviado, do servidor. Concluir volta ao início do Checklist.
 */
export default function ChecklistAvariasPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [checklist, setChecklist] = useState<ChecklistDasAvarias | null | undefined>(undefined);

  useEffect(() => {
    let ativo = true;
    (async () => {
      const local = (await listarPendentes().catch(() => [])).find((p) => p.rascunho.id === id);
      if (local) return avariasDoPendente(local);
      const c = await obterChecklist(id);
      return c ? avariasDoChecklist(c) : null;
    })()
      .then((c) => ativo && setChecklist(c))
      .catch((e) => { console.error('Avarias: falha ao carregar', e); if (ativo) setChecklist(null); });
    return () => { ativo = false; };
  }, [id]);

  const concluir = () => navigate('/motorista/checklist', { replace: true, state: { aviso: 'Checklist concluído. O envio continua em seguida.' } });

  return (
    <PaginaMotorista>
      <Stack spacing={2}>
        <Typography variant="h5" fontWeight={800}>O que fazer com as avarias?</Typography>
        {checklist === undefined && <LoadingFallback />}
        {checklist === null && <Alert severity="warning">Não foi possível abrir as avarias. Dá para fazer depois, pelo Histórico.</Alert>}
        {checklist && (
          <>
            <Typography color="text.secondary">
              Para cada avaria, abra um pedido de compra (se precisa de peça) e/ou agende a manutenção (para arrumar). Se não for agora,
              dá para fazer depois, no Histórico do checklist.
            </Typography>
            <EncaminharAvarias checklist={checklist} />
          </>
        )}
        <Button variant="contained" size="large" onClick={concluir}>Concluir</Button>
      </Stack>
    </PaginaMotorista>
  );
}
