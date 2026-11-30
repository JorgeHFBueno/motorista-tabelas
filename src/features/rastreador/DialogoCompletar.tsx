// Completar a Saída/Chegada de uma viagem do rastreador (aba Geral de /mecanica/registros; quem edita a Mecânica ou a
// Logística). Vem preenchido com o que a Function já sabe (programação, KM calibrado, cidade da parada, obra pelo LOTE);
// as duas pendentes vão juntas. Grava pela Function rastreadorCompletar.
import { useEffect, useMemo, useState } from 'react';
import { Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import type { AtividadeComData } from '../../services/atividade-filtros';
import type { ObraV2 } from '../../utils/cadastrosV2';
import { listarMotoristas, listarObrasAtividade } from '../saida-chegada/data/atividadesFirestore';
import { completarViagem } from './data/rastreadorFirestore';
import { kmChegadaSugerido, obraPelasParadas, type ViagemRastreador } from './domain/viagem';

type Pessoa = { uid: string; nome: string };

const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const numeroKm = (texto: string) => {
  const n = Number(texto.replace(/\D/g, ''));
  return texto.trim() && Number.isInteger(n) && n > 0 ? n : null;
};
const rotuloObra = (o: ObraV2) => `${o.siglaObra} - ${o.nomeObra}`;

// Listas carregadas uma vez por página (motoristas e obras ativas), na primeira vez que o diálogo abre.
let listas: Promise<{ motoristas: Pessoa[]; obras: ObraV2[] }> | null = null;
const carregarListas = () => {
  listas ??= Promise.all([listarMotoristas(), listarObrasAtividade()]).then(([motoristas, obras]) => ({ motoristas, obras }));
  listas.catch(() => { listas = null; });
  return listas;
};

export default function DialogoCompletar({ viagem, atividades, onClose, onFeito }: {
  viagem: ViagemRastreador; atividades: AtividadeComData[]; onClose: () => void; onFeito: (mensagem: string) => void;
}) {
  const rs = viagem.registros.saida, rc = viagem.registros.chegada;
  const precisaSaida = rs?.estado === 'pendente';
  const precisaChegada = rc?.estado === 'pendente' && Boolean(viagem.chegada);
  const [motoristas, setMotoristas] = useState<Pessoa[]>([]);
  const [obras, setObras] = useState<ObraV2[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  const [motoristaSaida, setMotoristaSaida] = useState<Pessoa | null>(null);
  const [obra, setObra] = useState<ObraV2 | null>(null);
  const [obraSugerida, setObraSugerida] = useState<ObraV2 | null>(null);
  const [destino, setDestino] = useState(rs?.destino ?? viagem.destinoSugerido ?? '');
  const [motivo, setMotivo] = useState(rs?.motivo ?? '');
  const [kmSaida, setKmSaida] = useState(rs?.km != null ? String(rs.km) : '');
  const [motoristaChegada, setMotoristaChegada] = useState<Pessoa | null>(null);
  const [kmChegada, setKmChegada] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    carregarListas().then(({ motoristas: m, obras: o }) => {
      if (!vivo) return;
      setMotoristas(m);
      setObras(o);
      const achar = (uid: string | null | undefined) => (uid ? m.find((p) => p.uid === uid) ?? null : null);
      setMotoristaSaida(achar(rs?.motorista?.uid ?? viagem.motorista?.uid));
      setMotoristaChegada(achar(rc?.motorista?.uid ?? rs?.motorista?.uid ?? viagem.motorista?.uid));
      const pelaParada = obraPelasParadas(viagem.paradas, o);
      setObraSugerida(pelaParada);
      setObra((rs?.obraId ? o.find((x) => x.id === rs.obraId) : null) ?? pelaParada);
    }).catch((e) => vivo && setErro(`Não foi possível carregar motoristas e obras: ${(e as Error).message}`))
      .finally(() => vivo && setCarregando(false));
    return () => { vivo = false; };
  }, [viagem, rs, rc]);

  // A obra escolhida dá o local quando ainda não há um.
  const escolherObra = (o: ObraV2 | null) => {
    setObra(o);
    if (o?.local && !destino.trim()) setDestino(o.local);
  };

  // KM da Chegada: o calibrado; sem ele, o da Saída (digitado ou do App) mais o que o rastreador andou, até a pessoa mudar.
  const kmSaidaBase = precisaSaida ? numeroKm(kmSaida) : atividades.find((a) => a.id === rs?.atividadeId)?.km ?? null;
  const kmChegadaAuto = kmChegadaSugerido(rc?.km ?? null, kmSaidaBase, viagem.kmRodado);
  const kmChegadaTexto = kmChegada ?? (kmChegadaAuto != null ? String(kmChegadaAuto) : '');

  const faltando = useMemo(() => {
    const f: string[] = [];
    if (precisaSaida) {
      if (!motoristaSaida) f.push('o motorista da Saída');
      if (!obra) f.push('a obra');
      if (destino.trim().length < 2) f.push('o local');
      if (motivo.trim().length < 3) f.push('o motivo');
      if (numeroKm(kmSaida) == null) f.push('o KM da Saída');
    }
    if (precisaChegada) {
      if (!(motoristaChegada ?? motoristaSaida)) f.push('o motorista da Chegada');
      if (numeroKm(kmChegadaTexto) == null) f.push('o KM da Chegada');
    }
    return f;
  }, [precisaSaida, precisaChegada, motoristaSaida, obra, destino, motivo, kmSaida, motoristaChegada, kmChegadaTexto]);

  const salvar = async () => {
    setErro(null);
    setGravando(true);
    try {
      const r = await completarViagem({
        viagemId: viagem.id,
        saida: precisaSaida ? { motoristaUid: motoristaSaida!.uid, obraId: obra!.id, destino: destino.trim(), motivo: motivo.trim(), km: numeroKm(kmSaida)! } : null,
        chegada: precisaChegada ? { motoristaUid: (motoristaChegada ?? motoristaSaida)!.uid, km: numeroKm(kmChegadaTexto)! } : null,
      });
      onFeito(`${viagem.placa}: ${r.atividades.length === 2 ? 'Saída e Chegada gravadas' : precisaSaida ? 'Saída gravada' : 'Chegada gravada'} em atividades.`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setGravando(false);
    }
  };

  const desligado = carregando || gravando;
  return (
    <Dialog open onClose={gravando ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Completar {viagem.placa}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Saiu da Fábrica {dataHora.format(viagem.saida.data)}
            {viagem.chegada ? `, voltou ${dataHora.format(viagem.chegada.data)}` : ''}
            {viagem.kmRodado != null ? ` · ${viagem.kmRodado} km pelo rastreador` : ''}
          </Typography>
          {precisaSaida && (
            <>
              <Typography variant="subtitle2">Saída</Typography>
              <Autocomplete options={motoristas} value={motoristaSaida} disabled={desligado}
                onChange={(_, v) => setMotoristaSaida(v)} getOptionLabel={(m) => m.nome} isOptionEqualToValue={(a, b) => a.uid === b.uid}
                renderInput={(params) => <TextField {...params} label="Motorista" size="small" />} />
              <Autocomplete options={obras} value={obra} disabled={desligado}
                onChange={(_, v) => escolherObra(v)} getOptionLabel={rotuloObra} isOptionEqualToValue={(a, b) => a.id === b.id}
                renderInput={(params) => (
                  <TextField {...params} label="Obra" size="small"
                    helperText={obraSugerida ? `Sugestão pelo LOTE onde o caminhão parou: ${rotuloObra(obraSugerida)}` : undefined} />
                )} />
              <TextField label="Local" size="small" value={destino} disabled={desligado} onChange={(e) => setDestino(e.target.value)}
                helperText={viagem.destinoSugerido ? `Cidade onde o caminhão ficou mais tempo: ${viagem.destinoSugerido}` : undefined} />
              <TextField label="Motivo" size="small" value={motivo} disabled={desligado} onChange={(e) => setMotivo(e.target.value)} />
              <TextField label="KM da Saída (painel)" size="small" value={kmSaida} disabled={desligado} inputMode="numeric"
                onChange={(e) => setKmSaida(e.target.value.replace(/\D/g, ''))}
                helperText={rs?.km != null ? 'Último KM informado + o que o rastreador andou' : 'Sem KM informado para este veículo: informe o KM do painel'} />
            </>
          )}
          {precisaChegada && (
            <>
              <Typography variant="subtitle2">Chegada (Fábrica, Volta a Fábrica)</Typography>
              <Autocomplete options={motoristas} value={motoristaChegada ?? motoristaSaida} disabled={desligado}
                onChange={(_, v) => setMotoristaChegada(v)} getOptionLabel={(m) => m.nome} isOptionEqualToValue={(a, b) => a.uid === b.uid}
                renderInput={(params) => <TextField {...params} label="Motorista" size="small" />} />
              <TextField label="KM da Chegada (painel)" size="small" value={kmChegadaTexto} disabled={desligado} inputMode="numeric"
                onChange={(e) => setKmChegada(e.target.value.replace(/\D/g, ''))}
                helperText={rc?.km != null ? 'Último KM informado + o que o rastreador andou'
                  : kmChegada == null && kmChegadaAuto != null ? 'KM da Saída + o que o rastreador andou' : undefined} />
            </>
          )}
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        {faltando.length > 0 && !carregando && (
          <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto', pl: 2 }}>Falta {faltando.join(', ')}</Typography>
        )}
        <Button onClick={onClose} disabled={gravando}>Cancelar</Button>
        <Button variant="contained" onClick={salvar} disabled={desligado || faltando.length > 0}>
          {gravando ? 'Gravando…' : 'Gravar'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
