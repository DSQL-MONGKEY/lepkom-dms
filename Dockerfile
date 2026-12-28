# syntax=docker/dockerfile:1.7

FROM oven/bun:1.4 AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN bun install --frozen-lockfile

FROM oven/bun:1.4 AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SENTRY_DISABLED=true
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build \
    JWT_SECRET=build-time-placeholder-secret-at-least-32-characters \
    S3_ENDPOINT=http://localhost:9000 \
    S3_PUBLIC_ENDPOINT=http://localhost:9000 \
    S3_BUCKET=build \
    S3_ACCESS_KEY=build \
    S3_SECRET_KEY=build \
    GOTENBERG_URL=http://localhost:3001 \
    NEXT_PUBLIC_SENTRY_DISABLED=${NEXT_PUBLIC_SENTRY_DISABLED} \
    BUILD_STANDALONE=true \
    NEXT_TELEMETRY_DISABLED=1
RUN bunx prisma generate && bun run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

FROM node:22-bookworm-slim AS worker
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY package.json bun.lock tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY src ./src
COPY --from=builder /app/src/generated ./src/generated
CMD ["./node_modules/.bin/tsx", "src/worker/index.ts"]
