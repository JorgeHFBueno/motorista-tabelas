import { useEffect, useState } from 'react';
import { Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { criarMarcacao, pessoasMarcaveis, type PessoaMarcavel } from '../services/marcacoes';
import { MAX_CAMPO, MAX_MENSAGEM, MAX_PARA } from '../services/marcacoesCore';

// Marcar alguém nesta página (piloto de 2026-12-08), aberto pelo painel de Avisos: as pessoas, o campo (opcional, à
// mão) e o recado. A Function marcacaoCriar grava a marcação e o aviso de cada pessoa, que abre esta mesma página.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.

type Props = { aberto: boolean; titulo: string; rota: string; onFechar: () => void; onEnviada: (avisados: number) => void };

const mensagemDeErro = (e: unknown) => {
  const msg = e instanceof Error ? e.message : '';
  return msg && !/^internal$/i.test(msg) ? msg : 'Não foi possível marcar. Tente de novo.';
};

export default function MarcarPaginaDialog({ aberto, titulo, rota, onFechar, onEnviada }: Props) {
  const [pessoas, setPessoas] = useState<PessoaMarcavel[] | null>(null);
  const [para, setPara] = useState<PessoaMarcavel[]>([]);
  const [campo, setCampo] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    setPara([]); setCampo(''); setMensagem(''); setErro(null);
    pessoasMarcaveis().then(
      (lista) => { if (vivo) setPessoas(lista); },
      (e) => { console.warn('[marcacao] pessoas indisponíveis', e); if (vivo) { setPessoas([]); setErro('Não foi possível carregar as pessoas.'); } },
    );
    return () => { vivo = false; };
  }, [aberto]);

  const podeEnviar = para.length > 0 && mensagem.trim() !== '' && !enviando;
  const enviar = async () => {
    if (!podeEnviar) return;
    setEnviando(true);
    setErro(null);
    try {
      const r = await criarMarcacao({ para: para.map((p) => p.uid), rota, titulo, campo: campo.trim() || null, mensagem: mensagem.trim() });
      onEnviada(r.avisados);
    } catch (e) {
      console.warn('[marcacao] não gravada', e);
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open={aberto} onClose={enviando ? undefined : onFechar} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 0.5 }}>Marcar alguém nesta página</DialogTitle>
      <DialogContent>
        <Box sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 600 }}>{titulo}</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{rota}</Typography>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Autocomplete
            multiple autoFocus={false} options={pessoas ?? []} loading={pessoas === null} value={para}
            onChange={(_, v) => setPara(v.slice(0, MAX_PARA))}
            getOptionLabel={(p) => p.nome} isOptionEqualToValue={(a, b) => a.uid === b.uid}
            noOptionsText="Ninguém encontrado" loadingText="Carregando as pessoas…"
            renderInput={(params) => <TextField {...params} label="Marcar quem" placeholder={para.length ? '' : 'Digite o nome'} autoFocus />}
          />
          <TextField
            label="Campo (opcional)" placeholder="Ex.: Preço de venda" value={campo}
            onChange={(e) => setCampo(e.target.value.slice(0, MAX_CAMPO))}
          />
          <TextField
            label="Recado" multiline minRows={3} value={mensagem}
            onChange={(e) => setMensagem(e.target.value.slice(0, MAX_MENSAGEM))}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void enviar(); }}
            helperText={`${mensagem.length}/${MAX_MENSAGEM} · quem for marcado recebe no sino e abre esta página pelo aviso`}
          />
          {erro && <Alert severity="error">{erro}</Alert>}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onFechar} disabled={enviando}>Cancelar</Button>
        <Button variant="contained" onClick={() => void enviar()} disabled={!podeEnviar}>{enviando ? 'Marcando…' : 'Marcar'}</Button>
      </DialogActions>
    </Dialog>
  );
}
