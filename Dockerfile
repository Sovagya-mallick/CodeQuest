# Builds the API or the worker. Usage:
#   docker build --build-arg APP=api -t codequest-api .
#   docker build --build-arg APP=worker -t codequest-worker .
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-alpine AS base
RUN npm install -g pnpm@10.34.10 turbo@2.11.17
ENV TURBO_TELEMETRY_DISABLED=1

# 1. Keep only the files the chosen app needs.
FROM base AS pruner
ARG APP
WORKDIR /repo
COPY . .
RUN turbo prune @codequest/${APP} --docker

# 2. Install dependencies (cached until a package.json or the lockfile changes), then build.
FROM base AS builder
ARG APP
WORKDIR /repo
COPY --from=pruner /repo/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=pruner /repo/out/full/ .
RUN turbo run build --filter=@codequest/${APP}...
RUN pnpm prune --prod --ignore-scripts

# 3. Small runtime image, running as a non-root user.
FROM node:${NODE_VERSION}-alpine AS runner
ARG APP
ENV NODE_ENV=production APP=${APP}
WORKDIR /repo
COPY --from=builder --chown=node:node /repo .
USER node
EXPOSE 4000
CMD ["sh", "-c", "node apps/${APP}/dist/main.js"]
