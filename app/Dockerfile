# StockFlow authentication application with the PostgreSQL command-line client.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund
COPY src src
COPY public public
COPY scripts scripts
COPY database database
COPY test test
RUN mkdir -p logs /resultados && chown -R node:node /app /resultados
USER node
EXPOSE 3000
CMD ["node","src/auth-server.mjs"]
