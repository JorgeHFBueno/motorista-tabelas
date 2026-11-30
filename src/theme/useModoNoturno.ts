import { useColorScheme } from '@mui/material/styles';

// Liga e desliga o modo noturno (salvo neste navegador, em ledur:tema). Sem escolha, claro.
export function useModoNoturno() {
  const { mode, setMode } = useColorScheme();
  const noturno = mode === 'dark';
  return { noturno, alternar: () => setMode(noturno ? 'light' : 'dark') };
}
