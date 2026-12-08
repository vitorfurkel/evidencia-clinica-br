import type { AppConfig } from '../config.js';
import type { RawStudy, ScoredStudy, TriageExtraction } from '../types.js';
import { callLlmJson, LlmBudgetTracker } from '../writer/llm.js';

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function getJournalTierScore(journal: string, config: AppConfig): number {
  const j = journal.toLowerCase();
  if (config.periodicos.camada_a.some(a => j.includes(a.toLowerCase()))) {
    return config.pesos.periodico.camada_a;
  }
  if (config.periodicos.camada_b.some(b => j.includes(b.toLowerCase()))) {
    return config.pesos.periodico.camada_b;
  }
  return config.pesos.periodico.outros_indexados;
}

export async function scoreStudy(
  raw: RawStudy,
  config: AppConfig,
  tracker: LlmBudgetTracker
): Promise<ScoredStudy | null> {
  if (!raw.isGuideline && wordCount(raw.abstract) < config.pesos.redacao.min_palavras_abstract) {
    return null;
  }

  const combinedText = `${raw.title} ${raw.abstract}`.toLowerCase();
  const excludedKw: string[] = config.pesos.delineamento.excluidos || [];
  if (!raw.isGuideline && excludedKw.some(kw => combinedText.includes(kw.toLowerCase()))) {
    return null;
  }

  const systemPrompt = `Você é um epidemiologista clínico fazendo triagem estrita de artigos médicos.
Use EXCLUSIVAMENTE o título e o abstract fornecidos. Nunca use conhecimento externo.
Retorne JSON válido com as chaves exatas:
{
  "delineamento": "metanalise_ecr" | "ensaio_clinico_randomizado" | "metanalise_observacional" | "coorte_prospectiva" | "excluido" | "outro",
  "tamanho_amostral": number | null,
  "numero_estudos": number | null,
  "desfecho_primario": "clinico" | "substituto" | "nao_identificado",
  "condicao_brasil_alta_carga": boolean,
  "especialidade": string,
  "motivo_exclusao": string | null
}`;

  const userPrompt = `Especialidades válidas: ${config.especialidades.especialidades_validas.join(', ')}
Condições de alta carga no Brasil: ${config.especialidades.condicoes_alta_carga_brasil.join(', ')}

Título: ${raw.title}
Periódico: ${raw.journal}
Abstract: ${raw.abstract}`;

  const extraction = await callLlmJson<TriageExtraction>(
    config,
    tracker,
    config.env.modelTriage,
    systemPrompt,
    userPrompt
  );

  if (extraction.delineamento === 'excluido' && !raw.isGuideline) {
    return null;
  }

  const dPts = Number(config.pesos.delineamento[extraction.delineamento] ?? 0);
  const pPts = getJournalTierScore(raw.journal, config);

  let tPts = 0;
  if (extraction.delineamento === 'metanalise_ecr' || extraction.delineamento === 'metanalise_observacional') {
    const nEst = extraction.numero_estudos ?? 0;
    const cfg = config.pesos.tamanho.revisao_ou_metanalise;
    if (nEst >= cfg.grande_min) tPts = cfg.grande_pts;
    else if (nEst >= cfg.medio_min) tPts = cfg.medio_pts;
    else if (nEst > 0) tPts = cfg.pequeno_pts;
  } else {
    const nPac = extraction.tamanho_amostral ?? 0;
    const cfg = config.pesos.tamanho.ensaio_ou_coorte;
    if (nPac >= cfg.grande_min) tPts = cfg.grande_pts;
    else if (nPac >= cfg.medio_min) tPts = cfg.medio_pts;
    else if (nPac > 0) tPts = cfg.pequeno_pts;
  }

  const oPts = Number(config.pesos.desfecho_primario[extraction.desfecho_primario] ?? 0);
  const bPts = extraction.condicao_brasil_alta_carga
    ? config.pesos.relevancia_brasil.alta_carga
    : config.pesos.relevancia_brasil.demais;

  const total = raw.isGuideline ? 100 : (dPts + pPts + tPts + oPts + bPts);

  return {
    raw,
    extraction,
    score: total,
    breakdown: {
      delineamento: dPts,
      periodico: pPts,
      tamanho: tPts,
      desfecho: oPts,
      relevancia_brasil: bPts
    }
  };
}
