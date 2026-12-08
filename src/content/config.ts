import { defineCollection, z } from 'astro:content';

const artigos = defineCollection({
  type: 'content',
  schema: z.object({
    titulo: z.string(),
    subtitulo_original: z.string(),
    data_publicacao: z.string(),
    especialidade: z.string(),
    tipo_publicacao: z.string(),
    impacto: z.string(),
    periodico: z.string(),
    pontuacao: z.number(),
    pmid: z.string().optional(),
    doi: z.string().optional(),
    url_fonte: z.string(),
    acesso_aberto: z.boolean(),
    financiamento: z.string(),
    em_uma_frase: z.string()
  })
});

export const collections = { artigos };
