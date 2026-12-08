import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://evidencia-clinica-br.pages.dev',
  output: 'static',
  build: {
    format: 'directory'
  }
});
