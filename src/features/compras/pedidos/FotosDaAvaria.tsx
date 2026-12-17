import { useEffect, useState } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { urlDaFoto } from '../../../services/checklists.service';

/** A miniatura de `checklists-v2/{id}/{item}_{n}.jpg` fica em `checklists-v2/{id}/miniaturas/{item}_{n}.jpg`. */
const miniaturaDe = (path: string) => path.replace(/\/([^/]+)$/, '/miniaturas/$1');

function Foto({ path, titulo }: { path: string; titulo: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let ativo = true;
    urlDaFoto(miniaturaDe(path)).catch(() => urlDaFoto(path))
      .then((u) => ativo && setUrl(u)).catch(() => ativo && setErro(true));
    return () => { ativo = false; };
  }, [path]);
  if (erro) return <Typography variant="caption" color="text.secondary">Foto ainda não enviada</Typography>;
  if (!url) return <CircularProgress size={18} />;
  return (
    <Box component="img" src={url} alt={titulo} onClick={() => void urlDaFoto(path).then((u) => window.open(u, '_blank', 'noopener'))}
      sx={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 1, cursor: 'zoom-in', border: '1px solid', borderColor: 'divider' }} />
  );
}

/**
 * As fotos da avaria do checklist de onde o mecânico abriu o pedido (2026-12-17). Quem edita Compras lê essas fotos
 * pelas Rules do Storage (não a assinatura); a foto que o aparelho ainda não enviou aparece como "ainda não enviada".
 */
export default function FotosDaAvaria({ fotos, titulo }: { fotos: readonly string[]; titulo: string }) {
  if (!fotos.length) return null;
  return (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
      {fotos.map((f) => <Foto key={f} path={f} titulo={titulo} />)}
    </Stack>
  );
}
