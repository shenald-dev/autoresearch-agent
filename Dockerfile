FROM node:22-alpine AS builder

WORKDIR /app

# Install all dependencies (including devDependencies for TypeScript build)
COPY package*.json ./
RUN npm ci

# Copy source and compile TypeScript
COPY . .
RUN npm run build && npm prune --omit=dev

# Runtime image
FROM node:22-alpine
WORKDIR /app

# Copy compiled artifacts and production dependencies
COPY --chown=node:node --from=builder /app/package*.json ./
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node --from=builder /app/bin ./bin
COPY --chown=node:node --from=builder /app/assets ./assets

# Create output directories and set ownership
RUN mkdir -p outputs/markdown outputs/json && chown -R node:node outputs

# Use non-root user
USER node

# Expose port for web UI (if used)
EXPOSE 3001

# Entrypoint
ENTRYPOINT ["node", "bin/cli.js"]
CMD ["--help"]
