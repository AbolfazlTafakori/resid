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

RUN pnpm install --frozen-lockfile --filter @resid/api... --filter @resid/db...

COPY packages ./packages
COPY apps/api ./apps/api

RUN rm -f apps/api/*.tsbuildinfo packages/*/*.tsbuildinfo \
  && pnpm --filter @resid/shared build \
  && pnpm --filter @resid/db build \
  && pnpm --filter @resid/api build \
  && rm -rf node_modules apps/api/node_modules packages/*/node_modules \
  && pnpm install --prod --frozen-lockfile --offline --ignore-scripts --filter @resid/api... --filter @resid/db...

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV APP_RELEASES_DIR=/app/apps/api/data/releases

RUN mkdir -p /app/apps/api/data/releases && chown -R node:node /app

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared ./packages/shared
COPY --from=builder --chown=node:node /app/packages/db ./packages/db
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules
COPY --chown=node:node apps/api/docker-entrypoint.sh /app/docker-entrypoint.sh

RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

USER node
EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/readyz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
