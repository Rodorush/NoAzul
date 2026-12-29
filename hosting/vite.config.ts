import { execFileSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** A tag da versão, sem o "v". Fora dela, a última tag e o commit, com "-dirty" se há mudança sem commit. */
function versaoDoGit(): string {
  const descrever = ['describe', '--tags', '--match', 'v[0-9]*', '--always', '--dirty'];
  try {
    return execFileSync('git', descrever, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().replace(/^v/, '');
  } catch {
    return '0 (sem git)';
  }
}

const VERSAO = versaoDoGit();

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'versao',
      // A aba aberta compara a versão dela com a deste arquivo, que é a do ar.
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'versao.json', source: JSON.stringify({ versao: VERSAO }) });
      },
    },
  ],
  define: { __VERSAO__: JSON.stringify(VERSAO) },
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
