# Pendências de Feeds e Fontes Oficiais

Conforme regra editorial do projeto (*nunca inventar URL de feed*), apenas fontes com endpoint oficial de feed RSS/Atom ou API JSON pública validados foram ativadas em `config/fontes.yml`.

As organizações abaixo constam em `config/fontes.yml` com `ativo: false` porque não possuem feed RSS/Atom XML único e estável validado nesta entrega (muitas publicam suas diretrizes primariamente em páginas HTML dinâmicas ou diretamente via periódicos indexados no PubMed):

| Organização | Motivo / Situação | Alternativa Sugerida |
| :--- | :--- | :--- |
| **OMS (WHO)** | Portal `who.int/news-room` usa API JSON interna não documentada para diretrizes clínicas isoladas | Coletar via filtro PubMed `World Health Organization[Corporate Author]` |
| **USPSTF** | Portal web em Angular/webview sem feed RSS XML único validado | Monitorar publicações oficiais da USPSTF no *JAMA* via PubMed |
| **NICE** | Listagem HTML em `nice.org.uk/guidance/published` | Scraper HTML dedicado ou API oficial mediante cadastro |
| **AHA / ACC, ESC, ADA, KDIGO, IDSA, ASCO, ESMO** | Diretrizes publicadas em periódicos científicos específicos (*Circulation*, *Eur Heart J*, *Diabetes Care*, *Kidney Int*, etc.) | Já cobertas indiretamente pelo filtro `Practice Guideline` / `Guideline` no PubMed |
| **Ministério da Saúde / CONITEC** | Portal `gov.br/conitec` sem feed RSS padronizado para PCDTs | Coletor HTML para página de PCDTs vigentes / Diário Oficial |
| **ANVISA** | Portal `gov.br/anvisa` sem feed XML específico para alertas de farmacovigilância | Coletor HTML para seção de Alertas e Resoluções |
| **SBC, SBD, AMB, SBP, SBI, FEBRASGO** | Sociedades médicas brasileiras publicam PDFs/HTML em portais próprios ou em periódicos nacionais (*Arq Bras Cardiol*, *J Pediatr*) | Parte coberta via SciELO/OpenAlex; demais exigem adaptador HTML individual |
