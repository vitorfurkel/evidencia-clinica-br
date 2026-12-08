import type { AppConfig } from '../config.js';
import type { RawStudy } from '../types.js';

export async function collectSciELO(config: AppConfig): Promise<RawStudy[]> {
  const sc = config.fontes.estudos.scielo;
  if (!sc.ativo) return [];

  const studies: RawStudy[] = [];
  for (const col of sc.colecoes) {
    const url = `${sc.base_url}?collection=${encodeURIComponent(col)}&limit=${sc.max_resultados}&format=json`;
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json() as any;
      const objects = data?.objects || [];
      for (const item of objects) {
        const title = item?.title || '';
        const abstract = item?.abstract || '';
        if (!title || !abstract) continue;
        const doi = item?.doi || undefined;
        studies.push({
          uid: doi ? `doi:${doi}` : `scielo:${item?.code || Math.random().toString(36).slice(2)}`,
          source: 'scielo',
          doi,
          title,
          abstract,
          journal: item?.journal_title || 'SciELO Brasil',
          pubDate: item?.publication_date || new Date().toISOString().split('T')[0],
          pubTypes: ['article'],
          authors: [],
          isOpenAccess: true,
          url: doi ? `https://doi.org/${doi}` : `https://www.scielo.br/`,
          isGuideline: /diretriz|guideline/i.test(title)
        });
      }
    } catch {
      // Falha silenciosa em coleção individual para não abortar o pipeline
    }
  }
  return studies;
}
