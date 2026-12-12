FROM node:22-slim
WORKDIR /app

# Enable pnpm
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate

# Install dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/package.json
COPY packages ./packages
RUN pnpm install --frozen-lockfile

# Build the server
COPY apps/server ./apps/server
RUN pnpm --filter @tessera/server build

EXPOSE 4000
ENV NODE_ENV=production
ENV DATABASE_PATH=/data/tessera.db
RUN mkdir -p /data
CMD ["node", "apps/server/dist/index.js"]
