// Colunas das grades do Cronograma Mecânica (Lista, Em aberto, Por veículo e Por status).
import { Box, Typography } from '@mui/material';
import { exibirDia, type Dia } from '../revisao/domain/registro';
import { CelulaTarefa, PilulaStatus, Prioridade, type Coluna } from './componentes';
import { diasAberta, type Grupo, type Linha, type StatusExibido } from './tarefasDominio';

const texto = (t: string) => <Typography variant="body2" noWrap title={t}>{t || '—'}</Typography>;
const dia = (d: Dia | null) => texto(d ? exibirDia(d) : '');

export const colunasLista = (): Coluna<Linha>[] => [
  { titulo: 'Tarefa', largura: 'minmax(260px, 3fr)', render: (l) => <CelulaTarefa l={l} /> },
  { titulo: 'Status', largura: 'minmax(150px, 1.2fr)', render: (l) => <PilulaStatus status={l.status} /> },
  { titulo: 'Prioridade', largura: 'minmax(100px, 0.8fr)', render: (l) => <Prioridade p={l.prioridade} /> },
  { titulo: 'Mecânico', largura: 'minmax(130px, 1fr)', render: (l) => texto(l.mecanicos.join(', ')) },
  { titulo: 'Data', largura: '100px', render: (l) => dia(l.dia) },
  { titulo: 'Desde', largura: '100px', render: (l) => dia(l.desde) },
  { titulo: 'Feita em', largura: '100px', render: (l) => dia(l.concluidaEm) },
];

export const colunasEmAberto = (hoje: Dia): Coluna<Linha>[] => [
  { titulo: 'Tarefa', largura: 'minmax(260px, 3fr)', render: (l) => <CelulaTarefa l={l} /> },
  { titulo: 'Prioridade', largura: 'minmax(100px, 0.8fr)', render: (l) => <Prioridade p={l.prioridade} /> },
  { titulo: 'Status', largura: 'minmax(150px, 1.2fr)', render: (l) => <PilulaStatus status={l.status} /> },
  {
    titulo: 'Aberta há', largura: '110px', centro: true, render: (l) => {
      const n = diasAberta(l, hoje);
      return <Typography variant="body2" sx={{ fontWeight: n > 30 ? 700 : 400, color: n > 30 ? 'error.main' : 'text.primary' }}>{n === 0 ? 'hoje' : `${n} ${n === 1 ? 'dia' : 'dias'}`}</Typography>;
    },
  },
  { titulo: 'Mecânico', largura: 'minmax(130px, 1fr)', render: (l) => texto(l.mecanicos.join(', ')) },
];

const numero = (n: number, destaque = false) => <Typography variant="body2" sx={{ fontWeight: destaque && n > 0 ? 700 : 400 }}>{n}</Typography>;

export const colunasGrupo = (titulo: string, status = false): Coluna<Grupo>[] => [
  {
    titulo, largura: 'minmax(240px, 3fr)', render: (g) => (status
      ? <PilulaStatus status={g.chave as StatusExibido} />
      : (
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 700 }} noWrap>{g.rotulo}</Typography>
          {g.detalhe && <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>{g.detalhe}</Typography>}
        </Box>
      )),
  },
  { titulo: 'Abertas', largura: '110px', centro: true, render: (g) => numero(g.abertas, true) },
  { titulo: 'Feitas no mês', largura: '130px', centro: true, render: (g) => numero(g.feitasNoMes) },
  { titulo: 'Total', largura: '90px', centro: true, render: (g) => numero(g.total) },
];
