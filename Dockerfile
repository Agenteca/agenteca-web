FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY astro.config.mjs tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npx astro build && npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 AGENTECA_API_URL=http://server:8080
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json health.mjs ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=15s --start-period=10s CMD node health.mjs "http://127.0.0.1:${PORT}/favicon.svg" dist/server/entry.mjs
CMD ["node", "dist/server/entry.mjs"]
