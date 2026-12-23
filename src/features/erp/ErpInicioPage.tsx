import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import AttachMoneyOutlinedIcon from '@mui/icons-material/AttachMoneyOutlined';
import AreaChartOutlinedIcon from '@mui/icons-material/AreaChartOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import WidgetsOutlinedIcon from '@mui/icons-material/WidgetsOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ContactsOutlinedIcon from '@mui/icons-material/ContactsOutlined';
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined';
import Ilustracao from '../../components/avisos/Ilustracao';
import { useAuth } from '../../contexts/AuthContext';
import { MODULOS_ERP } from '../../services/areasWeb';
import { veArea } from '../../services/credenciais';
import { acessoDaTela } from './acessoErp';
import { claroEscuro, TEXTO_MARINHO } from '../../theme/cores';

// /erp (2026-11-24): início do ERP próprio, com o mosaico de atalhos da tela inicial do Elevor (ERP360), que inspirou o
// ERP próprio: mesmos blocos, posições e tamanhos, nas cores da Ledur (o roxo do Elevor virou azul-marinho). Bloco com
// `para` abre a tela em demonstração (desde 2026-12-02, todos os que já têm tela: Financeiro, Pedidos, Expedições, Produtos, o Painel
// Gerencial no Painel Financeiro, a DRE e a Análise de Despesas e Receitas); os outros (Painel de Estoques e os da direita) abrem o aviso
// "Estamos trabalhando nisso".
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

// Cores do src/theme/ledurTheme.ts; texto escuro onde o fundo é claro. No modo noturno o azul-marinho clareia um tom (para
// não sumir no fundo) e o cinza-claro do Relatório vira cinza-escuro com texto claro.
const CORES = {
  financeiro: { fundo: '#E79A25', texto: '#12293B' }, // amarelo do Elevor → âmbar (warning)
  painel: { fundo: claroEscuro('#12293B', '#1F3A52'), texto: '#FFFFFF' }, // roxo do Elevor → azul-marinho
  comercial: { fundo: '#2E9D6F', texto: '#FFFFFF' },
  estoque: { fundo: '#2F6B98', texto: '#FFFFFF' },
  cadastro: { fundo: '#5B5D5B', texto: '#FFFFFF' },
  relatorio: { fundo: claroEscuro('#DDE3E8', '#2A3642'), texto: TEXTO_MARINHO },
  mensagens: { fundo: '#4E83AA', texto: '#FFFFFF' },
} as const;

// Posição na grade de 5 colunas (coluna, linha, a partir de 1); `alto` ocupa duas linhas. Na ordem do Elevor, coluna a coluna.
type Bloco = { rotulo: string; icone: ReactNode; cor: keyof typeof CORES; coluna: number; linha: number; alto?: true; para?: string };

const BLOCOS: Bloco[] = [
  { rotulo: 'Bancos/Caixa', icone: <PaidOutlinedIcon />, cor: 'financeiro', coluna: 1, linha: 1, para: '/erp/bancos' },
  { rotulo: 'Lançamento de Títulos', icone: <AttachMoneyOutlinedIcon />, cor: 'financeiro', coluna: 1, linha: 2, para: '/erp/titulos/novo' },
  { rotulo: 'Consulta Títulos', icone: <AttachMoneyOutlinedIcon />, cor: 'financeiro', coluna: 1, linha: 3, para: '/erp/titulos' },
  { rotulo: 'Conciliação Bancária', icone: <PaidOutlinedIcon />, cor: 'financeiro', coluna: 1, linha: 4, para: '/erp/financeiro/conciliacao' },
  { rotulo: 'Conferência de Estoques', icone: <AssignmentOutlinedIcon />, cor: 'estoque', coluna: 1, linha: 5, para: '/erp/estoques' },
  { rotulo: 'Painel de Estoques', icone: <AreaChartOutlinedIcon />, cor: 'painel', coluna: 2, linha: 1 },
  { rotulo: 'Relatório Despesas e Receitas', icone: <AssignmentOutlinedIcon />, cor: 'painel', coluna: 2, linha: 2, alto: true, para: '/erp/financeiro/relatorios/analise-despesas-receitas' },
  { rotulo: 'DRE Financeiro', icone: <TrendingUpOutlinedIcon />, cor: 'painel', coluna: 2, linha: 4, para: '/erp/financeiro/relatorios/dre' },
  { rotulo: 'Manutenção de Produtos', icone: <WidgetsOutlinedIcon />, cor: 'cadastro', coluna: 2, linha: 5, para: '/erp/produtos' },
  { rotulo: 'Expedições', icone: <Inventory2OutlinedIcon />, cor: 'comercial', coluna: 3, linha: 1, para: '/erp/expedicoes' },
  { rotulo: 'Entrada de Fornecedor', icone: <DescriptionOutlinedIcon />, cor: 'comercial', coluna: 3, linha: 2, para: '/erp/notas/entrada' },
  { rotulo: 'Painel Financeiro', icone: <AreaChartOutlinedIcon />, cor: 'painel', coluna: 3, linha: 3, alto: true, para: '/erp/painel' },
  { rotulo: 'Consulta de Pedidos', icone: <AssignmentOutlinedIcon />, cor: 'comercial', coluna: 4, linha: 1, alto: true, para: '/erp/pedidos' },
  { rotulo: 'Consulta de Clientes e Fornecedores', icone: <PersonOutlineOutlinedIcon />, cor: 'cadastro', coluna: 4, linha: 3, alto: true, para: '/erp/pessoas' },
  { rotulo: 'Painel de Pedidos', icone: <AssignmentOutlinedIcon />, cor: 'comercial', coluna: 5, linha: 1, alto: true, para: '/erp/pedidos/painel' },
  { rotulo: 'Relatório Financeiro', icone: <AssignmentOutlinedIcon />, cor: 'relatorio', coluna: 5, linha: 3, alto: true, para: '/erp/financeiro/relatorios/contas-pagar-receber' },
];

// Coluna da direita do Elevor.
const LATERAIS: Array<Pick<Bloco, 'rotulo' | 'icone' | 'cor'>> = [
  { rotulo: 'Calendário', icone: <CalendarMonthOutlinedIcon />, cor: 'financeiro' },
  { rotulo: 'Contatos', icone: <ContactsOutlinedIcon />, cor: 'comercial' },
  { rotulo: 'Mensagens', icone: <MailOutlineOutlinedIcon />, cor: 'mensagens' },
];

const LARGURA = 110;
const ALTURA = 92;
// No celular os blocos ficam em fila, duas colunas, todos do mesmo tamanho.
const gradeSx = { display: 'grid', gap: '4px', gridAutoRows: `${ALTURA}px`, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: `repeat(5, ${LARGURA}px)` } };

function BotaoBloco({ rotulo, icone, cor, posicao, onClick }: Pick<Bloco, 'rotulo' | 'icone' | 'cor'> & { posicao?: object; onClick: () => void }) {
  return (
    <ButtonBase
      focusRipple
      aria-label={rotulo}
      onClick={onClick}
      sx={[
        {
          bgcolor: CORES[cor].fundo, color: CORES[cor].texto, borderRadius: '4px', flexDirection: 'column', gap: 1, p: 1,
          textAlign: 'center', fontSize: 14, fontWeight: 600, lineHeight: 1.25, '& svg': { fontSize: 32 },
          '&:hover': { filter: 'brightness(1.08)' },
        },
        posicao ?? {},
      ]}
    >
      {icone}
      <span>{rotulo}</span>
    </ButtonBase>
  );
}

export default function ErpInicioPage() {
  const navigate = useNavigate();
  const { authorizationProfile } = useAuth();
  const blocos = BLOCOS.filter((b) => !b.para || acessoDaTela(authorizationProfile, b.para).abre);
  const [aviso, setAviso] = useState({ aberto: false, rotulo: '' });
  const abrir = (rotulo: string) => () => setAviso({ aberto: true, rotulo });

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3 }}>
        <Ilustracao aviso="vazio" pixel={3} />
        <Box>
          <Typography variant="h6" fontWeight={700}>Estamos trabalhando nisso</Typography>
          <Typography variant="body2" color="text.secondary">{veArea(authorizationProfile, ...MODULOS_ERP)
            ? 'O ERP da Ledur está chegando ao painel, um módulo por vez.'
            : 'Você entra no ERP, mas ainda não tem nenhum módulo. Quem dá o acesso é o adm2, em Cadastros > Usuários.'}</Typography>
        </Box>
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={{ xs: '4px', md: 2 }}>
        <Box sx={gradeSx}>
          {blocos.map(({ para, ...b }) => (
            <BotaoBloco
              key={b.rotulo}
              {...b}
              // Sem todos os módulos, os blocos que sobram se juntam em vez de deixar buracos.
              posicao={blocos.length < BLOCOS.length ? undefined : { gridColumn: { sm: `${b.coluna}` }, gridRow: { sm: `${b.linha} / span ${b.alto ? 2 : 1}` } }}
              onClick={para ? () => navigate(para) : abrir(b.rotulo)}
            />
          ))}
        </Box>
        <Box sx={{ ...gradeSx, gridTemplateColumns: { ...gradeSx.gridTemplateColumns, md: `${LARGURA}px` }, alignContent: 'start' }}>
          {LATERAIS.map((b) => <BotaoBloco key={b.rotulo} {...b} onClick={abrir(b.rotulo)} />)}
        </Box>
      </Stack>

      <Dialog open={aviso.aberto} onClose={() => setAviso((a) => ({ ...a, aberto: false }))} maxWidth="xs" fullWidth>
        <DialogContent>
          <Stack spacing={2}>
            <Ilustracao aviso="vazio" />
            <Typography variant="h6" fontWeight={700}>Estamos trabalhando nisso</Typography>
            <Typography variant="body1">{aviso.rotulo} ainda não chegou ao painel. Os módulos do ERP vão chegando um por vez.</Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={() => setAviso((a) => ({ ...a, aberto: false }))}>Fechar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
