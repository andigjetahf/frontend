FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1

# Build-time args — must be declared here so Next.js bakes them into the bundle
ARG NEXT_PUBLIC_AUTH_SERVICE_URL=""
ARG NEXT_PUBLIC_BACKEND_URL=""
ARG NEXT_PUBLIC_CTF_DOMAIN=ctf.andigjeta.com
ARG AUTH_SERVICE_INTERNAL_URL=http://192.168.200.11:4000
ARG BACKEND_INTERNAL_URL=http://192.168.200.13:5000
ARG BANK_INTERNAL_URL=http://192.168.200.17:5060
ARG SIA_INTERNAL_URL=http://192.168.200.16:5070
ARG LESSONS_INTERNAL_URL=http://192.168.200.22:5080

ENV NEXT_PUBLIC_AUTH_SERVICE_URL=$NEXT_PUBLIC_AUTH_SERVICE_URL
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL
ENV NEXT_PUBLIC_CTF_DOMAIN=$NEXT_PUBLIC_CTF_DOMAIN
ENV AUTH_SERVICE_INTERNAL_URL=$AUTH_SERVICE_INTERNAL_URL
ENV BACKEND_INTERNAL_URL=$BACKEND_INTERNAL_URL
ENV BANK_INTERNAL_URL=$BANK_INTERNAL_URL
ENV SIA_INTERNAL_URL=$SIA_INTERNAL_URL
ENV LESSONS_INTERNAL_URL=$LESSONS_INTERNAL_URL

# Ensure public dir exists so COPY in runner stage never fails
RUN mkdir -p public
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

