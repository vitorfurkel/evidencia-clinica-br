export interface RawStudy {
  uid: string; // pmid:<id> ou doi:<doi> ou oa:<id> ou rss:<hash>
  source: 'pubmed' | 'openalex_latam' | 'scielo' | 'rss';
  pmid?: string;
  doi?: string;
  title: string;
  abstract: string;
  journal: string;
  pubDate: string;
  pubTypes: string[];
  authors: string[];
  funding?: string;
  isOpenAccess: boolean;
  url: string;
  isGuideline: boolean;
  guidelineOrg?: string;
  contentHash?: string;
}

export interface TriageExtraction {
  delineamento:
    | 'metanalise_ecr'
    | 'ensaio_clinico_randomizado'
    | 'metanalise_observacional'
    | 'coorte_prospectiva'
    | 'excluido'
    | 'outro';
  tamanho_amostral: number | null;
  numero_estudos: number | null;
  desfecho_primario: 'clinico' | 'substituto' | 'nao_identificado';
  condicao_brasil_alta_carga: boolean;
  especialidade: string;
  motivo_exclusao?: string;
}

export interface ScoredStudy {
  raw: RawStudy;
  extraction: TriageExtraction;
  score: number;
  breakdown: {
    delineamento: number;
    periodico: number;
    tamanho: number;
    desfecho: number;
    relevancia_brasil: number;
  };
}
