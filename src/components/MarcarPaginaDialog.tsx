import { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormLabel,
  Radio, RadioGroup, TextField, Typography,
} from '@mui/material';
import { AREAS, type Area } from '../services/areasWeb';
import { criarMarcacao, pessoasMarcaveis, type PessoaMarcavel } from '../services/marcacoes';
import { MAX_CAMPO, MAX_MENSAGEM, MAX_PARA, areaDaPagina, caminhoDaRota, type Visibilidade } from '../services/marcacoesCore';

// Marcar alguém nesta página (piloto de 2026-12-08), aberto pelo painel de Avisos: as pessoas, o campo (opcional, à
// mão) e o recado. A Function marcacaoCriar grava a marcação e o aviso de cada pessoa, que abre esta mesma página.
// Quem vê (2026-12-09): só os marcados (padrão), todos com acesso à página (quem vê a área dela) ou quem tem acesso à
// página e uma das áreas escolhidas. Quem vê acha a tarefa em "Tarefas da página"; o aviso vai só para os marcados.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.

type Props = { aberto: boolean; titulo: string; rota: string; onFechar: () => void; onEnviada: (avisados: number) => void };

type OpcaoArea = { chave: Area; rotulo: string };
const OPCOES_AREA: OpcaoArea[] = AREAS.filter((a) => a.chave !== 'tools').map((a) => ({ chave: a.chave, rotulo: a.rotulo }));
const rotuloDaArea = (a: Area) => AREAS.find((x) => x.chave === a)?.rotulo ?? a;

const mensagemDeErro = (e: unknown) => {
  const msg = e instanceof Error ? e.message : '';
  return msg && !/^internal$/i.test(msg) ? msg : 'Não foi possível marcar. Tente de novo.';
};

export default function MarcarPaginaDialog({ aberto, titulo, rota, onFechar, onEnviada }: Props) {
  const [pessoas, setPessoas] = useState<PessoaMarcavel[] | null>(null);
  const [para, setPara] = useState<PessoaMarcavel[]>([]);
  const [campo, setCampo] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [visibilidade, setVisibilidade] = useState<Visibilidade>('marcados');
  const [areas, setAreas] = useState<OpcaoArea[]>([]);
  const area = areaDaPagina(caminhoDaRota(rota));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    setPara([]); setCampo(''); setMensagem(''); setErro(null); setVisibilidade('marcados'); setAreas([]);
    pessoasMarcaveis().then(
      (lista) => { if (vivo) setPessoas(lista); },
      (e) => { console.warn('[marcacao] pessoas indisponíveis', e); if (vivo) { setPessoas([]); setErro('Não foi possível carregar as pessoas.'); } },
    );
    return () => { vivo = false; };
  }, [aberto]);

  const podeEnviar = para.length > 0 && mensagem.trim() !== '' && !enviando && (visibilidade !== 'areas' || areas.length > 0);
  const enviar = async () => {
    if (!podeEnviar) return;
    setEnviando(true);
    setErro(null);
    try {
      const r = await criarMarcacao({
        para: para.map((p) => p.uid), rota, titulo, campo: campo.trim() || null, mensagem: mensagem.trim(),
        visibilidade, areas: visibilidade === 'areas' ? areas.map((a) => a.chave) : [], areasPagina: area ? [area] : [],
      });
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
          <FormControl>
            <FormLabel sx={{ fontSize: 13 }}>Quem vê</FormLabel>
            <RadioGroup value={visibilidade} onChange={(e) => setVisibilidade(e.target.value as Visibilidade)}>
              <FormControlLabel value="marcados" control={<Radio size="small" />} label="Apenas marcados" />
              <FormControlLabel
                value="todos" control={<Radio size="small" />} disabled={!area}
                label={area ? `Todos com acesso à página (área ${rotuloDaArea(area)})` : 'Todos com acesso à página (esta página não tem uma área)'}
              />
              <FormControlLabel value="areas" control={<Radio size="small" />} label={area ? 'Quem tem acesso à página e uma destas áreas' : 'Quem tem uma destas áreas'} />
            </RadioGroup>
            {visibilidade === 'areas' && (
              <Autocomplete
                multiple size="small" options={OPCOES_AREA} value={areas} onChange={(_, v) => setAreas(v)}
                getOptionLabel={(a) => a.rotulo} isOptionEqualToValue={(a, b) => a.chave === b.chave}
                renderInput={(params) => <TextField {...params} label="Áreas" placeholder={areas.length ? '' : 'Ex.: Logística'} />}
                sx={{ mt: 1 }}
              />
            )}
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              {visibilidade === 'marcados'
                ? 'Só quem você marcar (e quem for marcado depois) vê a tarefa.'
                : 'Quem vê acha a tarefa em Tarefas da página e pode responder; o aviso vai só para os marcados.'}
            </Typography>
          </FormControl>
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
