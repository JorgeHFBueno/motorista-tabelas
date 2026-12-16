import { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { dataBr, dataHoraBr, nomeDoProcesso, type MensagemDoChat, type ProcessoAcompanhado } from './automacoes';
import { marcarVisto, pessoasDaCentral, salvarDestinos } from './dados';

type Pessoa = { uid: string; nome: string };

/**
 * O que o robô acompanha (as licitações do portal_compras, pedido do Jorge em 2026-12-15, e os recursos do banrisul_recursos, em
 * 2026-12-16), como bloco principal da página do robô: cada processo com o último registro (do chat ou do quadro), sempre; o que mudou e esta pessoa não viu fica em destaque, até
 * "Marcar como visto" ou "Abrir no portal". Quem edita a área escolhe quem recebe o aviso no sino.
 * Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
 */
export default function ProcessosAcompanhados({ robo, processos, erro, uid, eu, destinos, podeEscolher }: {
  robo: string; processos: ProcessoAcompanhado[]; erro: string | null; uid: string | null; eu: Pessoa | null; destinos: string[]; podeEscolher: boolean;
}) {
  const naoVistos = processos.filter((p) => p.naoVisto).length;
  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, p: { xs: 2, md: 2.5 }, mb: 2.5 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="h6" fontWeight={800}>Licitações acompanhadas</Typography>
          <Typography variant="caption" color="text.secondary">
            {processos.length} {processos.length === 1 ? 'processo' : 'processos'}{naoVistos ? ` · ${naoVistos} com mudança não vista` : ''}
          </Typography>
        </Box>
        <QuemRecebe robo={robo} uid={uid} eu={eu} destinos={destinos} podeEscolher={podeEscolher} />
      </Stack>
      {erro && <Alert severity="error" sx={{ mb: 1.5 }}>Não foi possível ler as licitações: {erro}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5 }}>
        {processos.map((p) => <CartaoProcesso key={p.id} p={p} uid={uid} />)}
      </Box>
    </Paper>
  );
}

function CartaoProcesso({ p, uid }: { p: ProcessoAcompanhado; uid: string | null }) {
  const [anterioresAbertas, setAnterioresAbertas] = useState(false);
  const [ultima, ...anteriores] = p.mensagens;
  const ver = () => { if (uid && p.naoVisto) marcarVisto(p.id, uid).catch(() => undefined); };
  const situacao = p.naoVisto && p.avisadoEm ? { rotulo: `Mudou ${dataHoraBr(p.avisadoEm)} · não visto`, cor: 'warning' as const }
    : p.situacao === 'erro' ? { rotulo: 'Não lido na última rodada', cor: 'error' as const }
      : !ultima ? { rotulo: 'Ainda sem registro', cor: 'default' as const }
        : { rotulo: ultima.em ? `Último registro ${dataHoraBr(ultima.em)}` : 'Lido', cor: 'default' as const };
  return (
    <Box sx={{ border: p.naoVisto ? 2 : 1, borderColor: p.naoVisto ? 'warning.main' : 'divider', borderRadius: 2, p: 1.5, minWidth: 0 }}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Typography fontWeight={800}>{nomeDoProcesso(p)}</Typography>
        <Chip size="small" color={situacao.cor} variant={situacao.cor === 'default' ? 'outlined' : 'filled'} label={situacao.rotulo} />
        {p.abertura && <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>Abertura {dataBr(p.abertura)}</Typography>}
      </Stack>
      {ultima ? <Mensagem m={ultima} /> : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {p.situacao === 'erro' ? 'O robô ainda não conseguiu ler este processo.' : 'Ainda não há registro neste processo.'}
        </Typography>
      )}
      {anterioresAbertas && anteriores.map((m) => <Mensagem key={m.id} m={m} anterior />)}
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
        {anteriores.length > 0 && (
          <Link component="button" type="button" variant="body2" onClick={() => setAnterioresAbertas((v) => !v)}>
            {anterioresAbertas ? 'Esconder registros anteriores' : `Registros anteriores (${anteriores.length})`}
          </Link>
        )}
        {p.link && <Link href={p.link} target="_blank" rel="noreferrer" variant="body2" onClick={ver}>Abrir no portal</Link>}
        {p.naoVisto && uid && <Link component="button" type="button" variant="body2" color="text.secondary" onClick={ver}>Marcar como visto</Link>}
      </Stack>
    </Box>
  );
}

function Mensagem({ m, anterior = false }: { m: MensagemDoChat; anterior?: boolean }) {
  return (
    <Box sx={{ mt: 1, px: 1.25, py: 1, borderRadius: 1.5, bgcolor: anterior ? 'transparent' : 'action.hover', border: anterior ? 1 : 0, borderColor: 'divider' }}>
      <Typography variant="caption" color="text.secondary">{[m.em && dataHoraBr(m.em), m.autor].filter(Boolean).join(' · ')}</Typography>
      <Typography variant="body2" sx={{ wordBreak: 'break-word', whiteSpace: 'pre-line' }}>{m.texto ?? '(texto guardado só no robô)'}</Typography>
    </Box>
  );
}

/** Quem recebe o aviso do robô no sino: escolhido por quem edita a área; sem escolha, quem edita a Central. */
function QuemRecebe({ robo, uid, eu, destinos, podeEscolher }: { robo: string; uid: string | null; eu: Pessoa | null; destinos: string[]; podeEscolher: boolean }) {
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null);
  const [aberto, setAberto] = useState(false);
  const [escolha, setEscolha] = useState<Pessoa[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (!podeEscolher) return undefined;
    let vivo = true;
    pessoasDaCentral().then((l) => { if (vivo) setPessoas(l); }).catch(() => { if (vivo) setPessoas([]); });
    return () => { vivo = false; };
  }, [podeEscolher]);

  const nomes = destinos.map((u) => pessoas?.find((p) => p.uid === u)?.nome ?? (u === uid ? 'você' : null)).filter(Boolean);
  const texto = !destinos.length ? 'Avisos no sino: quem edita a Central'
    : podeEscolher ? `Avisos no sino: ${nomes.join(', ') || `${destinos.length} pessoa(s)`}`
      : uid && destinos.includes(uid) ? 'Você recebe os avisos deste robô no sino' : null;
  const salvar = async () => {
    if (!eu) return;
    setSalvando(true); setErro('');
    try { await salvarDestinos(robo, escolha.map((p) => p.uid), eu); setAberto(false); } catch (e) { setErro(e instanceof Error ? e.message : String(e)); } finally { setSalvando(false); }
  };
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      {texto && <Typography variant="body2" color="text.secondary">{texto}</Typography>}
      {podeEscolher && pessoas && (
        <Button size="small" onClick={() => { setEscolha(pessoas.filter((p) => destinos.includes(p.uid))); setErro(''); setAberto(true); }}>Alterar</Button>
      )}
      <Dialog open={aberto} onClose={() => setAberto(false)} fullWidth maxWidth="xs">
        <DialogTitle>Quem recebe os avisos</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Só quem vê a Central aparece aqui. Sem ninguém escolhido, o aviso vai para quem edita a Central. Quem só vê recebe apenas os avisos dos robôs para os quais foi escolhido.
          </Typography>
          <Autocomplete multiple options={pessoas ?? []} value={escolha} onChange={(_, v) => setEscolha(v)} getOptionLabel={(p) => p.nome}
            isOptionEqualToValue={(a, b) => a.uid === b.uid} renderInput={(params) => <TextField {...params} label="Pessoas" />} />
          {erro && <Alert severity="error" sx={{ mt: 2 }}>Não foi possível salvar: {erro}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAberto(false)}>Cancelar</Button>
          <Button variant="contained" onClick={salvar} disabled={salvando || !eu}>Salvar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
