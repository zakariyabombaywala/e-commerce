# One container: Express API + built storefront (SERVE_CLIENT=true).
# Build:  docker build -t vestra .
# Run:    docker run -p 4000:4000 --env-file server/.env.production -v vestra-data:/app/server/data -v vestra-uploads:/app/server/uploads vestra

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
RUN mkdir -p data uploads && chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:4000/api/health || exit 1
# Apply any pending database migrations, then start
CMD ["sh", "-c", "node src/db/migrate.js && node src/index.js"]
