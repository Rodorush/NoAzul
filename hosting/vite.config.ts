import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  build: {
    // Nenhum trecho embutido no HTML: a política de segurança do firebase.json só aceita arquivo.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    sourcemap: false,
    // As bibliotecas num arquivo só delas: a publicação que muda a página não faz baixá-las de novo.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'bibliotecas', test: /node_modules/ }] } },
    },
  },
  server: {
    // A configuração do Firebase vem do emulador do Hosting, como na página publicada.
    proxy: { '/__': 'http://127.0.0.1:5000' },
    // O WSL não recebe os avisos de mudança dos arquivos que ficam no disco do Windows.
    watch: { usePolling: true, interval: 500 },
  },
  test: { include: ['src/**/*.test.ts'] },
});
