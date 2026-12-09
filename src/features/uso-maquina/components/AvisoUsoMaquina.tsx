import { Alert, Button } from '@mui/material';
import { useAuth } from '../../../contexts/AuthContext';
import { useFilaUsos } from '../data/usoFirestore';
import { aguardandoEnvio } from '../domain/enviador';

/** No início de /motorista: a máquina que a pessoa está usando (neste aparelho) e os usos aguardando envio. */
export default function AvisoUsoMaquina() {
  const { currentUser } = useAuth();
  const { locais } = useFilaUsos();
  const emUso = locais.filter((u) => !u.parada && u.inicio.motorista.uid === currentUser?.uid);
  const pendentes = aguardandoEnvio(locais).length;
  if (emUso.length === 0 && pendentes === 0) return null;
  const texto = emUso.length > 0
    ? `Em uso: ${emUso.map((u) => u.inicio.itemFrotaSnapshot.identificador).join(', ')}. Toque em Parar ao terminar.`
    : (pendentes === 1 ? '1 uso de máquina aguardando envio.' : `${pendentes} usos de máquina aguardando envio.`);
  return (
    <Alert severity="warning" action={<Button color="inherit" size="small" href="/motorista/maquina">{emUso.length > 0 ? 'Parar' : 'Ver'}</Button>}>
      {texto}
    </Alert>
  );
}
