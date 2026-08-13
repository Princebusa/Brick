FROM oven/bun:1.2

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
RUN bunx prisma generate

WORKDIR /app/apps/server

ENV NODE_ENV=production
EXPOSE 3000

CMD ["bun", "run", "index.ts"]
