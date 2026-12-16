import { Alert, Box, Button, Card, CardActionArea, CardContent, Chip, Snackbar, Stack, Typography } from '@mui/material';
import DrawRoundedIcon from '@mui/icons-material/DrawRounded';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import type { Checklist } from '../../services/checklist-normalizer';
import { assinarDepois, listarChecklistsDoAutor } from './data/checklistFirestore';
import { podeAssinarDepois, prazoAssinaturaDepois } from './domain/assinaturaDepois';
import AssinaturaDialog from './components/AssinaturaDialog';
import { enviador, useFilaEnvio } from './data/filaEnvio';
import type { ChecklistPendente } from './domain/rascunho';
import { totais } from './domain/regras';
import PaginaMotorista from '../saida-chegada/components/PaginaMotorista';

import LoadingFallback from '../../components/LoadingFallback';
const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const avarias = (n: number) => (n === 1 ? '1 avaria' : `${n} avarias`);

/**
 * /motorista/checklist/historico: os checklists que o mecânico fez, com os ainda não enviados deste aparelho no topo. Os
 * concluídos com "motorista ausente" podem receber a assinatura até 48 h depois (Colher assinatura); o motivo continua.
 */
export default function ChecklistHistoricoPage() {
  const navigate = useNavigate();
  const { currentUser, authorizationProfile } = useAuth();
  const fila = useFilaEnvio();
  const [pendentes, setPendentes] = useState<ChecklistPendente[]>([]);
  const [lista, setLista] = useState<Checklist[] | null>(null);
  const [erro, setErro] = useState(false);
  const [assinando, setAssinando] = useState<Checklist | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const uid = currentUser?.uid;

  const carregar = useCallback(async () => {
    if (!uid) return;
    setErro(false);
    setLista(null);
    try {
      setLista(await listarChecklistsDoAutor(uid));
    } catch (error) {
      console.error('Checklist: falha ao carregar o histórico', error);
      setErro(true);
    }
  }, [uid]);

  useEffect(() => { void carregar(); }, [carregar]);
  // Os pendentes mudam com a fila: um enviado sai do topo e aparece na lista.
  const anterior = useRef(fila.pendentes);
  useEffect(() => {
    void enviador.pendentesDoUsuario().then(setPendentes);
    if (fila.pendentes < anterior.current) void carregar();
    anterior.current = fila.pendentes;
  }, [fila.pendentes, carregar]);

  const colherAssinatura = async (c: Checklist, desenho: { jpeg: Blob; largura: number; altura: number }) => {
    if (!currentUser) throw new Error('Entre de novo para colher a assinatura.');
    const nome = authorizationProfile?.nome || currentUser.displayName || currentUser.email || '';
    await assinarDepois(c.id, desenho, { uid: currentUser.uid, nome });
    setAssinando(null);
    setAviso('Assinatura registrada. O motivo da ausência continua no checklist.');
    void carregar();
  };

  const agora = new Date();
  const enviados = new Set(lista?.map((c) => c.id));
  return (
    <PaginaMotorista>
      <Typography variant="h5" fontWeight={800} sx={{ mb: 2 }}>Histórico</Typography>
      <Stack spacing={1.5}>
        {pendentes.filter((p) => !enviados.has(p.rascunho.id)).map((p) => (
          <Card key={p.rascunho.id} variant="outlined">
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                <Box>
                  <Typography fontWeight={700}>{p.rascunho.veiculo.identificador} · {p.rascunho.tipo === 'saida' ? 'Saída' : 'Chegada'}</Typography>
                  <Typography variant="body2" color="text.secondary">{dataHora.format(p.concluidoEm)} · {avarias(totais(p.rascunho).avaria)}</Typography>
                </Box>
                <Chip size="small" color="warning" label="Aguardando envio" />
              </Stack>
            </CardContent>
          </Card>
        ))}
        {erro && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void carregar()}>Tentar de novo</Button>}>
            Não foi possível carregar o histórico.
          </Alert>
        )}
        {!erro && lista == null && <LoadingFallback />}
        {lista?.length === 0 && pendentes.length === 0 && <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>Nenhum checklist encontrado.</Typography>}
        {lista?.map((c) => (
          <Card key={c.id} variant="outlined">
            <CardActionArea onClick={() => navigate(`/motorista/checklist/historico/${encodeURIComponent(c.id)}`)}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={700}>{c.placa || '—'} · {c.tipo === 'chegada' ? 'Chegada' : 'Saída'}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {c.concluidoEm ? dataHora.format(c.concluidoEm) : '—'} · {avarias(c.totais.avaria)}
                    </Typography>
                    {c.motorista && <Typography variant="body2" color="text.secondary" noWrap>Motorista: {c.motorista}</Typography>}
                    {c.obra && <Typography variant="body2" color="text.secondary" noWrap>Obra: {c.obra}</Typography>}
                  </Box>
                  {c.totais.avaria > 0 && <Chip size="small" color="error" label={avarias(c.totais.avaria)} />}
                </Stack>
              </CardContent>
            </CardActionArea>
            {c.assinaturaStatus === 'ausente' && (
              <Box sx={{ px: 2, pb: 2 }}>
                <Typography variant="body2" color="warning.dark">Sem assinatura do motorista: {c.assinaturaMotivo || 'sem motivo'}</Typography>
                {podeAssinarDepois(c, agora) && c.concluidoEm && (
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                    <Button variant="contained" size="small" startIcon={<DrawRoundedIcon />} onClick={() => setAssinando(c)}>Colher assinatura</Button>
                    <Typography variant="caption" color="text.secondary">até {dataHora.format(prazoAssinaturaDepois(c.concluidoEm))}</Typography>
                  </Stack>
                )}
              </Box>
            )}
            {c.assinadaDepoisEm && (
              <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
                Assinada depois, em {dataHora.format(c.assinadaDepoisEm)} (ausente na conclusão: {c.assinaturaMotivo})
              </Typography>
            )}
          </Card>
        ))}
      </Stack>
      {assinando && (
        <AssinaturaDialog
          motorista={assinando.motorista || 'motorista'}
          resumo={(
            <>
              <Typography fontWeight={700}>{assinando.placa || '—'} · {assinando.tipo === 'chegada' ? 'Chegada' : 'Saída'}</Typography>
              <Typography variant="body2">{assinando.concluidoEm ? `Concluído em ${dataHora.format(assinando.concluidoEm)}` : ''}</Typography>
              <Typography variant="body2">Ausente na conclusão: {assinando.assinaturaMotivo || 'sem motivo'}</Typography>
            </>
          )}
          rodape="O motivo da ausência continua registrado. Precisa de internet."
          rotuloVoltar="Voltar ao histórico"
          onFechar={() => setAssinando(null)}
          onAssinada={(desenho) => colherAssinatura(assinando, desenho)}
        />
      )}
      <Snackbar open={aviso != null} autoHideDuration={5000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} />
    </PaginaMotorista>
  );
}
