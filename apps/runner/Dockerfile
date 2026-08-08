FROM oven/bun:1.1.10-alpine

WORKDIR /app

COPY package.json .

RUN bun install

COPY . .

EXPOSE 4000

CMD ["bun", "run", "start"]
