import type { AppConfig } from '../config.js';
import type { RawStudy } from '../types.js';
import { callLlmJson, LlmBudgetTracker } from './llm.js';
import type { ArticleOutput } from './schema.js';

export interface VerificationResult {
  aprovado: boolean;
  motivos: string[];
}

export async function verifyArticle(
  raw: RawStudy,
  draft: ArticleOutput,
  config: AppConfig,
  tracker: LlmBudgetTracker
): Promise<VerificationResult> {
  const motivos: string[] = [];

  const fullText = [
    draft.titulo,
    draft.em_uma_frase,
    draft.o_que_foi_feito,
    draft.o_que_foi_encontrado,
    draft.como_interpretar,
    draft.o_que_muda_na_pratica
  ].join(' ').toLowerCase();

  const banned = [
    ...config.termosProibidos.proibidos_sensacionalismo,
    ...config.termosProibidos.proibidos_cliches_ia
  ];

  for (const term of banned) {
    if (fullText.includes(term.toLowerCase())) {
      motivos.push(`Termo proibido encontrado: "${term}"`);
    }
  }

  if (draft.titulo.length > config.pesos.redacao.max_caracteres_titulo) {
    motivos.push(`Título excede ${config.pesos.redacao.max_caracteres_titulo} caracteres.`);
  }

  const systemPrompt = `Você é um verificador factual de jornalismo científico.
Compare o rascunho em pt-BR com o título e o abstract originais.
Verifique se TODOS os números, medidas de efeito (HR, RR, OR, IC 95%, p-valor), amostra e conclusões são fiéis ao abstract e não exageram resultados não significativos.
Retorne JSON: { "fiel": boolean, "problemas": string[] }`;

  const userPrompt = `ORIGINAL:
Título: ${raw.title}
Abstract: ${raw.abstract}

RASCUNHO:
${JSON.stringify(draft, null, 2)}`;

  const check = await callLlmJson<{ fiel: boolean; problemas: string[] }>(
    config,
    tracker,
    config.env.modelTriage,
    systemPrompt,
    userPrompt
  );

  if (!check.fiel) {
    motivos.push(...(check.problemas || ['Inconsistência factual detectada pela verificação.']));
  }

  return {
    aprovado: motivos.length === 0,
    motivos
  };
}
