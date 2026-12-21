# ── Stage 1: Build ──────────────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
# postinstall precisa do script antes do npm ci (patch Node 23+)
COPY scripts ./scripts
RUN npm ci

COPY . .

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_META_PIXEL_ID
ENV NEXT_PUBLIC_META_PIXEL_ID=$NEXT_PUBLIC_META_PIXEL_ID
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_ROOT_DOMAIN
ENV NEXT_PUBLIC_ROOT_DOMAIN=$NEXT_PUBLIC_ROOT_DOMAIN
ARG NEXT_PUBLIC_APP_HOSTS
ENV NEXT_PUBLIC_APP_HOSTS=$NEXT_PUBLIC_APP_HOSTS
# GA4. Precisa ser ARG e não só secret de runtime: o Next inlina NEXT_PUBLIC_*
# no bundle durante o build — sem declarar aqui, o valor do vault não chega ao
# `next build` e o componente de analytics recebe undefined, ficando mudo sem
# erro nenhum.
ARG NEXT_PUBLIC_GA_ID
ENV NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID
# Tokens de verificação do Search Console e do Bing Webmaster (mesma razão).
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
ENV NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
ARG NEXT_PUBLIC_BING_SITE_VERIFICATION
ENV NEXT_PUBLIC_BING_SITE_VERIFICATION=$NEXT_PUBLIC_BING_SITE_VERIFICATION
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY

RUN npm run build

# ── Stage 2: Runner (standalone — sem node_modules, imagem mínima) ──────────
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Arquivos gerados pelo output: standalone
COPY --from=builder --chown=node:node /app/.next/standalone ./
# Assets estáticos (JS/CSS do cliente)
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# Arquivos públicos (favicon, imagens etc.)
COPY --from=builder --chown=node:node /app/public ./public

# Roda como o usuário `node` (uid 1000) em vez de root. O `--chown` acima existe
# porque o servidor do Next grava em `.next/cache` em tempo de execução
# (otimização de imagem e revalidação); sem a posse, o processo sobe e falha só
# na primeira imagem otimizada.
USER node

EXPOSE 3000

# server.js gerado automaticamente pelo Next.js standalone
CMD ["node", "server.js"]
