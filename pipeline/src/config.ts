import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

const ROOT_DIR = path.resolve(process.cwd());
const CONFIG_DIR = path.join(ROOT_DIR, 'config');

function loadYaml<T>(filename: string): T {
  const fullPath = path.join(CONFIG_DIR, filename);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return yaml.load(raw) as T;
}

export interface AppConfig {
  fontes: {
    estudos: {
      pubmed: {
        ativo: boolean;
        base_url: string;
        janela_dias: number;
        tipos_publicacao: string[];
        excluir_preprints: boolean;
      };
      openalex_latam: {
        ativo: boolean;
        base_url: string;
        paises_iso: string[];
        janela_dias: number;
        max_resultados: number;
      };
      scielo: {
        ativo: boolean;
        base_url: string;
        colecoes: string[];
        max_resultados: number;
      };
      crossref: {
        ativo: boolean;
        base_url: string;
      };
    };
    diretrizes: Array<{
      id: string;
      nome: string;
      tipo: string;
      url: string;
      ativo: boolean;
    }>;
  };
  periodicos: {
    camada_a: string[];
    camada_b: string[];
  };
  pesos: {
    pontuacao_minima_publicacao: number;
    delineamento: Record<string, any>;
    periodico: { camada_a: number; camada_b: number; outros_indexados: number };
    tamanho: {
      ensaio_ou_coorte: {
        grande_min: number; grande_pts: number;
        medio_min: number; medio_pts: number;
        pequeno_pts: number;
      };
      revisao_ou_metanalise: {
        grande_min: number; grande_pts: number;
        medio_min: number; medio_pts: number;
        pequeno_pts: number;
      };
    };
    desfecho_primario: { clinico: number; substituto: number; nao_identificado: number };
    relevancia_brasil: { alta_carga: number; demais: number };
    redacao: { min_palavras_abstract: number; max_caracteres_titulo: number };
  };
  especialidades: {
    condicoes_alta_carga_brasil: string[];
    especialidades_validas: string[];
  };
  termosProibidos: {
    proibidos_sensacionalismo: string[];
    proibidos_cliches_ia: string[];
  };
  env: {
    llmProvider: 'gemini' | 'openai';
    llmApiKey: string;
    modelTriage: string;
    modelWrite: string;
    maxArticlesPerDay: number;
    maxLlmCallsPerRun: number;
    contactEmail: string;
  };
}

export function loadConfig(): AppConfig {
  return {
    fontes: loadYaml('fontes.yml'),
    periodicos: loadYaml('periodicos.yml'),
    pesos: loadYaml('pesos.yml'),
    especialidades: loadYaml('especialidades.yml'),
    termosProibidos: loadYaml('termos-proibidos.yml'),
    env: {
      llmProvider: (process.env.LLM_PROVIDER === 'openai' ? 'openai' : 'gemini'),
      llmApiKey: process.env.LLM_API_KEY || '',
      modelTriage: process.env.LLM_MODEL_TRIAGE || 'gemini-2.0-flash',
      modelWrite: process.env.LLM_MODEL_WRITE || 'gemini-2.5-pro',
      maxArticlesPerDay: Math.max(1, Number(process.env.MAX_ARTICLES_PER_DAY || 8)),
      maxLlmCallsPerRun: Math.max(1, Number(process.env.MAX_LLM_CALLS_PER_RUN || 25)),
      contactEmail: process.env.PIPELINE_CONTACT_EMAIL || 'editorial@evidenciaclinicabr.org'
    }
  };
}
