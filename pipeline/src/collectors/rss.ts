import crypto from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import type { AppConfig } from '../config.js';
import type { RawStudy } from '../types.js';

const parser = new XMLParser({ ignoreAttributes: false, textNodeName: '_text' });

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function collectGuidelinesRss(config: AppConfig): Promise<RawStudy[]> {
  const activeFeeds = config.fontes.diretrizes.filter(d => d.ativo && d.tipo === 'rss');
  const collected: RawStudy[] = [];

  for (const feed of activeFeeds) {
    try {
      const res = await fetch(feed.url);
      if (!res.ok) continue;
      const xml = await res.text();
      const parsed = parser.parse(xml);

      const itemsRaw = parsed?.rss?.channel?.item || parsed?.feed?.entry || [];
      const items = Array.isArray(itemsRaw) ? itemsRaw : [itemsRaw];

      for (const item of items.slice(0, 10)) {
        const title = stripHtml(String(item.title?._text || item.title || ''));
        const summary = stripHtml(String(item.description?._text || item.description || item.summary?._text || item.summary || ''));
        const link = String(item.link?.['@_href'] || item.link?._text || item.link || feed.url);
        if (!title || !summary) continue;

        const hash = crypto.createHash('sha256').update(`${feed.id}:${title}:${summary}`).digest('hex').slice(0, 16);

        collected.push({
          uid: `rss:${feed.id}:${hash}`,
          source: 'rss',
          title,
          abstract: summary,
          journal: feed.nome,
          pubDate: String(item.pubDate || item.updated || new Date().toISOString().split('T')[0]),
          pubTypes: ['Guideline'],
          authors: [feed.nome],
          isOpenAccess: true,
          url: link,
          isGuideline: true,
          guidelineOrg: feed.nome,
          contentHash: hash
        });
      }
    } catch {
      // Logado no orquestrador sem interromper demais fontes
    }
  }

  return collected;
}
