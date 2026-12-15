import { execFileSync } from 'node:child_process';
import { defineConfig, type Plugin, type Rollup } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { lerCommits } from './src/features/home/novidadesCore';

/**
 * Arquivos do build que não mudam a cada publicação (custos, 2026-12-15). Sem isto, a entrada levava junto as bibliotecas
 * e o código comum, e todas as telas a importavam; a entrada também tem a tabela de rotas, que muda com qualquer tela.
 * Então qualquer commit mudava o nome de ~300 dos ~390 arquivos, e cada navegador aberto baixava de novo ~3,4 MB.
 * Agora o que a entrada carrega de saída vai para dois arquivos que as telas importam: "vendor" (bibliotecas) e
 * "app-base" (código nosso comum); a entrada fica só com main.tsx e App.tsx, e nenhuma tela a importa. O plotly e o
 * exceljs, carregados só por quem abre gráfico ou exporta, ganham arquivo com nome fixo para ficarem fora do precache.
 */
function arquivoDoModulo() {
  let inicial: Set<string> | null = null;
  return (id: string, { getModuleIds, getModuleInfo }: Rollup.ManualChunkMeta) => {
    if (/[\\/]node_modules[\\/](plotly\.js|react-plotly\.js)[\\/]/.test(id)) return 'plotly';
    if (/[\\/]node_modules[\\/]exceljs[\\/]/.test(id)) return 'exceljs';
    if (!inicial) {
      // O que a entrada carrega de saída: os módulos alcançados por import estático a partir dela.
      inicial = new Set();
      const fila = [...getModuleIds()].filter((m) => getModuleInfo(m)?.isEntry);
      while (fila.length) {
        const m = fila.pop()!;
        if (inicial.has(m)) continue;
        inicial.add(m);
        fila.push(...(getModuleInfo(m)?.importedIds ?? []));
      }
    }
    if (!inicial.has(id)) return undefined;
    const limpo = id.replace(/\\/g, '/');
    if (/\/src\/(main|App)\.tsx$/.test(limpo)) return undefined;
    if (limpo.includes('/node_modules/') || id.startsWith('\0')) return 'vendor';
    return limpo.includes('/src/') ? 'app-base' : undefined;
  };
}

// Novidades da Home: os commits do main, lidos do git na hora do build (o deploy baixa os últimos 300; ver
// .github/workflows). Sem git, a lista vem vazia e a Home só não mostra novidades.
function novidades(): Plugin {
  const id = 'virtual:novidades';
  return {
    name: 'ledur-novidades',
    resolveId: (i) => (i === id ? `\0${id}` : null),
    load(i) {
      if (i !== `\0${id}`) return null;
      let log = '';
      try { log = execFileSync('git', ['log', '-300', '--no-merges', '--pretty=%cs%x09%s'], { encoding: 'utf8' }); } catch { /* sem git */ }
      return `export default ${JSON.stringify(lerCommits(log))};`;
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    novidades(),
    VitePWA({
      // Versão nova fica esperando até o usuário clicar em "Atualizar agora" (PwaUpdateBanner).
      registerType: 'prompt',
      manifest: false,
      includeAssets: [
        'logo-ledur-branco.png',
        'apple-touch-icon.png',
        'perfil1.svg',
        'perfil2.svg',
        'icons/icon-192x192.png',
        'icons/icon-512x512.png'
      ],
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp,woff,woff2}'],
        // o corvo 3D (three.js) só baixa para quem liga a ferramenta Corvo
        globIgnores: ['**/plotly-*.js', '**/exceljs-*.js', '**/corvo3d-*.js'],
        navigateFallback: '/index.html',
        // Link curto da nota do CronoLog: vai ao Hosting (Function logisticaNotaLink), não ao app.
        navigateFallbackDenylist: [/^\/n\//],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        // Push dos avisos do sistema (notificação do Windows/Android): public/push-sw.js.
        importScripts: ['push-sw.js'],
      },
      devOptions: {
        enabled: false,
      },      
    })
  ],
  build: {
    // evita o warning de 500 kB
    chunkSizeWarningLimit: 2000,
    rollupOptions: { output: { manualChunks: arquivoDoModulo() } },
  }
});
