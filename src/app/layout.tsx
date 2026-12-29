import type { Metadata, Viewport } from "next";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  OG_BASE,
  SITE_URL,
  TWITTER_BASE,
} from "@/lib/seo";
import { Inter, Poppins } from "next/font/google";
import AppProviders from '@/components/AppProviders';
import Analytics from '@/components/analytics/Analytics';
import CookieConsent from '@/components/analytics/CookieConsent';
import { scriptDoTema } from '@/lib/tema';
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  adjustFontFallback: true,
  // 200/800/900 cobrem os títulos que antes usavam a fonte customizada
  // "InterDoFigma" (um @font-face solto em public/fonts servindo o MESMO
  // Inter, só que como TTF de 854KB sem preload nem ajuste de fallback —
  // medido pelo Chrome: LCP 3,02s e CLS 0,15 numa página só). Pedir os pesos
  // aqui deixa o Next self-hostar, subsetar e fazer o ajuste de fallback
  // automaticamente, igual já acontece com 400/500.
  weight: ["400", "500", "700"],
});

const poppins = Poppins({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
  adjustFontFallback: true,
  weight: ["600", "700"],
});


export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  manifest: "/manifest.json",
  // Verificação de propriedade no Search Console e no Bing. O token vem do
  // vault (NEXT_PUBLIC_*, inlinado no build); sem ele a tag simplesmente não sai.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
  // Sem bloco `icons` de propósito: os arquivos `app/favicon.ico`, `app/icon.png`
  // e `app/apple-icon.png` são detectados pelo Next e viram as tags <link>
  // automaticamente. O bloco anterior apontava para `/logo.svg`, que não existe
  // em `public/` — por isso o navegador caía no favicon padrão do Next.
  openGraph: {
    ...OG_BASE,
    url: SITE_URL,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  twitter: {
    ...TWITTER_BASE,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
};

// O site é claro por padrão, sem seguir o tema do SO. "only light" (e não só
// "light") também desliga o force-dark automático do Chrome Android, que senão
// reescreve as cores da página em alguns aparelhos. Na área logada, a classe
// `.dark` troca o color-scheme pelo CSS (ver src/lib/tema.ts).
export const viewport: Viewport = {
  colorScheme: "only light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: o script do tema pode pôr a classe `dark` no
    // <html> antes da hidratação. Vale só para os atributos deste elemento.
    <html
      lang="pt-BR"
      className={`${inter.variable} ${poppins.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Antes da primeira pintura: sem isto a tela piscaria branca. */}
        <script dangerouslySetInnerHTML={{ __html: scriptDoTema() }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <AppProviders>{children}</AppProviders>
        {/* Fora do AppProviders: nenhum dos dois depende de react-query ou
            i18n, e o banner precisa ficar acima de tudo no empilhamento. */}
        <CookieConsent />
        <Analytics />
      </body>
    </html>
  );
}
