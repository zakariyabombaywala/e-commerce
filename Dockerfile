# One container: Express API + built storefront (SERVE_CLIENT=true) — for a VPS / Railway / Fly.io.
# (The free setup in the README uses Cloudflare Pages + Render instead and doesn't need this file.)
# Build:  docker build -t vestra .
# Run:    docker run -p 4000:4000 --env-file server/.env.production vestra      (needs MONGODB_URI)

FROM node:24-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production SERVE_CLIENT=true CLIENT_DIST=/app/client/dist PORT=4000
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY --from=client /app/client/dist /app/client/dist
RUN chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:${PORT}/api/health || exit 1
CMD ["node", "src/index.js"]
