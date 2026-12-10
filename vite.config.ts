import { execFileSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { lerCommits } from './src/features/home/novidadesCore';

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
        globIgnores: ['**/react-plotly-*.js', '**/corvo3d-*.js'],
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
  }
});
