/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

// Novidades da Home, geradas do git log no build (vite.config.ts).
declare module 'virtual:novidades' {
  const novidades: import('./features/home/novidadesCore').Novidade[];
  export default novidades;
}
