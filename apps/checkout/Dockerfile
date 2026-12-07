# syntax=docker/dockerfile:1
FROM node:22.14.0-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@12.26.0

FROM base AS builder
WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/eslint-config/package.json ./packages/eslint-config/
COPY packages/tsconfig/package.json ./packages/tsconfig/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY packages/sdk-ts/package.json ./packages/sdk-ts/
COPY apps/api/package.json ./apps/api/
COPY apps/admin/package.json ./apps/admin/
COPY apps/checkout/package.json ./apps/checkout/

RUN pnpm install --frozen-lockfile --filter @resid/checkout...

COPY packages ./packages
COPY apps/checkout ./apps/checkout

ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_OUTPUT_STANDALONE=true
RUN mkdir -p /app/apps/checkout/public \
  && pnpm --filter @resid/shared build \
  && pnpm --filter @resid/checkout build

FROM node:22.14.0-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3002

COPY --from=builder --chown=node:node /app/apps/checkout/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/checkout/.next/static ./apps/checkout/.next/static
COPY --from=builder --chown=node:node /app/apps/checkout/public ./apps/checkout/public

USER node
EXPOSE 3002

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3002/').then(r => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/checkout/server.js"]
