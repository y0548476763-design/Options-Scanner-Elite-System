# 1. Build Phase (Next.js)
FROM node:20-slim AS builder
WORKDIR /app
COPY package*.json ./
# Install build dependencies for better-sqlite3
RUN apt-get update && apt-get install -y python3 make g++
RUN npm install
COPY . .
# We need to ensure the DB path in the build is predictable or skipped
ENV NEXT_PUBLIC_API_URL=/api
RUN npm run build

# 2. Final Runtime Phase (Python + Node)
FROM python:3.11-slim
WORKDIR /app

# Install Node.js for Next.js runtime
RUN apt-get update && apt-get install -y \
    curl \
    gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY engine/requirements.txt ./engine/requirements.txt
RUN pip install --no-cache-dir -r engine/requirements.txt

# Copy built app and source
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./next.config.ts

# Copy python engine code
COPY engine/ ./engine/
# Copy src for any server-side logic in Next.js
COPY src/ ./src/

# Default port for Cloud Run
EXPOSE 8080

# The actual command will be set during 'gcloud run deploy'
# Dashboard: npm start -- -p 8080
# Engine: python -m uvicorn engine.server:app --host 0.0.0.0 --port 8080
CMD ["npm", "start", "--", "-p", "8080"]
