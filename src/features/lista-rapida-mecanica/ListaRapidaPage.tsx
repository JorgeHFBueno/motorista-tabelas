import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Container, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useSearchParams } from 'react-router-dom';
import AbasRegistrosMecanica from '../../components/AbasRegistrosMecanica';
import LoadingFallback from '../../components/LoadingFallback';
import { listarChecklists } from '../../services/checklists.service';
import { listVeiculosAtivos } from '../../services/veiculos.service';
import { listarTodasRevisoes } from '../revisao/data/revisaoFirestore';
import { diaDe } from '../revisao/domain/registro';
import {
  COLUNA_ITEM, FILTROS_PADRAO, PROXIMA_ORDEM, QUANTIDADE_MAXIMA, gruposDaLista, ordenarLinhas, inicioDoPeriodo, lerFiltros, linhasDaLista, marcasDeChecklists, marcasDeManutencoes,
  textoDoPeriodo, tituloDaLista, type Filtros, type Ordem, type ItemDaFrota, type LinhaDaLista, type Marca, type TipoRegistro,
} from './listaRapidaDominio';

const COLUNA: Record<TipoRegistro, string> = { checklists: 'Checklist', manutencoes: 'Manutenção' };

const GRADE = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px' } as const;
const CELULA = { display: 'flex', alignItems: 'center', minWidth: 0, px: '12px', py: '6px' } as const;

// Seta da ordem no título da coluna do check, como no Cronograma de Obras; no identificador, uma seta dupla apagada mostra
// que a coluna ordena.
const SETA: Record<Ordem, string> = { identificador: '↕', feitos: '▼', 'nao-feitos': '▲' };
const TEXTO_ORDEM: Record<Ordem, string> = { identificador: '', feitos: ' · com check primeiro', 'nao-feitos': ' · sem check primeiro' };
const DICA_ORDEM: Record<Ordem, string> = {
  identificador: 'Ordenar: com check primeiro', feitos: 'Ordenar: sem check primeiro', 'nao-feitos': 'Ordenar pelo identificador',
};

const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A lista numa janela só dela, sem o menu do app, no mesmo formato da tela, e manda imprimir. */
function imprimir(titulo: string, periodo: string, ordem: Ordem, colunaItem: string, coluna: string, linhas: LinhaDaLista[]) {
  const janela = window.open('', '_blank');
  if (!janela) return;
  const corpo = gruposDaLista(linhas).map((g) => `<tr class="g"><td colspan="2">${escapar(g.titulo)}</td></tr>${g.linhas.map((l) =>
    `<tr><td><b>${escapar(l.identificador)}</b><span>${escapar(l.nome)}</span></td><td class="c">${l.feito ? '&#10003;' : ''}</td></tr>`).join('')}`).join('');
  janela.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(titulo)}</title><style>
body{font-family:Arial,sans-serif;margin:24px;color:#000}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 14px;font-size:12px}
table{border-collapse:collapse;width:100%;max-width:620px;font-size:12px;border:1px solid #999}th,td{border-bottom:1px solid #ccc;padding:5px 10px;text-align:left}
th{background:#1e293b;color:#fff;font-size:10px;letter-spacing:.07em;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td b{display:block;font-size:13px}td span{display:block;color:#555;font-size:11px}.g td{background:#f1f5f9;color:#475569;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:4px 10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.c{text-align:center;width:110px;border-left:1px solid #ccc}td.c{font-size:16px}tr{break-inside:avoid}
</style></head><body><h1>${escapar(titulo)}</h1><p>${escapar(periodo)} · ${linhas.filter((l) => l.feito).length} de ${linhas.length} com check${TEXTO_ORDEM[ordem]} · impresso em ${new Date().toLocaleString('pt-BR')}</p>
<table><thead><tr><th>${escapar(colunaItem)}</th><th class="c">${escapar(coluna)}</th></tr></thead><tbody>${corpo}</tbody></table></body></html>`);
  janela.document.close();
  janela.focus();
  janela.print();
}

/**
 * /mecanica/lista-rapida (2026-12-17): terceira aba de Registros. Os veículos e/ou máquinas ativos, cada um com um check
 * quando teve checklist ou manutenção nos últimos N dias ou meses; dá para imprimir. Filtros na URL.
 */
export default function ListaRapidaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filtros = lerFiltros(searchParams);
  const [itens, setItens] = useState<ItemDaFrota[] | null>(null);
  const [marcas, setMarcas] = useState<Partial<Record<TipoRegistro, Marca[]>>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [quantidadeDigitada, setQuantidadeDigitada] = useState(String(filtros.quantidade));
  const hoje = diaDe(new Date());

  useEffect(() => {
    let ativo = true;
    listVeiculosAtivos()
      .then((lista) => ativo && setItens(lista.map((i) => ({ id: i.id, categoria: i.categoria, identificador: i.identificador.trim(), nome: i.nome.trim() }))))
      .catch(() => ativo && setErro('Não foi possível carregar a frota.'));
    return () => { ativo = false; };
  }, []);

  // Só lê a coleção do registro pedido, e uma vez só.
  useEffect(() => {
    if (marcas[filtros.registro]) return;
    let ativo = true;
    const registro = filtros.registro;
    const leitura = registro === 'checklists'
      ? listarChecklists().then(marcasDeChecklists)
      : listarTodasRevisoes().then((revisoes) => marcasDeManutencoes(revisoes, diaDe(new Date())));
    leitura
      .then((lidas) => ativo && setMarcas((atual) => ({ ...atual, [registro]: lidas })))
      .catch(() => ativo && setErro(registro === 'checklists' ? 'Não foi possível carregar os checklists.' : 'Não foi possível carregar as manutenções.'));
    return () => { ativo = false; };
  }, [filtros.registro, marcas]);

  const inicio = inicioDoPeriodo(hoje, filtros.quantidade, filtros.unidade);
  const marcasDoRegistro = marcas[filtros.registro];
  const linhas = useMemo(
    () => (itens && marcasDoRegistro ? ordenarLinhas(linhasDaLista(itens, filtros.frota, marcasDoRegistro, inicio, hoje), filtros.ordem) : null),
    [itens, marcasDoRegistro, filtros.frota, filtros.ordem, inicio, hoje],
  );
  const titulo = tituloDaLista(filtros);
  const periodo = textoDoPeriodo(inicio, hoje);
  const feitos = linhas?.filter((l) => l.feito).length ?? 0;

  const mudar = (novo: Partial<Filtros>) => setSearchParams((prev) => {
    const f = { ...lerFiltros(prev), ...novo };
    const p = new URLSearchParams();
    if (f.frota !== FILTROS_PADRAO.frota) p.set('frota', f.frota);
    if (f.registro !== FILTROS_PADRAO.registro) p.set('registro', f.registro);
    if (f.quantidade !== FILTROS_PADRAO.quantidade) p.set('n', String(f.quantidade));
    if (f.unidade !== FILTROS_PADRAO.unidade) p.set('unidade', f.unidade);
    if (f.ordem !== FILTROS_PADRAO.ordem) p.set('ordem', f.ordem);
    return p;
  }, { replace: true });

  const digitarQuantidade = (texto: string) => {
    setQuantidadeDigitada(texto);
    const n = Number(texto);
    if (Number.isInteger(n) && n >= 1 && n <= QUANTIDADE_MAXIMA) mudar({ quantidade: n });
  };

  return (
    <Container sx={{ py: 3 }}>
      <AbasRegistrosMecanica />
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Os veículos e máquinas ativos da frota, com um check em quem teve checklist ou manutenção no período. Imprima para levar à oficina.
      </Typography>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2 }} alignItems={{ md: 'center' }} useFlexGap flexWrap="wrap">
        <ToggleButtonGroup size="small" exclusive value={filtros.frota} onChange={(_e, v) => v && mudar({ frota: v })} aria-label="Frota">
          <ToggleButton value="veiculos">Veículos</ToggleButton>
          <ToggleButton value="maquinas">Máquinas</ToggleButton>
          <ToggleButton value="todos">Todos</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={filtros.registro} onChange={(_e, v) => v && mudar({ registro: v })} aria-label="Registro">
          <ToggleButton value="checklists">Checklists</ToggleButton>
          <ToggleButton value="manutencoes">Manutenções</ToggleButton>
        </ToggleButtonGroup>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="body2" color="text.secondary">Últimos</Typography>
          <TextField
            size="small"
            type="number"
            value={quantidadeDigitada}
            onChange={(e) => digitarQuantidade(e.target.value)}
            onBlur={() => setQuantidadeDigitada(String(filtros.quantidade))}
            slotProps={{ htmlInput: { min: 1, max: QUANTIDADE_MAXIMA, 'aria-label': 'Quantidade' } }}
            sx={{ width: 90 }}
          />
          <TextField select size="small" value={filtros.unidade} onChange={(e) => mudar({ unidade: e.target.value as Filtros['unidade'] })} slotProps={{ htmlInput: { 'aria-label': 'Unidade' } }} sx={{ minWidth: 110 }}>
            <MenuItem value="dias">dias</MenuItem>
            <MenuItem value="meses">meses</MenuItem>
          </TextField>
        </Stack>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<PrintOutlinedIcon />} disabled={!linhas} onClick={() => linhas && imprimir(titulo, periodo, filtros.ordem, COLUNA_ITEM[filtros.frota], COLUNA[filtros.registro], linhas)}>
          Imprimir
        </Button>
      </Stack>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>{titulo}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {periodo}{linhas ? ` · ${feitos} de ${linhas.length} com check${TEXTO_ORDEM[filtros.ordem]}` : ''}
      </Typography>
      {!linhas ? (erro ? null : <LoadingFallback />) : (
        // Lista no padrão do Cronograma de Obras: cabeçalho escuro, grupos em caixa alta e, em cada linha, o identificador
        // em negrito com a descrição embaixo.
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: '10px', overflow: 'hidden', maxWidth: 620, bgcolor: 'background.paper' }}>
          <Box sx={{ ...GRADE, bgcolor: '#1e293b', color: '#e2e8f0', fontSize: 11, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', minHeight: 44 }}>
            <Box sx={CELULA}>{COLUNA_ITEM[filtros.frota]}</Box>
            <Box
              role="button"
              tabIndex={0}
              title={DICA_ORDEM[filtros.ordem]}
              aria-label={`${COLUNA[filtros.registro]}: ${DICA_ORDEM[filtros.ordem]}`}
              onClick={() => mudar({ ordem: PROXIMA_ORDEM[filtros.ordem] })}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mudar({ ordem: PROXIMA_ORDEM[filtros.ordem] }); } }}
              sx={{
                ...CELULA, justifyContent: 'center', gap: '4px', borderLeft: '1px solid rgba(255,255,255,.1)', cursor: 'pointer', userSelect: 'none',
                color: filtros.ordem === 'identificador' ? undefined : '#fff',
                '&:hover, &:focus-visible': { bgcolor: 'rgba(255,255,255,.07)', color: '#fff', outline: 0 },
              }}
            >
              {COLUNA[filtros.registro]}
              <Box component="b" aria-hidden="true" sx={{ color: '#A9C3D8', fontSize: filtros.ordem === 'identificador' ? 12 : 9, opacity: filtros.ordem === 'identificador' ? 0.6 : 1 }}>{SETA[filtros.ordem]}</Box>
            </Box>
          </Box>
          {linhas.length === 0 && <Typography sx={{ p: 3, color: 'text.secondary' }}>Nenhum item ativo na frota.</Typography>}
          {gruposDaLista(linhas).map((g) => (
            <Box key={g.titulo}>
              <Box sx={{ px: '14px', height: 30, display: 'flex', alignItems: 'center', bgcolor: 'action.hover', borderBottom: 1, borderColor: 'divider', color: 'text.secondary', fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase' }}>
                {g.titulo}
              </Box>
              {g.linhas.map((l) => (
                <Box key={l.id} sx={{ ...GRADE, minHeight: 48, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 }, '&:hover': { bgcolor: 'action.hover' } }}>
                  <Box sx={{ ...CELULA, flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center' }}>
                    <Typography component="span" sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }} noWrap>{l.identificador}</Typography>
                    <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.35, maxWidth: '100%' }} noWrap title={l.nome}>{l.nome}</Typography>
                  </Box>
                  <Box sx={{ ...CELULA, justifyContent: 'center', borderLeft: 1, borderColor: 'divider' }}>
                    {l.feito && <CheckIcon color="success" aria-label="Sim" />}
                  </Box>
                </Box>
              ))}
            </Box>
          ))}
        </Box>
      )}
    </Container>
  );
}
