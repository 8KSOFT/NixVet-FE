import type { MetadataRoute } from "next";
import { CRAWLERS_DE_IA, SITE_URL as BASE_URL } from "@/lib/seo";

// Rotas do grupo (app) — no App Router os parênteses não entram na URL, então
// os paths reais que precisam ficar fora do índice são os nomes das pastas
// dentro de src/app/(app)/. É tudo aplicação logada, sem valor de busca, e
// fica acessível nesse mesmo domínio/deploy (o middleware só seta um cookie
// de subdomínio, não faz rewrite por host).
const APP_ROUTES = [
  "ajuda",
  "billing",
  "bulario",
  "calendar",
  "chatbot-workflows",
  "dashboard",
  "exams",
  "financeiro",
  "followups",
  "internacoes",
  "medical-records",
  "owners",
  "patients",
  "prescriptions",
  "profile",
  "settings",
  "superadmin",
  "tasks",
  "termos",
  "vaccines",
  "whatsapp",
];

const BLOQUEADOS = [
  ...APP_ROUTES.map((route) => `/${route}/`),
  "/convite/",
  "/verificar/",
  "/esqueci-senha",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: BLOQUEADOS },
      // Explícito: as páginas públicas podem ser lidas e citadas por
      // assistentes de IA; a área logada segue bloqueada.
      { userAgent: [...CRAWLERS_DE_IA], allow: "/", disallow: BLOQUEADOS },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
