# Plano de SEO e GEO do NixVet

Escrito para Lucas e Marcelo Kaiser decidirem prioridade. GEO aqui é a otimização
para mecanismos generativos (ChatGPT, Gemini, Perplexity, AI Overviews do Google):
ser citado e recomendado na resposta, não só aparecer numa lista de links.

Onde a afirmação não foi verificada, está marcado.

## Estado em 22/12/2026

A fase 1 está no ar, menos a verificação do Search Console e do Bing, que depende das contas da empresa. As fases 2 a 5
não começaram. Conferido no site em produção, não só no código.

| Item da fase 1 | Estado |
|---|---|
| Sitemap gerado da lista de páginas públicas (`PAGINAS_PUBLICAS` em `lib/seo.ts`) | No ar |
| `Organization` em JSON-LD na home | No ar, sem `sameAs`: ainda não existe perfil oficial da marca |
| Crawlers de IA nomeados no `robots.txt`, com acesso às páginas públicas | No ar. **Falta o chefe confirmar** (decisão 1 da seção 8) |
| `llms.txt` | No ar |
| GA4 | O ID está no build e o script carrega depois do consentimento de cookies. **Não conferi** se os dados chegam no painel |
| Search Console e Bing Webmaster | **Pendente.** O código põe a tag de verificação quando `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` e `NEXT_PUBLIC_BING_SITE_VERIFICATION` existem no vault, e elas ainda não existem |

Para fechar a fase 1: criar a propriedade nas duas ferramentas, gravar os dois tokens no vault (ambiente hml), fazer
**deploy** (restart não serve, a variável entra no build), validar e enviar o sitemap.

**Correção no `robots.txt` (22/12/2026).** A área logada estava bloqueada com barra no final (`Disallow: /dashboard/`),
o que bloqueia `/dashboard/x` mas deixa o próprio `/dashboard` rastreável, e o `/balcao` não estava na lista. Agora a
lista sai das rotas do portão de sessão (`ROTAS_PROTEGIDAS`), que o build já confere contra as pastas, e as regras vão
sem barra. `/termos-servicos-aplicativo` ganhou um `Allow` próprio para não cair no bloqueio de `/termos`.

## 1. O que existia antes da fase 1 (verificado no código em 21/12/2026)

- Home com `FAQPage` e `SoftwareApplication` em JSON-LD, preços no `Offer`, canonical e Open Graph 1200x630.
- `robots.ts` (permite tudo, bloqueia a área logada) e `sitemap.ts` (6 URLs: home, register, login e 3 páginas legais).
- Páginas legais, login e cadastro com metadata própria.
- `npm run smoke` confere h1 único, títulos distintos, JSON-LD, og:image, robots, sitemap e peso de asset.

## 2. Lacunas

1. **Só existe uma página de conteúdo** (a home). Não há página por intenção de busca: prontuário veterinário, agenda, WhatsApp com IA, financeiro, plano para veterinário autônomo.
2. **Nenhum conteúdo de pergunta e resposta fora do FAQ da home.** É o formato que mais serve a busca e ao GEO.
3. **Sem medição.** Não havia GA4 nem Search Console. O GA4 entrou; o Search Console ainda não (ver o estado acima). Sem isso não dá para provar nenhum resultado.
4. **Sem posicionamento sobre crawlers de IA.** O `robots.ts` permitia tudo por omissão. Agora permite de forma explícita, à espera da confirmação do chefe.
5. **Sem presença fora do site.** Modelos generativos e o Google leem também diretórios, avaliações e comunidades. Não há perfil do Google Business, nem página em diretórios de software.
6. **Landing só em português**, enquanto o app tem pt/en/es. Sem `hreflang`.
7. **Sem páginas de comparação** ("NixVet vs planilha", "NixVet vs outros sistemas").

## 3. Plano de SEO

**Base técnica (poucos dias, risco baixo)**
- Registrar o domínio no Google Search Console e no Bing Webmaster e enviar o sitemap.
- Ligar o GA4 com consentimento (o `NEXT_PUBLIC_GA_ID` já tem caminho no Dockerfile, ver CLAUDE.md).
- Acrescentar `Organization` com `sameAs` (redes, Google Business) e `BreadcrumbList` nas páginas novas.
- Gerar o sitemap a partir da lista de páginas públicas, para página nova não ficar fora.
- Manter o smoke como trava: página pública nova precisa de h1 único, título e descrição próprios.

**Páginas novas (o grosso do ganho)** Uma por intenção, cada uma com h1 claro, resposta direta no começo, FAQ própria e chamada para o teste grátis:
1. Sistema de prontuário veterinário.
2. Agenda e lembretes para clínica veterinária.
3. WhatsApp com IA para clínica veterinária.
4. Financeiro e DRE para clínica veterinária.
5. Internação, anestesia e receita digital.
6. Sistema para veterinário autônomo (volante), quando o experimento Autônomo for decidido (PV-262 a 271). Ver o cuidado da seção 6.
7. Planos e preços (já existe a seção na home; vale uma página própria).

**Conteúdo** Guias curtos e úteis a quem decide a compra: como montar o fluxo de uma clínica sem papel, o que a receita veterinária digital exige, como reduzir faltas na agenda. Só publicar o que a equipe sabe sustentar.

## 4. Plano de GEO

O que se sabe com segurança é que esses mecanismos citam páginas que respondem a pergunta de forma direta, com fato conferível, e que estão em fontes que o mecanismo considera confiáveis. **Não há regra pública e estável de como cada modelo escolhe fontes**; o que segue é boa prática, não garantia.

1. **Escrever para ser citado**
   - Título de seção em forma de pergunta, resposta direta nas primeiras duas frases, depois o detalhe.
   - Fatos específicos e verificáveis (o que o sistema faz, limites, preços, quanto tempo leva o cadastro), em lista ou tabela. Evitar adjetivo sem dado.
   - Data de atualização e autoria visíveis nas páginas de conteúdo.
2. **Uma fonte única do dado.** Preço, planos e FAQ já saem de um lugar só (`lib/plans.ts`, `faq-items`) e alimentam o JSON-LD. Manter assim: modelo que lê duas versões diferentes do preço cita a errada.
3. **Crawlers de IA no `robots.ts`.** Decisão do chefe: permitir (`GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, entre outros) as páginas públicas de marketing, e manter bloqueada a área logada, como já está. Recomendação: permitir, porque o que queremos é ser citado.
4. **`llms.txt`** (arquivo na raiz resumindo o site para modelos). Custo de uma hora. **Não verifiquei que algum grande mecanismo o use hoje**; tratar como aposta barata, não como pilar.
5. **Presença fora do site**, que costuma pesar mais que o próprio site para recomendação: perfil do Google Business, cadastro em diretórios de software (Capterra, GetApp, Software Advice, entre outros; conferir quais aceitam sistema para veterinária), canal no YouTube com demonstrações, e participação em comunidades de veterinários. Isso depende de gente, não de código.
6. **Avaliações e casos reais.** Depoimento só com consentimento e dado real. Hoje não há cliente real (ver memória do projeto), então isso fica para depois do primeiro piloto.

## 5. Medição

- **SEO:** impressões, cliques e posição por página no Search Console; cadastros iniciados e concluídos no GA4, por origem.
- **GEO:** não há painel oficial. Método manual: um conjunto fixo de 15 a 20 perguntas ("melhor sistema para clínica veterinária", "software de prontuário veterinário com WhatsApp", etc.), feitas todo mês nos principais assistentes, anotando se o NixVet aparece, em que posição e com qual descrição. Planilha simples, mesma pessoa, mesmo roteiro.
- Meta inicial realista: aparecer na resposta de ao menos algumas das perguntas de marca e de categoria em 3 a 6 meses. **Este prazo é estimativa, não promessa.**

## 6. Cuidados

- **Plano Autônomo (R$ 99) não é público** (PV-263, `public=false`). A página para veterinário autônomo e qualquer menção ao plano só entram quando o chefe decidir a visibilidade (pergunta em aberto no PRD do Marcelo C.).
- **Não inventar número, depoimento nem selo.** Texto que um modelo cita errado volta como erro de produto.
- **Claim regulatório** (receita digital, assinatura ICP-Brasil, CFMV, MAPA): só afirmar o que está implementado e conferido. A assinatura digital está em espera (PV-178 a 182).
- **Dado do cliente nunca entra em conteúdo público.** LGPD.
- **Conteúdo gerado por IA** precisa de revisão de quem conhece clínica veterinária antes de publicar.
- **Páginas legais** continuam só em português (decisão registrada no CLAUDE.md).

## 7. Fases sugeridas

| Fase | O que | Esforço | Depende de | Estado (22/12/2026) |
|---|---|---|---|---|
| 1 | Search Console, Bing, GA4, `Organization`/`sameAs`, decisão sobre crawlers de IA, `llms.txt` | 1 a 2 dias | Acesso ao domínio e às contas; decisão do chefe | No ar, menos Search Console e Bing |
| 2 | 4 páginas de intenção (prontuário, agenda, WhatsApp com IA, financeiro) + FAQ própria + sitemap | 1 a 2 semanas | Texto revisado por quem conhece a rotina da clínica | Não começou |
| 3 | Google Business, diretórios, canal de vídeo | contínuo | Pessoa responsável; conta da empresa | Não começou |
| 4 | Roteiro mensal de medição de GEO e relatório | 2 horas por mês | Fase 1 | Não começou |
| 5 | Landing em inglês e espanhol com `hreflang`; páginas de comparação; guias | a decidir | Resultado das fases 1 a 4; decisão de mercado | Não começou |

## 8. Decisões que preciso do chefe

1. Permitir os crawlers de IA nas páginas públicas? (recomendo que sim; já está assim no ar, e voltar atrás é mudar uma lista em `lib/seo.ts`)
2. Quem é responsável por Google Business e diretórios, e qual é a conta oficial da empresa?
3. Quem revisa o texto técnico das páginas de intenção?
4. A página do veterinário autônomo entra no site agora ou depois da decisão do experimento?
5. Há interesse em mercado fora do Brasil (define se vale a fase 5 em inglês e espanhol)?
