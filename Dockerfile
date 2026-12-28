FROM node:22-alpine

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json bun.lock* package-lock.json* ./
RUN npm install --no-audit --no-fund

# Copy server runtime files only (no frontend source build required for API-only backend)
COPY tsconfig.json firebase-applet-config.json server.ts ./
COPY src/shared ./src/shared

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["npx", "tsx", "server.ts"]
