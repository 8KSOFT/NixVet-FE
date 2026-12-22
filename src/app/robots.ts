import type { MetadataRoute } from "next";
import {
  CRAWLERS_DE_IA,
  ROBOTS_ALLOW,
  ROBOTS_DISALLOW,
  SITE_URL as BASE_URL,
} from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ROBOTS_ALLOW, disallow: ROBOTS_DISALLOW },
      // Explícito: as páginas públicas podem ser lidas e citadas por
      // assistentes de IA; a área logada segue bloqueada.
      {
        userAgent: [...CRAWLERS_DE_IA],
        allow: ROBOTS_ALLOW,
        disallow: ROBOTS_DISALLOW,
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
