import { createTheme, type Shadows } from '@mui/material/styles';
import type {} from '@mui/x-data-grid/themeAugmentation';
import { SemLinhas, SemResultados } from '../components/avisos/ListaVazia';
import LinkRoteador from './LinkRoteador';

const primary = '#12293B';
const secondary = '#2F6B98';
const border = '#DDE3E8';
// Same identity as the client portal (portal/src/index.css): white background, 12px cards, 10px controls.
const background = '#FFFFFF';
const radiusCard = 12;
const radiusControl = 10;

// Modo noturno (2026-11-30): o tema tem os dois esquemas, claro (o de sempre) e escuro, em variáveis CSS. O escolhido
// fica em <html data-tema="light|dark"> (o mesmo atributo das variáveis --ledur-* do index.css e das telas com CSS
// próprio); a chave fica no menu do usuário (Header). Sem escolha, claro.
export const ATRIBUTO_TEMA = 'data-tema';
export const CHAVE_TEMA = 'ledur:tema';

export const ledurTheme = createTheme({
  cssVariables: { colorSchemeSelector: `[${ATRIBUTO_TEMA}="%s"]` },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: primary, dark: '#0D1D2A', light: '#1E405B', contrastText: '#FFFFFF' },
        secondary: { main: secondary, dark: '#285B82', light: '#4E83AA', contrastText: '#FFFFFF' },
        success: { main: '#2E9D6F', contrastText: '#FFFFFF' },
        warning: { main: '#E79A25', contrastText: '#000000' },
        error: { main: '#C13B3B', contrastText: '#FFFFFF' },
        background: { default: background, paper: '#FFFFFF' },
        text: { primary: '#000000', secondary: '#5B5D5B' },
        divider: border,
      },
    },
    dark: {
      palette: {
        // O azul-marinho some no fundo escuro: botões e destaques "primary" usam um azul mais claro.
        primary: { main: '#5C97C9', dark: '#3F7DB3', light: '#8DB8DE', contrastText: '#0B1620' },
        secondary: { main: '#6FA8D6', dark: '#4E8BBD', light: '#9CC4E6', contrastText: '#0B1620' },
        success: { main: '#3FBF8A', contrastText: '#0B1620' },
        warning: { main: '#F0AE45', contrastText: '#0B1620' },
        error: { main: '#E5675F', contrastText: '#0B1620' },
        background: { default: '#0F151B', paper: '#161E26' },
        text: { primary: '#E6ECF1', secondary: '#A3B0BC' },
        divider: '#2A3642',
      },
    },
  },
  typography: {
    fontFamily: "'DM Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    h1: { fontWeight: 800, letterSpacing: 0 },
    h2: { fontWeight: 800, letterSpacing: 0 },
    h3: { fontWeight: 800, letterSpacing: 0 },
    h4: { fontWeight: 800, letterSpacing: 0 },
    h5: { fontWeight: 800, letterSpacing: 0 },
    h6: { fontWeight: 800, letterSpacing: 0 },
    button: { fontWeight: 700, letterSpacing: 0, textTransform: 'none' },
  },
  shape: {
    borderRadius: radiusCard,
  },
  shadows: [
    'none',
    '0 1px 3px 0 rgb(0 0 0 / 0.05)',
    '0 4px 12px -2px rgb(0 0 0 / 0.08)',
    '0 8px 24px -4px rgb(0 0 0 / 0.1)',
    '0 10px 28px -6px rgb(0 0 0 / 0.12)',
    ...Array(20).fill('0 12px 32px -10px rgb(0 0 0 / 0.14)'),
  ] as Shadows,
  components: {
    // `href` on any MUI button-like component becomes a real app link (new tab with the middle button).
    MuiButtonBase: {
      defaultProps: {
        LinkComponent: LinkRoteador,
      },
    },
    // Tabela vazia: a prancheta em branco (Ilustracao) sobre a mensagem da tabela.
    MuiDataGrid: {
      defaultProps: {
        slots: { noRowsOverlay: SemLinhas, noResultsOverlay: SemResultados },
      },
    },
    MuiCssBaseline: {
      styleOverrides: ({ vars }) => ({
        body: {
          backgroundColor: vars.palette.background.default,
        },
      }),
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: radiusControl,
          fontWeight: 700,
          minHeight: 40,
          textTransform: 'none',
        },
        containedPrimary: ({ theme }) => ({
          backgroundColor: primary,
          '&:hover': { backgroundColor: '#193750' },
          ...theme.applyStyles('dark', {
            backgroundColor: theme.vars.palette.primary.main,
            '&:hover': { backgroundColor: theme.vars.palette.primary.light },
          }),
        }),
        outlinedPrimary: ({ theme }) => ({
          borderColor: secondary,
          color: primary,
          '&:hover': { backgroundColor: 'rgb(47 107 152 / 0.07)', borderColor: primary },
          ...theme.applyStyles('dark', {
            borderColor: theme.vars.palette.primary.main,
            color: theme.vars.palette.primary.light,
            '&:hover': { backgroundColor: 'rgb(92 151 201 / 0.12)', borderColor: theme.vars.palette.primary.light },
          }),
        }),
      },
    },
    MuiCard: {
      styleOverrides: {
        root: ({ theme }) => ({
          border: `1px solid ${theme.vars.palette.divider}`,
          borderRadius: radiusCard,
          boxShadow: '0 1px 3px 0 rgb(0 0 0 / 0.05)',
          color: primary,
          ...theme.applyStyles('dark', { color: theme.vars.palette.text.primary, boxShadow: '0 1px 3px 0 rgb(0 0 0 / 0.4)' }),
        }),
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          borderRadius: radiusCard,
        },
        elevation1: ({ theme }) => ({
          border: `1px solid ${theme.vars.palette.divider}`,
          boxShadow: '0 1px 3px 0 rgb(0 0 0 / 0.05)',
        }),
        elevation2: ({ theme }) => ({
          border: `1px solid ${theme.vars.palette.divider}`,
          boxShadow: '0 4px 12px -2px rgb(0 0 0 / 0.08)',
        }),
        elevation3: ({ theme }) => ({
          border: `1px solid ${theme.vars.palette.divider}`,
          boxShadow: '0 8px 24px -4px rgb(0 0 0 / 0.1)',
        }),
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: radiusControl,
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: theme.vars.palette.secondary.main },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: theme.vars.palette.secondary.main },
        }),
        notchedOutline: ({ theme }) => ({
          borderColor: '#D9E1E8',
          ...theme.applyStyles('dark', { borderColor: '#34424F' }),
        }),
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&.Mui-focused': { color: theme.vars.palette.secondary.main },
        }),
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: radiusControl,
          fontWeight: 600,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: radiusCard,
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: ({ theme }) => ({
          backgroundColor: theme.vars.palette.secondary.main,
        }),
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          fontWeight: 700,
          textTransform: 'none',
        },
      },
    },
  },
});
