# Evidência Clínica BR

Portal estático de jornalismo médico baseado em evidências em português do Brasil (pt-BR), voltado a médicos e estudantes de medicina. Sem backend, sem banco de dados, sem cookies e sem rastreadores.

## Arquitetura

- **Frontend estático**: Astro + TypeScript (`src/`), conteúdo em Markdown com frontmatter (`src/content/artigos/`), busca offline/estática com **Pagefind**.
- **Pipeline automatizado**: TypeScript em Node 20 (`pipeline/src/`), executado a cada 6 horas via GitHub Actions (`.github/workflows/pipeline.yml`):
  1. **Coleta**: PubMed E-utilities + Crossref + OpenAlex (Brasil e América Latina) + SciELO ArticleMeta + RSS/Atom (`config/fontes.yml`).
  2. **Triagem**: Pontuação objetiva de 0 a 100 (`config/pesos.yml`, corte ≥ 60) com apoio de `LLM_MODEL_TRIAGE` apenas sobre título e abstract.
  3. **Redação**: JSON validado por schema Zod (`LLM_MODEL_WRITE`) usando apenas título, abstract e metadados.
  4. **Verificação**: Checagem determinística contra `config/termos-proibidos.yml` + checagem numérica com `LLM_MODEL_TRIAGE`.
  5. **Publicação**: Geração de Markdown em `src/content/artigos/`, commit automático, build do Astro + Pagefind e deploy.

## Configuração Local

```bash
npm install
cp .env.example .env
# Preencha LLM_API_KEY no arquivo .env
npm run pipeline
npm run build
npm run preview
```

## Deploy

### Cloudflare Pages (Padrão)
1. Crie um projeto no Cloudflare Pages conectado ao repositório ou via GitHub Actions.
2. Defina os secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no GitHub (e `LLM_API_KEY`).
3. O workflow `.github/workflows/pipeline.yml` realiza o build (`npm run build`, gerando `dist/` com Pagefind) e publica automaticamente.

### GitHub Pages (Alternativa)
1. Em `astro.config.mjs`, ajuste `site` e `base` conforme o nome do repositório (`https://<usuario>.github.io/<repo>`).
2. Substitua o step de deploy do Cloudflare no `.github/workflows/pipeline.yml` por `actions/upload-pages-artifact@v3` (apontando para `dist`) + `actions/deploy-pages@v4`.
3. Em *Settings → Pages* no GitHub, selecione **GitHub Actions** como fonte de deploy.
