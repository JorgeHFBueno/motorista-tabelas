import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Container, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Stack, Typography } from '@mui/material';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useLocation, useParams } from 'react-router-dom';
import EncaminharAvarias from '../features/checklist-mecanico/components/EncaminharAvarias';
import { avariasDoChecklist } from '../features/checklist-mecanico/domain/avarias';
import { htmlDoChecklist } from '../features/checklist-mecanico/domain/checklistImpresso';
import { useTituloPagina } from '../components/cabecalhoPagina';
import SalvarFoto from '../components/SalvarFoto';
import { obterChecklist, urlDaFoto, type Checklist, type ChecklistFoto, type ChecklistItem, type ChecklistStatus } from '../services/checklists.service';

import LoadingFallback from '../components/LoadingFallback';
const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const STATUS: Record<ChecklistStatus, { label: string; color: 'success' | 'error' | 'default' }> = {
  ok: { label: 'OK', color: 'success' },
  avaria: { label: 'Avaria', color: 'error' },
  nao_se_aplica: { label: 'Não se aplica', color: 'default' },
};
const ORDEM: ChecklistStatus[] = ['avaria', 'ok', 'nao_se_aplica'];

type FotoAberta = { url: string; titulo: string; path: string };

/**
 * Abre a folha do checklist numa janela própria e manda imprimir (2026-12-21). A janela abre já no clique (senão o navegador
 * bloqueia) e recebe a folha quando as URLs da assinatura e das fotos chegam; imprime depois de as imagens carregarem.
 */
async function imprimirChecklist(c: Checklist, comFotos: boolean) {
  const janela = window.open('', '_blank');
  if (!janela) return;
  janela.document.write('<p style="font-family:Arial,sans-serif;padding:24px">Preparando a impressão…</p>');
  try {
    const assinatura = c.assinaturaPath ? await urlDaFoto(c.assinaturaPath).catch(() => null) : null;
    let fotos: Map<string, string> | null = null;
    if (comFotos) {
      const paths = c.itens.filter((i) => i.status === 'avaria').flatMap((i) => i.fotos.map((f) => f.path));
      const pares = await Promise.all(paths.map((p) => urlDaFoto(p).then((u) => [p, u] as [string, string]).catch(() => null)));
      fotos = new Map(pares.filter((par): par is [string, string] => par !== null));
    }
    janela.document.open();
    janela.document.write(htmlDoChecklist(c, { logo: `${window.location.origin}/logo-ledur.jpg`, assinatura, fotos }, new Date()));
    janela.document.close();
    await Promise.all([...janela.document.images].map((img) => (img.complete ? null : new Promise((fim) => { img.onload = fim; img.onerror = fim; }))));
    janela.focus();
    janela.print();
  } catch {
    janela.document.body.textContent = 'Não foi possível montar a impressão. Feche esta janela e tente de novo.';
  }
}

function Assinatura({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let active = true;
    urlDaFoto(path).then((u) => active && setUrl(u)).catch(() => active && setErro(true));
    return () => { active = false; };
  }, [path]);
  if (erro) return <Typography variant="caption" color="error">Assinatura indisponível</Typography>;
  if (!url) return <CircularProgress size={20} />;
  return <Box component="img" src={url} alt="Assinatura do motorista" sx={{ maxWidth: 360, width: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: '#fff' }} />;
}

function Foto({ foto, titulo, onAbrir }: { foto: ChecklistFoto; titulo: string; onAbrir: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let active = true;
    urlDaFoto(foto.miniatura ?? foto.path).then((u) => active && setUrl(u)).catch(() => active && setErro(true));
    return () => { active = false; };
  }, [foto]);
  if (erro) return <Typography variant="caption" color="error">Foto indisponível</Typography>;
  if (!url) return <CircularProgress size={20} />;
  return (
    <Box component="img" src={url} alt={titulo} onClick={() => urlDaFoto(foto.path).then(onAbrir)}
      sx={{ width: 120, height: 90, objectFit: 'cover', borderRadius: 1, cursor: 'zoom-in', border: '1px solid', borderColor: 'divider' }} />
  );
}

function Item({ item, onAbrir }: { item: ChecklistItem; onAbrir: (aberta: FotoAberta) => void }) {
  const s = STATUS[item.status];
  return (
    <Stack spacing={1} sx={{ py: 1.5 }}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Typography fontWeight={600}>{item.titulo}</Typography>
        <Chip size="small" color={s.color} label={s.label} />
      </Stack>
      {item.observacao && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{item.observacao}</Typography>}
      {item.fotos.length > 0 && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {item.fotos.map((f) => <Foto key={f.path} foto={f} titulo={item.titulo} onAbrir={(url) => onAbrir({ url, titulo: item.titulo, path: f.path })} />)}
        </Stack>
      )}
    </Stack>
  );
}

/** Detalhe de um checklist: em /mecanica/checklists e no histórico do mecânico (/motorista/checklist/historico). */
export default function ChecklistDetalhePage() {
  const { id = '' } = useParams();
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [estado, setEstado] = useState<'carregando' | 'ok' | 'nao-encontrado' | 'erro'>('carregando');
  const [aberta, setAberta] = useState<FotoAberta | null>(null);
  const [comFotos, setComFotos] = useState(false);
  // No histórico do mecânico (/motorista), as avarias podem virar pedido de compra e tarefa (2026-12-17).
  const doMecanico = useLocation().pathname.startsWith('/motorista/');

  useEffect(() => {
    let active = true;
    obterChecklist(id)
      .then((c) => { if (!active) return; setChecklist(c); setEstado(c ? 'ok' : 'nao-encontrado'); })
      .catch(() => active && setEstado('erro'));
    return () => { active = false; };
  }, [id]);

  // Items grouped by part; damage first inside each part.
  const partes = useMemo(() => {
    const grupos = new Map<string, ChecklistItem[]>();
    for (const item of checklist?.itens ?? []) (grupos.get(item.parte || 'geral') ?? grupos.set(item.parte || 'geral', []).get(item.parte || 'geral')!).push(item);
    for (const itens of grupos.values()) itens.sort((a, b) => ORDEM.indexOf(a.status) - ORDEM.indexOf(b.status));
    return [...grupos.entries()];
  }, [checklist]);

  useTituloPagina(checklist ? `Checklist ${checklist.placa}` : null);

  if (estado === 'carregando') return <Container sx={{ py: 4 }}><LoadingFallback /></Container>;
  if (estado !== 'ok' || !checklist) {
    return <Container sx={{ py: 3 }}><Alert severity={estado === 'erro' ? 'error' : 'warning'}>{estado === 'erro' ? 'Não foi possível carregar o checklist.' : 'Checklist não encontrado.'}</Alert></Container>;
  }

  const c = checklist;
  const fotosDeAvaria = c.itens.filter((i) => i.status === 'avaria').reduce((n, i) => n + i.fotos.length, 0);
  const resumo: Array<[string, string]> = [
    ['Tipo', c.tipo === 'chegada' ? 'Chegada' : 'Saída'],
    ['Data', c.concluidoEm ? dateFmt.format(c.concluidoEm) : '—'],
    ['Veículo', [c.placa, c.veiculoNome].filter(Boolean).join(' — ') || '—'],
    [c.medidor?.tipo === 'horimetro' ? 'Horímetro' : 'KM', c.medidor?.valor != null ? new Intl.NumberFormat('pt-BR').format(c.medidor.valor) : '—'],
    ['Motorista', c.motorista || '—'],
    ...(c.tipo === 'saida' ? [['Obra', c.obra || '—'] as [string, string]] : []),
    ['Feito por', c.mecanico || '—'],
    ['Assinatura', c.assinatura],
    ['Com guincho', c.guincho ? 'Sim' : 'Não'],
  ];

  return (
    <Container sx={{ py: 3 }}>
      <Stack spacing={2}>
        {c.migradoDoLegado && <Chip size="small" label="Checklist antigo" sx={{ alignSelf: 'flex-start' }} />}
        <Card><CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} flexWrap="wrap" useFlexGap>
            {resumo.map(([k, v]) => <Box key={k}><Typography variant="caption" color="text.secondary">{k}</Typography><Typography>{v}</Typography></Box>)}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip color="success" label={`OK: ${c.totais.ok}`} />
            <Chip color="error" label={`Avarias: ${c.totais.avaria}`} />
            <Chip label={`Não se aplica: ${c.totais.naoSeAplica}`} />
            <Box sx={{ flex: 1 }} />
            {fotosDeAvaria > 0 && (
              <FormControlLabel
                control={<Checkbox size="small" checked={comFotos} onChange={(e) => setComFotos(e.target.checked)} />}
                label={`Com as fotos das avarias (${fotosDeAvaria})`}
              />
            )}
            <Button variant="outlined" startIcon={<PrintOutlinedIcon />} onClick={() => void imprimirChecklist(c, comFotos && fotosDeAvaria > 0)}>Imprimir</Button>
          </Stack>
        </CardContent></Card>
        {doMecanico && c.totais.avaria > 0 && (
          <Card><CardContent>
            <Typography variant="h6" gutterBottom>Avarias: pedido de compra e tarefa</Typography>
            <EncaminharAvarias checklist={avariasDoChecklist(c)} />
          </CardContent></Card>
        )}
        {c.assinaturaPath && (
          <Card><CardContent>
            <Typography variant="h6" gutterBottom>Assinatura de {c.motorista || 'motorista'}</Typography>
            <Assinatura path={c.assinaturaPath} />
          </CardContent></Card>
        )}
        {partes.map(([parte, itens]) => (
          <Card key={parte}><CardContent>
            <Typography variant="h6" sx={{ textTransform: 'capitalize' }}>{parte.replace(/_/g, ' ')}</Typography>
            <Stack divider={<Divider flexItem />}>{itens.map((item) => <Item key={item.itemId} item={item} onAbrir={setAberta} />)}</Stack>
          </CardContent></Card>
        ))}
      </Stack>
      <Dialog open={Boolean(aberta)} onClose={() => setAberta(null)} fullWidth maxWidth="lg">
        <DialogTitle>{aberta?.titulo}</DialogTitle>
        <DialogContent dividers>{aberta && <Box component="img" src={aberta.url} alt={aberta.titulo} sx={{ maxHeight: '72vh', maxWidth: '100%', objectFit: 'contain', display: 'block', mx: 'auto' }} />}</DialogContent>
        <DialogActions>
          {aberta && <Button component="a" href={aberta.url} target="_blank" rel="noreferrer">Abrir original</Button>}
          {aberta && <SalvarFoto key={aberta.path} path={aberta.path} titulo={aberta.titulo} />}
          <Button onClick={() => setAberta(null)}>Fechar</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
