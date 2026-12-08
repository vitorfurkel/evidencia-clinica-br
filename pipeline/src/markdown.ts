import fs from 'node:fs';
import path from 'node:path';
import type { ScoredStudy } from './types.js';
import type { ArticleOutput } from './writer/schema.js';

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
}

export function writeMarkdownArticle(scored: ScoredStudy, draft: ArticleOutput): string {
  const { raw } = scored;
  const dateStr = raw.pubDate.slice(0, 10) || new Date().toISOString().split('T')[0];
  const slug = `${dateStr}-${slugify(draft.titulo)}`;
  const outDir = path.join(process.cwd(), 'src', 'content', 'artigos');
  fs.mkdirSync(outDir, { recursive: true });
  const filePath = path.join(outDir, `${slug}.md`);

  const frontmatter = {
    titulo: draft.titulo,
    subtitulo_original: draft.subtitulo_original,
    data_publicacao: dateStr,
    especialidade: draft.especialidade,
    tipo_publicacao: draft.tipo_publicacao,
    impacto: draft.impacto,
    periodico: raw.journal,
    pontuacao: scored.score,
    pmid: raw.pmid || '',
    doi: raw.doi || '',
    url_fonte: raw.url,
    acesso_aberto: raw.isOpenAccess,
    financiamento: raw.funding || 'Não declarado no resumo/metadados',
    em_uma_frase: draft.em_uma_frase
  };

  const yamlLines = Object.entries(frontmatter).map(([k, v]) => {
    if (typeof v === 'boolean' || typeof v === 'number') return `${k}: ${v}`;
    const safe = String(v).replace(/"/g, '\\"');
    return `${k}: "${safe}"`;
  });

  const doiLine = raw.doi ? `- **DOI:** [https://doi.org/${raw.doi}](https://doi.org/${raw.doi})` : '';
  const pmidLine = raw.pmid ? `- **PMID:** [${raw.pmid}](https://pubmed.ncbi.nlm.nih.gov/${raw.pmid}/)` : '';

  const body = `---
${yamlLines.join('\n')}
---

## Em uma frase
${draft.em_uma_frase}

## O que foi feito
${draft.o_que_foi_feito}

## O que foi encontrado
${draft.o_que_foi_encontrado}

## Como interpretar
${draft.como_interpretar}

## O que isso muda na prática
${draft.o_que_muda_na_pratica}

## Fonte
- **Referência (Vancouver):** ${draft.referencia_vancouver}
${doiLine}
${pmidLine}
- **Financiamento:** ${frontmatter.financiamento}
- **Acesso aberto:** ${raw.isOpenAccess ? 'Sim' : 'Não / Restrito'}
`;

  fs.writeFileSync(filePath, body.replace(/\n{3,}/g, '\n\n'), 'utf-8');
  return filePath;
}
