import { XMLParser } from 'fast-xml-parser';
import type { AppConfig } from '../config.js';
import type { RawStudy } from '../types.js';

const parser = new XMLParser({ ignoreAttributes: false, textNodeName: '_text' });

function toText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join(' ');
  if (typeof node === 'object') {
    if (node._text) return String(node._text);
    return Object.values(node).map(toText).join(' ');
  }
  return '';
}

async function fetchCrossrefMetadata(doi: string, baseUrl: string, email: string) {
  try {
    const res = await fetch(`${baseUrl}/${encodeURIComponent(doi)}?mailto=${encodeURIComponent(email)}`);
    if (!res.ok) return null;
    const json = await res.json() as any;
    const msg = json?.message;
    if (!msg) return null;
    const funder = Array.isArray(msg.funder) && msg.funder.length > 0
      ? msg.funder.map((f: any) => f.name).filter(Boolean).join('; ')
      : undefined;
    const isOA = Array.isArray(msg.license) && msg.license.some((l: any) =>
      String(l.URL || '').includes('creativecommons.org')
    );
    return { funder, isOA };
  } catch {
    return null;
  }
}

export async function collectPubMed(config: AppConfig): Promise<RawStudy[]> {
  const pm = config.fontes.estudos.pubmed;
  if (!pm.ativo) return [];

  const allJournals = [...config.periodicos.camada_a, ...config.periodicos.camada_b];
  const uniqueJournals = [...new Set(allJournals)].map(j => `"${j}"[Journal]`).join(' OR ');
  const pubTypes = pm.tipos_publicacao.map(t => `"${t}"[Publication Type]`).join(' OR ');
  const preprintExclusion = pm.excluir_preprints ? ' NOT "Preprint"[Publication Type]' : '';

  const term = `(${uniqueJournals}) AND (${pubTypes})${preprintExclusion}`;
  const esearchUrl = `${pm.base_url}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(term)}&reldate=${pm.janela_dias}&datetype=pdat&retmax=30&retmode=json&email=${encodeURIComponent(config.env.contactEmail)}`;

  const searchRes = await fetch(esearchUrl);
  if (!searchRes.ok) throw new Error(`PubMed esearch HTTP ${searchRes.status}`);
  const searchData = await searchRes.json() as any;
  const ids: string[] = searchData?.esearchresult?.idlist || [];
  if (ids.length === 0) return [];

  const efetchUrl = `${pm.base_url}/efetch.fcgi?db=pubmed&id=${ids.join(',')}&retmode=xml&email=${encodeURIComponent(config.env.contactEmail)}`;
  const fetchRes = await fetch(efetchUrl);
  if (!fetchRes.ok) throw new Error(`PubMed efetch HTTP ${fetchRes.status}`);
  const xmlText = await fetchRes.text();
  const parsed = parser.parse(xmlText);

  const rawArticles = parsed?.PubmedArticleSet?.PubmedArticle;
  const articles = Array.isArray(rawArticles) ? rawArticles : rawArticles ? [rawArticles] : [];
  const results: RawStudy[] = [];

  for (const art of articles) {
    const medline = art?.MedlineCitation;
    const article = medline?.Article;
    if (!medline || !article) continue;

    const pmid = toText(medline.PMID).trim();
    const title = toText(article.ArticleTitle).trim();
    const abstractText = toText(article.Abstract?.AbstractText).replace(/\s+/g, ' ').trim();
    const journal = toText(article.Journal?.Title || article.Journal?.ISOAssistance || medline.MedlineJournalInfo?.MedlineTA).trim();

    const idList = art?.PubmedData?.ArticleIdList?.ArticleId;
    const idArr = Array.isArray(idList) ? idList : idList ? [idList] : [];
    const doiObj = idArr.find((x: any) => x?.['@_IdType'] === 'doi');
    const pmcObj = idArr.find((x: any) => x?.['@_IdType'] === 'pmc');
    const doi = doiObj ? toText(doiObj).trim() : undefined;

    const pubTypeNodes = article.PublicationTypeList?.PublicationType;
    const pubTypesArr = (Array.isArray(pubTypeNodes) ? pubTypeNodes : pubTypeNodes ? [pubTypeNodes] : [])
      .map(toText)
      .filter(Boolean);

    const authorNodes = article.AuthorList?.Author;
    const authors = (Array.isArray(authorNodes) ? authorNodes : authorNodes ? [authorNodes] : [])
      .slice(0, 6)
      .map((a: any) => `${toText(a.LastName)} ${toText(a.Initials)}`.trim())
      .filter(Boolean);

    const year = toText(article.Journal?.JournalIssue?.PubDate?.Year) || String(new Date().getFullYear());
    const month = toText(article.Journal?.JournalIssue?.PubDate?.Month) || '01';
    const day = toText(article.Journal?.JournalIssue?.PubDate?.Day) || '01';

    let funding: string | undefined;
    let isOpenAccess = Boolean(pmcObj);

    if (doi && config.fontes.estudos.crossref.ativo) {
      const cr = await fetchCrossrefMetadata(doi, config.fontes.estudos.crossref.base_url, config.env.contactEmail);
      if (cr?.funder) funding = cr.funder;
      if (cr?.isOA) isOpenAccess = true;
    }

    const isGuideline = pubTypesArr.some(pt => /guideline/i.test(pt));

    results.push({
      uid: pmid ? `pmid:${pmid}` : `doi:${doi}`,
      source: 'pubmed',
      pmid: pmid || undefined,
      doi,
      title,
      abstract: abstractText,
      journal,
      pubDate: `${year}-${month}-${day}`,
      pubTypes: pubTypesArr,
      authors,
      funding,
      isOpenAccess,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      isGuideline
    });
  }

  return results;
}
