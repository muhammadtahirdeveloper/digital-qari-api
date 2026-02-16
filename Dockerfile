FROM node:22-slim AS base
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# Generate Prisma client
COPY prisma ./prisma
RUN npx prisma generate

# Build
COPY tsconfig.json ./
COPY src ./src
COPY content ./content
RUN npx tsc

# Run
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "dist/index.js"]
