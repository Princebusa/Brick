# Build from the repository root:
#   docker build -f apps/server/Dockerfile -t brick-server .
FROM oven/bun:1.3.5

WORKDIR /app

COPY package.json bun.lock ./
COPY apps/server/package.json ./apps/server/
COPY apps/client/package.json ./apps/client/
COPY packages/db/package.json ./packages/db/
COPY packages/redis/package.json ./packages/redis/
COPY packages/types/package.json ./packages/types/
COPY packages/eslint-config/package.json ./packages/eslint-config/
COPY packages/typescript-config/package.json ./packages/typescript-config/

RUN bun install --frozen-lockfile

COPY packages/db ./packages/db
COPY apps/server ./apps/server

WORKDIR /app/packages/db
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" bunx prisma generate

WORKDIR /app/apps/server

ENV NODE_ENV=production
EXPOSE 3000

RUN chown -R bun:bun /app
USER bun

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "fetch('http://localhost:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Apply pending migrations, then start the API
CMD ["sh", "-c", "cd /app/packages/db && bunx prisma migrate deploy && cd /app/apps/server && exec bun run index.ts"]
