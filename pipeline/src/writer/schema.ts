import { z } from 'zod';

export const ArticleOutputSchema = z.object({
  titulo: z.string().min(10).max(90),
  subtitulo_original: z.string().min(5),
  especialidade: z.string().min(3),
  tipo_publicacao: z.enum(['Ensaio Clínico', 'Metanálise', 'Revisão Sistemática', 'Diretriz', 'Coorte Prospectiva']),
  impacto: z.enum(['Muda a conduta', 'Confirma prática atual', 'Resultado neutro/negativo']),
  em_uma_frase: z.string().min(20),
  o_que_foi_feito: z.string().min(40),
  o_que_foi_encontrado: z.string().min(40),
  como_interpretar: z.string().min(40),
  o_que_muda_na_pratica: z.string().min(30),
  referencia_vancouver: z.string().min(15)
});

export type ArticleOutput = z.infer<typeof ArticleOutputSchema>;
