import { useColorScheme } from '@mui/material/styles';
import type { Layout } from 'plotly.js';

// Modo noturno nos gráficos do Plotly (FrotaCharts, FrotaAnalyticsPanel, FrotaKpiTestes): fundo transparente sobre o card,
// textos claros e grade escura, por template (vale para todos os eixos). No claro, o padrão do Plotly de sempre.
const EIXO = { gridcolor: '#2A3642', zerolinecolor: '#34424F', linecolor: '#34424F' };
const NOTURNO: Partial<Layout> = {
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: { color: '#E6ECF1' },
  xaxis: EIXO,
  yaxis: EIXO,
  modebar: { bgcolor: 'rgba(0,0,0,0)', color: '#A3B0BC', activecolor: '#E6ECF1' },
};

/** Espalhe no layout do gráfico: `layout={{ ...plotlyNoturno, ... }}`. */
export function usePlotlyNoturno(): Partial<Layout> {
  const { mode } = useColorScheme();
  return mode === 'dark' ? { template: { layout: NOTURNO } } : {};
}
