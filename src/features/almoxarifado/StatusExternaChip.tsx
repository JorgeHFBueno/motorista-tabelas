import { Chip } from '@mui/material';
import { STATUS_EXTERNA, type StatusExterna } from './manutencoesDominio';

const COR = { aguardando: 'warning', enviado: 'secondary', reparado: 'success', lixo: 'default' } as const;

export default function StatusExternaChip({ status }: { status: StatusExterna }) {
  return <Chip size="small" color={COR[status]} label={STATUS_EXTERNA[status]} />;
}
