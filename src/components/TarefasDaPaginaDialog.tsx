import { useEffect, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { CheckCircle2, MessageSquare, Users } from 'lucide-react';
import { tarefasDaPagina } from '../services/marcacoes';
import type { TarefaDaPagina } from '../services/marcacoesCore';
import { tempoRelativo } from '../services/avisosCore';

// Tarefas da página (2026-12-09), aberto pelo painel de Avisos ao lado de "Marcar alguém nesta página": as tarefas desta
// página (mesmo caminho) que a pessoa vê, as suas e as abertas a todos ou à área dela (Function
// marcacaoTarefasDaPagina, lida só quando a janela abre). Clicar abre a conversa ao lado da página.
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md.

type Props = { caminho: string; titulo: string; onFechar: () => void; onAbrir: (id: string) => void };

const VISIBILIDADE = { marcados: 'Só marcados', todos: 'Todos da página', areas: 'Por área' } as const;

export default function TarefasDaPaginaDialog({ caminho, titulo, onFechar, onAbrir }: Props) {
  const [tarefas, setTarefas] = useState<TarefaDaPagina[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [verConcluidas, setVerConcluidas] = useState(false);

  useEffect(() => {
    let vivo = true;
    tarefasDaPagina(caminho).then(
      (lista) => { if (vivo) setTarefas(lista); },
      (e) => { console.warn('[marcacao] tarefas da página indisponíveis', e); if (vivo) { setTarefas([]); setErro('Não foi possível carregar as tarefas.'); } },
    );
    return () => { vivo = false; };
  }, [caminho]);

  const abertas = (tarefas ?? []).filter((t) => t.situacao === 'aberta');
  const concluidas = (tarefas ?? []).filter((t) => t.situacao === 'concluida');

  return (
    <Dialog open onClose={onFechar} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 0.5 }}>Tarefas da página</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontWeight: 600, mb: 1.5 }}>{titulo}</Typography>
        {tarefas === null && <Box sx={{ py: 3, textAlign: 'center' }}><CircularProgress size={26} /></Box>}
        {erro && <Alert severity="error">{erro}</Alert>}
        {tarefas && !erro && !tarefas.length && (
          <Typography variant="body2" color="text.secondary">Nenhuma tarefa nesta página para você.</Typography>
        )}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {abertas.map((t) => <Item key={t.id} tarefa={t} tituloDaPagina={titulo} onAbrir={() => onAbrir(t.id)} />)}
        </Box>
        {concluidas.length > 0 && (
          <Box sx={{ mt: 1.5 }}>
            <Button size="small" onClick={() => setVerConcluidas((v) => !v)}>
              {verConcluidas ? 'Esconder' : 'Ver'} as concluídas ({concluidas.length})
            </Button>
            {verConcluidas && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
                {concluidas.map((t) => <Item key={t.id} tarefa={t} tituloDaPagina={titulo} onAbrir={() => onAbrir(t.id)} />)}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onFechar}>Fechar</Button>
      </DialogActions>
    </Dialog>
  );
}

function Item({ tarefa: t, tituloDaPagina, onAbrir }: { tarefa: TarefaDaPagina; tituloDaPagina: string; onAbrir: () => void }) {
  // Na própria página, o título dela não diz nada: vale o campo ou o recado.
  const principal = t.titulo !== tituloDaPagina ? (t.campo ? `${t.titulo} · ${t.campo}` : t.titulo) : (t.campo ? `${t.campo}: ${t.mensagem}` : t.mensagem);
  const previa = t.ultima ? `${t.ultima.deNome}: ${t.ultima.texto}` : principal.endsWith(t.mensagem) ? '' : t.mensagem;
  return (
    <ButtonBase
      onClick={onAbrir}
      sx={{ display: 'block', textAlign: 'left', width: '100%', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.5, py: 1.25, '&:hover': { borderColor: 'primary.main' } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography sx={{ fontWeight: 600, flex: 1, minWidth: 0 }} noWrap>{principal}</Typography>
        {t.situacao === 'concluida'
          ? <Chip size="small" color="success" icon={<CheckCircle2 size={13} />} label="Concluída" />
          : <Typography sx={{ fontSize: 12, color: 'text.secondary', flex: 'none' }}>{t.ultimaEm ? tempoRelativo(new Date(t.ultimaEm)) : ''}</Typography>}
      </Box>
      {previa && (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {previa}
        </Typography>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.75, fontSize: 12, color: 'text.secondary', flexWrap: 'wrap' }}>
        <span>iniciada por {t.deNome}</span>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}><MessageSquare size={12} />{t.mensagens}</Box>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}><Users size={12} />{VISIBILIDADE[t.visibilidade]}</Box>
        {!t.participo && <Chip size="small" variant="outlined" label="pela sua área" sx={{ height: 20, fontSize: 11 }} />}
      </Box>
    </ButtonBase>
  );
}
