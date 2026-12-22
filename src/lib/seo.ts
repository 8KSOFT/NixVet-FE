import type { Metadata } from "next";
import { ROTAS_PROTEGIDAS } from "./portao-sessao";

export const SITE_URL = "https://nixvetapp.com.br";

export const DEFAULT_TITLE =
  "NixVet — Sistema para Clínica Veterinária com IA no WhatsApp";
export const DEFAULT_DESCRIPTION =
  "Prontuário, agenda e financeiro num só sistema — e o WhatsApp da sua clínica respondendo sozinho. Teste grátis por 14 dias, sem cartão de crédito.";

// O Next substitui `openGraph`/`twitter` inteiros quando uma página os
// redefine — não faz merge campo a campo com o layout. Sem espalhar estas
// bases, toda página que sobrescreve o título perde imagem, type e locale, e
// o link compartilhado vai sem preview.
// PNG e não WebP: suporte a WebP em og:image é irregular entre os
// rastreadores das redes, e PNG/JPEG são aceitos por todos. Economizar
// bytes aqui não paga o risco de o card não renderizar onde o link circula.
const OG_IMAGE = {
  url: "/og-nixvet.png",
  width: 1200,
  height: 630,
  alt: "NixVet — sua clínica organizada e o WhatsApp respondendo sozinho",
};

export const OG_BASE = {
  type: "website",
  locale: "pt_BR",
  siteName: "NixVet",
  images: [OG_IMAGE],
} satisfies Metadata["openGraph"];

// summary_large_image: com 1200x630 o card vira a arte inteira. Com o
// logo quadrado de antes, "summary" era o certo — a proporção mudou, o
// tipo de card precisa mudar junto.
export const TWITTER_BASE = {
  card: "summary_large_image",
  images: [OG_IMAGE.url],
} satisfies Metadata["twitter"];

/**
 * Páginas públicas indexáveis. É a lista que gera o sitemap: página pública
 * nova entra aqui e não fica de fora. O smoke compara a contagem.
 */
export const PAGINAS_PUBLICAS = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/register", changeFrequency: "monthly", priority: 0.9 },
  { path: "/login", changeFrequency: "yearly", priority: 0.4 },
  { path: "/privacidade", changeFrequency: "yearly", priority: 0.3 },
  { path: "/politicas-uso", changeFrequency: "yearly", priority: 0.3 },
  { path: "/termos-servicos-aplicativo", changeFrequency: "yearly", priority: 0.3 },
] as const;

/**
 * O que o robots.txt bloqueia. A área logada sai da mesma lista do portão de
 * sessão, que o `prebuild` confere contra as pastas de src/app/(app). Antes
 * havia uma cópia à mão no robots.ts, e o /balcao ficou de fora.
 *
 * Sem barra no final: `Disallow: /dashboard/` bloqueava /dashboard/x mas
 * deixava o próprio /dashboard indexável. Sem a barra, o prefixo cobre os
 * dois. /convite e /verificar só têm subrotas (/convite/[token],
 * /verificar/[id]), então ali a barra não deixa nada de fora.
 */
export const ROBOTS_DISALLOW: string[] = [
  ...ROTAS_PROTEGIDAS.map((rota) => `/${rota}`),
  "/convite/",
  "/verificar/",
  "/esqueci-senha",
];

/**
 * Prefixo sem barra pega também página pública de nome parecido: `/termos`
 * bloquearia /termos-servicos-aplicativo. Essas ganham um `Allow` explícito;
 * Google e Bing aplicam a regra mais longa (RFC 9309), então o Allow vence.
 */
export const ROBOTS_ALLOW: string[] = [
  "/",
  ...PAGINAS_PUBLICAS.map((p) => p.path as string).filter(
    (path) => path !== "/" && ROBOTS_DISALLOW.some((b) => path.startsWith(b)),
  ),
];

/**
 * Perfis oficiais da marca (Google Business, redes, diretórios). Vazio de
 * propósito: só entra URL de perfil que existe e é da empresa. Quando houver,
 * o `sameAs` do JSON-LD `Organization` passa a sair daqui.
 */
export const PERFIS_OFICIAIS: readonly string[] = [];

export const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "NixVet",
  legalName: "8KSOFT Tecnologia da Informação LTDA",
  url: SITE_URL,
  logo: `${SITE_URL}/logo-512.png`,
  ...(PERFIS_OFICIAIS.length > 0 ? { sameAs: PERFIS_OFICIAIS } : {}),
};

/**
 * Rastreadores de IA, para o robots.txt dizer de forma explícita o que já
 * valia por omissão. Decisão de permitir pendente de confirmação do chefe.
 */
export const CRAWLERS_DE_IA = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
] as const;
