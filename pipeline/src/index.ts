import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from './config.js';
import { collectPubMed } from './collectors/pubmed.js';
import { collectOpenAlexLatAm } from './collectors/openalex.js';
import { collectSciELO } from './collectors/scielo.js';
import { collectGuidelinesRss } from './collectors/rss.js';
import { scoreStudy } from './triage/scorer.js';
import { callLlmJson, LlmBudgetTracker } from './writer/llm.js';
import { ArticleOutputSchema, type ArticleOutput } from './writer/schema.js';
import { verifyArticle } from './writer/verifier.js';
import { writeMarkdownArticle } from './markdown.js';
import type { RawStudy } from './types.js';

const STATE_DIR = path.join(process.cwd(), 'pipeline', '.state');
const SEEN_FILE = path.join(STATE_DIR, 'seen.json');

interface SeenState {
  uids: string[];
  publishedToday: Record<string, number>;
}

function loadState(): SeenState {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  if (!fs.existsSync(SEEN_FILE)) return { uids: [], publishedToday: {} };
  return JSON.parse(fs.readFileSync(SEEN_FILE, 'utf-8')) as SeenState;
}

function saveState(state: SeenState): void {
  fs.writeFileSync(SEEN_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function deduplicate(items: RawStudy[], seenUids: Set<string>): RawStudy[] {
  const unique = new Map<string, RawStudy>();
  for (const item of items) {
    const key = item.pmid ? `pmid:${item.pmid}` : item.doi ? `doi:${item.doi}` : item.uid;
    if (seenUids.has(key) || unique.has(key)) continue;
    unique.set(key, item);
  }
  return [...unique.values()];
}

async function main() {
  const config = loadConfig();
  if (!config.env.llmApiKey) {
    console.log('[pipeline] LLM_API_KEY ausente. Defina a variável de ambiente para rodar triagem e redação.');
    return;
  }

  const state = loadState();
  const today = new Date().toISOString().split('T')[0];
  const alreadyToday = state.publishedToday[today] || 0;
  const remainingToday = Math.max(0, config.env.maxArticlesPerDay - alreadyToday);

  if (remainingToday === 0) {
    console.log(`[pipeline] Limite diário de ${config.env.maxArticlesPerDay} artigos já atingido hoje (${today}).`);
    return;
  }

  console.log('[pipeline] Iniciando coleta (PubMed, OpenAlex LatAm, SciELO, RSS)...');
  const [pm, oa, sc, rss] = await Promise.all([
    collectPubMed(config).catch(e => { console.error('[pubmed]', e.message); return []; }),
    collectOpenAlexLatAm(config).catch(e => { console.error('[openalex]', e.message); return []; }),
    collectSciELO(config).catch(e => { console.error('[scielo]', e.message); return []; }),
    collectGuidelinesRss(config).catch(e => { console.error('[rss]', e.message); return []; })
  ]);

  const seenSet = new Set(state.uids);
  const candidates = deduplicate([...rss, ...pm, ...oa, ...sc], seenSet);
  console.log(`[pipeline] ${candidates.length} candidatos inéditos coletados.`);

  const tracker = new LlmBudgetTracker(config.env.maxLlmCallsPerRun);
  let publishedCount = 0;

  for (const raw of candidates) {
    if (publishedCount >= remainingToday || !tracker.canCall()) break;

    try {
      const scored = await scoreStudy(raw, config, tracker);
      if (!scored || scored.score < config.pesos.pontuacao_minima_publicacao) {
        state.uids.push(raw.uid);
        continue;
      }

      const writeSystem = `Você é um jornalista científico de medicina baseada em evidências escrevendo em pt-BR (vírgula decimal, tom sóbrio, sem sensacionalismo, sem clichês).
Use EXCLUSIVAMENTE título, abstract e metadados fornecidos. Parafraseie sempre; não copie frases literais.
Proibido usar: ${[...config.termosProibidos.proibidos_sensacionalismo, ...config.termosProibidos.proibidos_cliches_ia].join(', ')}.
Responda em JSON estrito conforme o schema solicitado.`;

      const writeUser = `Gere um JSON com:
- titulo (pt-BR, até ${config.pesos.redacao.max_caracteres_titulo} caracteres, com população, intervenção e resultado)
- subtitulo_original (título original em inglês)
- especialidade (${scored.extraction.especialidade})
- tipo_publicacao ("Ensaio Clínico" | "Metanálise" | "Revisão Sistemática" | "Diretriz" | "Coorte Prospectiva")
- impacto ("Muda a conduta" | "Confirma prática atual" | "Resultado neutro/negativo")
- em_uma_frase
- o_que_foi_feito
- o_que_foi_encontrado (números absolutos, HR/RR/OR e IC 95% se presentes no abstract)
- como_interpretar (limitações do abstract + limitações inerentes ao delineamento)
- o_que_muda_na_pratica (nunca prescrever conduta; se evidência isolada não muda prática, declarar)
- referencia_vancouver

Dados:
Título: ${raw.title}
Periódico: ${raw.journal} (${raw.pubDate})
Autores: ${raw.authors.join(', ')}
PMID: ${raw.pmid || 'N/A'} | DOI: ${raw.doi || 'N/A'}
Abstract: ${raw.abstract}`;

      const rawJson = await callLlmJson<unknown>(config, tracker, config.env.modelWrite, writeSystem, writeUser);
      const draft: ArticleOutput = ArticleOutputSchema.parse(rawJson);

      const verification = await verifyArticle(raw, draft, config, tracker);
      if (!verification.aprovado) {
        console.warn(`[pipeline] Rascunho reprovado na verificação (${raw.uid}):`, verification.motivos);
        state.uids.push(raw.uid);
        continue;
      }

      const mdPath = writeMarkdownArticle(scored, draft);
      console.log(`[pipeline] Publicado (${scored.score} pts): ${mdPath}`);
      state.uids.push(raw.uid);
      publishedCount += 1;
      state.publishedToday[today] = (state.publishedToday[today] || 0) + 1;
    } catch (err: any) {
      console.error(`[pipeline] Erro processando ${raw.uid}:`, err.message);
    }
  }

  saveState(state);
  console.log(`[pipeline] Concluído. Publicados: ${publishedCount}. Chamadas LLM: ${tracker.getCount()}.`);
}

main();
