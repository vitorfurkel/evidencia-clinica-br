import type { AppConfig } from '../config.js';
import type { RawStudy } from '../types.js';

function reconstructAbstract(invertedIndex: Record<string, number[]> | undefined): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export async function collectOpenAlexLatAm(config: AppConfig): Promise<RawStudy[]> {
  const oa = config.fontes.estudos.openalex_latam;
  if (!oa.ativo) return [];

  const start = new Date();
  start.setDate(start.getDate() - oa.janela_dias);
  const startIso = start.toISOString().split('T')[0];

  const filter = [
    `authorships.institutions.country_code:${oa.paises_iso.join('|')}`,
    'primary_topic.domain.id:https://openalex.org/domains/4',
    `from_publication_date:${startIso}`,
    'has_abstract:true'
  ].join(',');

  const url = `${oa.base_url}?filter=${encodeURIComponent(filter)}&search=${encodeURIComponent('randomized OR clinical trial OR meta-analysis OR guideline')}&sort=publication_date:desc&per-page=${oa.max_resultados}&mailto=${encodeURIComponent(config.env.contactEmail)}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenAlex HTTP ${res.status}`);
  const data = await res.json() as any;
  const items = data?.results || [];

  const studies: RawStudy[] = [];
  for (const item of items) {
    if (item.type === 'preprint') continue;
    const abstract = reconstructAbstract(item.abstract_inverted_index);
    if (!abstract) continue;

    const pmid = item.ids?.pmid
      ? String(item.ids.pmid).replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//, '').replace(/\/$/, '')
      : undefined;
    const doi = item.doi ? String(item.doi).replace(/^https?:\/\/doi\.org\//, '') : undefined;
    const title = String(item.title || '').trim();
    const journal = String(item.primary_location?.source?.display_name || 'Periódico Indexado (LatAm)').trim();
    const authors = (item.authorships || [])
      .slice(0, 6)
      .map((a: any) => a?.author?.display_name)
      .filter(Boolean);

    studies.push({
      uid: pmid ? `pmid:${pmid}` : doi ? `doi:${doi}` : `oa:${String(item.id).split('/').pop()}`,
      source: 'openalex_latam',
      pmid,
      doi,
      title,
      abstract,
      journal,
      pubDate: item.publication_date || startIso,
      pubTypes: [item.type || 'article'],
      authors,
      isOpenAccess: Boolean(item.open_access?.is_oa),
      url: doi ? `https://doi.org/${doi}` : String(item.id),
      isGuideline: /guideline|diretriz/i.test(title)
    });
  }

  return studies;
}
