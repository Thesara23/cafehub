FROM node:22-bookworm-slim AS development
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o node -g node /app
WORKDIR /app
USER node
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
# Prisma needs a URL to load its config during generation. This host is never contacted.
RUN DATABASE_URL=postgresql://build@invalid.invalid/cafehub_build npm exec --no -- prisma generate \
    && mkdir -p uploads dev-mail
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM development AS production
ENV NODE_ENV=production
RUN DATABASE_URL=postgresql://build@invalid.invalid/cafehub_build npm run build
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
