FROM node:22-bookworm-slim AS front
WORKDIR /app/gie_platform
COPY gie_platform/package*.json ./
RUN npm ci --include=dev
COPY gie_platform/ ./
RUN VITE_API_BASE_URL=/api VITE_DEMO_MODE=false npm run build

FROM node:22-bookworm-slim
WORKDIR /app/gie_api
# better-sqlite3 compile un module natif si aucun binaire précompilé n'est disponible.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY gie_api/package*.json ./
RUN npm ci --omit=dev
COPY gie_api/ ./
COPY --from=front /app/gie_platform/dist /app/gie_platform/dist
COPY gie_platform/public /app/gie_platform/public
ENV NODE_ENV=production PORT=3002
EXPOSE 3002
CMD ["node", "server.prod.js"]
