import { Alert, Autocomplete, Box, TextField, Typography } from '@mui/material';
import { obraLabel, type ObraV2 } from '../../../utils/cadastrosV2';
import { filtrarObras } from '../../saida-chegada/domain/atividade';
import { obraDoChecklist, type ChecklistObra } from '../domain/rascunho';

/**
 * Obra da Saída (opcional), como no app (widgets/checklist_obra_campo.dart): busca por nome, sigla ou local nas obras não
 * finalizadas; só vale uma obra da lista, e apagar tira a obra. `obras` nulo: ainda carregando; vazio: sem a lista (sem
 * conexão e sem cópia no aparelho), a Saída segue sem obra.
 */
export default function ObraCampo({ obras, valor, onChange, disabled }: {
  obras: ObraV2[] | null;
  valor: ChecklistObra | null;
  onChange: (obra: ChecklistObra | null) => void;
  disabled?: boolean;
}) {
  if (obras !== null && obras.length === 0) {
    return <Alert severity="info">Sem a lista de obras agora: a Saída segue sem obra.</Alert>;
  }
  // A obra guardada pode não estar na lista (finalizada depois): aparece assim mesmo, para ser trocada ou tirada.
  const selecionada = valor ? (obras?.find((o) => o.id === valor.id) ?? { ...valor, status: '', lotes: [] }) : null;
  return (
    <Autocomplete
      options={obras ?? []}
      loading={obras === null}
      value={selecionada}
      disabled={disabled}
      onChange={(_, o) => onChange(o ? obraDoChecklist(o) : null)}
      filterOptions={(opcoes, { inputValue }) => filtrarObras(opcoes, inputValue)}
      getOptionLabel={obraLabel}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      noOptionsText="Nenhuma obra encontrada"
      loadingText="Carregando as obras..."
      renderOption={({ key, ...props }, o) => (
        <li key={key} {...props}>
          <Box>
            <Typography>{obraLabel(o)}</Typography>
            {o.local && <Typography variant="body2" color="text.secondary">{o.local}</Typography>}
          </Box>
        </li>
      )}
      renderInput={(params) => <TextField {...params} label="Obra (opcional)" helperText="Para onde o veículo vai. Busque por nome, sigla ou local." />}
    />
  );
}
