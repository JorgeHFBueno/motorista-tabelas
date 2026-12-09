import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { itemFrotaLabel, obraLabel, type ItemFrotaV2, type ObraV2 } from '../../utils/cadastrosV2';
import { listarObrasAtividade } from '../saida-chegada/data/atividadesFirestore';
import { filtrarObras, validarMotivo, type Pessoa } from '../saida-chegada/domain/atividade';
import AjudaKm from '../saida-chegada/components/AjudaKm';
import PaginaMotorista from '../saida-chegada/components/PaginaMotorista';
import { enviador, listarMaquinas, listarUsosAbertos, useFilaUsos } from './data/usoFirestore';
import { aguardandoEnvio } from './domain/enviador';
import {
  MOTIVOS_USO, lerHorimetro, novoUso, tempoDeUso, usosAbertos, validarHorimetroFinal, validarHorimetroInicio,
  type InicioUso, type UsoAberto, type UsoLocal,
} from './domain/uso';

import LoadingFallback from '../../components/LoadingFallback';
type Dados = { maquinas: ItemFrotaV2[]; obras: ObraV2[] };
type Carga = { estado: 'carregando' } | { estado: 'erro' } | { estado: 'pronto'; dados: Dados };

const botaoGrande = { minHeight: 52, fontSize: 16, fontWeight: 700, textTransform: 'none' } as const;
const numero = (valor: number) => valor.toLocaleString('pt-BR');
const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Relógio da tela: o tempo de uso dos abertos anda sozinho. */
function useAgora(ms = 30_000) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return agora;
}

/**
 * /motorista/maquina: o operador começa o uso de uma máquina (máquina, horímetro, obra e motivo) e, ao terminar, toca em
 * Parar e informa o horímetro final. Uma máquina em uso por vez: escolher uma que já está em uso mostra quem está
 * usando e oferece parar aquele uso. Fila no aparelho, como a Saída. The Manuscript, 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md.
 */
export default function UsoMaquinaPage() {
  const { currentUser, authorizationProfile } = useAuth();
  const fila = useFilaUsos();
  const agora = useAgora();
  const eu = useMemo<Pessoa | null>(() => {
    const uid = currentUser?.uid;
    const nome = authorizationProfile?.nome ?? currentUser?.email ?? '';
    return uid && nome ? { uid, nome } : null;
  }, [currentUser, authorizationProfile?.nome]);

  const [carga, setCarga] = useState<Carga>({ estado: 'carregando' });
  const [servidor, setServidor] = useState<InicioUso[]>([]);
  const [maquina, setMaquina] = useState<ItemFrotaV2 | null>(null);
  const [horimetro, setHorimetro] = useState('');
  const [obra, setObra] = useState<ObraV2 | null>(null);
  const [motivo, setMotivo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [parando, setParando] = useState<UsoAberto | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregarAbertos = useCallback(() => {
    listarUsosAbertos().then(setServidor).catch((error) => console.warn('Uso de máquina: sem os usos abertos do servidor', error));
  }, []);

  const carregar = useCallback(async () => {
    setCarga({ estado: 'carregando' });
    carregarAbertos();
    try {
      const [maquinas, obras] = await Promise.all([listarMaquinas(), listarObrasAtividade()]);
      setCarga({ estado: 'pronto', dados: { maquinas, obras } });
    } catch (error) {
      console.error('Uso de máquina: falha ao carregar', error);
      setCarga({ estado: 'erro' });
    }
  }, [carregarAbertos]);

  useEffect(() => { void carregar(); }, [carregar]);

  const abertos = usosAbertos(servidor, fila.locais);
  const pendentes = aguardandoEnvio(fila.locais);
  const emUsoDaMaquina = maquina ? abertos.find((u) => u.inicio.itemFrotaId === maquina.id) ?? null : null;
  const ultimo = maquina?.quilometragemUltima ?? null;
  const erroHorimetro = maquina ? validarHorimetroInicio(horimetro, ultimo) : null;
  const erroMotivo = validarMotivo(motivo);

  const comecar = async () => {
    setTentou(true);
    setErro(null);
    const valor = lerHorimetro(horimetro);
    if (!eu || !maquina || !obra || valor == null || erroHorimetro || erroMotivo) {
      setErro('Confira os campos obrigatórios.');
      return;
    }
    if (emUsoDaMaquina) {
      setErro('Esta máquina já está em uso. Pare aquele uso antes de começar outro.');
      return;
    }
    setSalvando(true);
    try {
      await enviador.comecar(novoUso({ maquina, horimetro: valor, obra, motivo, operador: eu, agora: new Date() }));
      setMaquina(null);
      setHorimetro('');
      setObra(null);
      setMotivo('');
      setTentou(false);
      setAviso('Uso começado. Ao terminar, toque em Parar.');
    } catch (error) {
      console.error('Uso de máquina: falha ao guardar no aparelho', error);
      setErro('Não foi possível guardar neste aparelho. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  const parar = async (uso: UsoAberto, horimetroFinal: number) => {
    if (!eu) return;
    const local = fila.locais.find((u) => u.inicio.id === uso.inicio.id);
    const base: UsoLocal = local ?? { inicio: uso.inicio, parada: null, inicioEnviado: true, tentativas: 0, proximaTentativa: null, ultimoErro: null };
    await enviador.parar({ ...base, parada: { horimetro: horimetroFinal, por: eu, paradoEm: new Date() } });
    setServidor((lista) => lista.filter((i) => i.id !== uso.inicio.id));
    setParando(null);
    setAviso(`Uso de ${uso.inicio.itemFrotaSnapshot.identificador} parado.`);
  };

  const dados = carga.estado === 'pronto' ? carga.dados : null;
  return (
    <PaginaMotorista>
      <Typography variant="h5" fontWeight={800} sx={{ mb: 2 }}>Usar máquina</Typography>
      {pendentes.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }} action={fila.enviando ? <CircularProgress size={20} sx={{ mt: 0.5, mr: 1 }} /> : (
          <Button color="inherit" size="small" onClick={() => void enviador.enviarPendentes({ forcar: true })}>Enviar agora</Button>
        )}>
          {pendentes.length === 1 ? '1 uso aguardando envio.' : `${pendentes.length} usos aguardando envio.`}
          {pendentes.find((u) => u.ultimoErro)?.ultimoErro && <Typography variant="body2">{pendentes.find((u) => u.ultimoErro)?.ultimoErro}</Typography>}
        </Alert>
      )}

      <Typography variant="h6" sx={{ mb: 1 }}>Em uso ({abertos.length})</Typography>
      <Stack spacing={1.5} sx={{ mb: 3 }}>
        {abertos.length === 0 && <Typography color="text.secondary">Nenhuma máquina em uso.</Typography>}
        {abertos.map((u) => (
          <CartaoAberto key={u.inicio.id} uso={u} eu={eu} agora={agora} onParar={() => setParando(u)} />
        ))}
      </Stack>

      <Typography variant="h6" sx={{ mb: 1.5 }}>Começar uso</Typography>
      {carga.estado === 'carregando' && <LoadingFallback />}
      {carga.estado === 'erro' && (
        <Stack spacing={2} alignItems="center" sx={{ py: 4 }}>
          <Typography textAlign="center">Não foi possível carregar as máquinas. Sem internet, a tela usa o que este aparelho já carregou antes.</Typography>
          <Button variant="outlined" onClick={() => void carregar()}>Tentar de novo</Button>
        </Stack>
      )}
      {dados && (
        <Stack spacing={2.5}>
          {dados.maquinas.length === 0 && <Alert severity="info">Nenhuma máquina carregada. Abra esta tela com internet ao menos uma vez neste aparelho.</Alert>}
          <Autocomplete
            options={dados.maquinas}
            value={maquina}
            disabled={salvando}
            onChange={(_, m) => {
              setMaquina(m);
              // Começa com o último horímetro do cadastro; o operador ajusta.
              setHorimetro(m?.quilometragemUltima != null ? String(m.quilometragemUltima) : '');
              setErro(null);
            }}
            getOptionLabel={itemFrotaLabel}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText="Nenhuma máquina encontrada"
            renderInput={(params) => (
              <TextField {...params} label="Máquina" error={tentou && !maquina} helperText={tentou && !maquina ? 'Escolha a máquina.' : ' '} />
            )}
          />
          {emUsoDaMaquina && (
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => setParando(emUsoDaMaquina)}>Parar esse uso</Button>}>
              Em uso por <strong>{emUsoDaMaquina.inicio.motorista.nome}</strong> desde {dataHora.format(emUsoDaMaquina.inicio.iniciadoEm)}.
              Pare aquele uso antes de começar outro.
            </Alert>
          )}
          <TextField
            label="Horímetro"
            value={horimetro}
            disabled={salvando || !maquina}
            onChange={(e) => setHorimetro(e.target.value.replace(/\D/g, ''))}
            error={tentou && Boolean(erroHorimetro)}
            helperText={(tentou && erroHorimetro) || (maquina
              ? (ultimo == null ? 'Sem horímetro anterior no cadastro.' : `Último horímetro: ${numero(ultimo)}`)
              : 'Escolha a máquina primeiro.')}
            slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'off' } }}
          />
          <AjudaKm medidor="horímetro" />
          <Autocomplete
            options={dados.obras}
            value={obra}
            disabled={salvando}
            onChange={(_, o) => setObra(o)}
            filterOptions={(opcoes, { inputValue }) => filtrarObras(opcoes, inputValue)}
            getOptionLabel={obraLabel}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderOption={({ key, ...props }, o) => (
              <li key={key} {...props}>
                <Box>
                  <Typography>{obraLabel(o)}</Typography>
                  {o.local && <Typography variant="body2" color="text.secondary">{o.local}</Typography>}
                </Box>
              </li>
            )}
            noOptionsText="Nenhuma obra encontrada"
            renderInput={(params) => (
              <TextField {...params} label="Obra" error={tentou && !obra} helperText={tentou && !obra ? 'Escolha a obra.' : 'Busque pelo nome, sinônimo ou local.'} />
            )}
          />
          <Autocomplete
            freeSolo
            options={MOTIVOS_USO}
            inputValue={motivo}
            disabled={salvando}
            onInputChange={(_, texto) => setMotivo(texto)}
            renderInput={(params) => (
              <TextField {...params} label="Motivo do uso" error={tentou && Boolean(erroMotivo)} helperText={(tentou && erroMotivo) || ' '} />
            )}
          />
          {erro && <Alert severity="error">{erro}</Alert>}
          <Button variant="contained" size="large" sx={botaoGrande} disabled={salvando || Boolean(emUsoDaMaquina)} onClick={() => void comecar()}>
            {salvando ? <CircularProgress size={22} color="inherit" /> : 'Começar uso'}
          </Button>
        </Stack>
      )}

      {parando && <DialogoParar uso={parando} eu={eu} onCancelar={() => setParando(null)} onParar={(h) => parar(parando, h)} />}
      <Snackbar open={aviso != null} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} />
    </PaginaMotorista>
  );
}

function CartaoAberto({ uso, eu, agora, onParar }: { uso: UsoAberto; eu: Pessoa | null; agora: Date; onParar: () => void }) {
  const i = uso.inicio;
  const meu = eu?.uid === i.motorista.uid;
  return (
    <Card variant="outlined" sx={{ borderColor: meu ? 'warning.main' : undefined }}>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={700}>{i.itemFrotaSnapshot.identificador}{i.itemFrotaSnapshot.nome ? ` · ${i.itemFrotaSnapshot.nome}` : ''}</Typography>
            <Typography variant="body2" color="text.secondary">
              {meu ? 'Você' : i.motorista.nome} · desde {dataHora.format(i.iniciadoEm)} · {tempoDeUso(i.iniciadoEm, agora)}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              Horímetro {numero(i.horimetro)} · {i.obraSnapshot.nomeObra || '—'}{i.motivo ? ` · ${i.motivo}` : ''}
            </Typography>
          </Box>
          <Stack alignItems="flex-end" spacing={1}>
            <Chip size="small" color="warning" label="Em uso" />
            {uso.aguardandoEnvio && <Chip size="small" variant="outlined" label="Aguardando envio" />}
          </Stack>
        </Stack>
        <Button fullWidth variant={meu ? 'contained' : 'outlined'} sx={{ mt: 1.5, minHeight: 44, fontWeight: 700 }} onClick={onParar}>Parar</Button>
      </CardContent>
    </Card>
  );
}

function DialogoParar({ uso, eu, onCancelar, onParar }: { uso: UsoAberto; eu: Pessoa | null; onCancelar: () => void; onParar: (horimetro: number) => Promise<void> }) {
  const i = uso.inicio;
  const [texto, setTexto] = useState(String(i.horimetro));
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const erroHorimetro = validarHorimetroFinal(texto, i.horimetro);
  const deOutro = eu?.uid !== i.motorista.uid;
  const confirmar = async () => {
    setTentou(true);
    const valor = lerHorimetro(texto);
    if (erroHorimetro || valor == null) return;
    setSalvando(true);
    try {
      await onParar(valor);
    } catch (error) {
      console.error('Uso de máquina: falha ao guardar a parada', error);
      setErro('Não foi possível guardar neste aparelho. Tente de novo.');
      setSalvando(false);
    }
  };
  return (
    <Dialog open onClose={onCancelar} fullWidth maxWidth="xs">
      <DialogTitle>Parar {i.itemFrotaSnapshot.identificador}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {deOutro && <Alert severity="info">Este uso é de <strong>{i.motorista.nome}</strong>. A parada fica registrada no seu nome.</Alert>}
          <Typography variant="body2">
            Começou {dataHora.format(i.iniciadoEm)} com o horímetro {numero(i.horimetro)} · {tempoDeUso(i.iniciadoEm, new Date())} de uso.
          </Typography>
          <TextField
            autoFocus
            label="Horímetro final"
            value={texto}
            disabled={salvando}
            onChange={(e) => setTexto(e.target.value.replace(/\D/g, ''))}
            error={tentou && Boolean(erroHorimetro)}
            helperText={(tentou && erroHorimetro) || `No início: ${numero(i.horimetro)}`}
            slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'off' } }}
          />
          <AjudaKm medidor="horímetro" />
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancelar} disabled={salvando}>Cancelar</Button>
        <Button variant="contained" onClick={() => void confirmar()} disabled={salvando}>{salvando ? <CircularProgress size={20} color="inherit" /> : 'Parar'}</Button>
      </DialogActions>
    </Dialog>
  );
}
