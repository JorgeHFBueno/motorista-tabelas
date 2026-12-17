import { Tab, Tabs } from '@mui/material';
import { Link, useLocation } from 'react-router-dom';

// Mecânica › Registros (2026-12-17; no mesmo dia, "Checklists e Manutenções"): um item do menu, três abas (a Lista Rápida
// desde o mesmo dia). Cada aba é a sua rota (/mecanica/checklists, /mecanica/manutencoes e /mecanica/lista-rapida), com os seus filtros na URL; trocar de aba limpa os filtros da outra.
const ABAS = [
  { rota: '/mecanica/checklists', rotulo: 'Checklists' },
  { rota: '/mecanica/manutencoes', rotulo: 'Manutenções' },
  { rota: '/mecanica/lista-rapida', rotulo: 'Lista Rápida' },
] as const;

export default function AbasRegistrosMecanica() {
  const { pathname } = useLocation();
  const atual = ABAS.find((a) => pathname.startsWith(a.rota))?.rota ?? ABAS[0].rota;
  return (
    <Tabs value={atual} aria-label="Registros da Mecânica" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
      {ABAS.map((a) => <Tab key={a.rota} value={a.rota} label={a.rotulo} component={Link} to={a.rota} />)}
    </Tabs>
  );
}
