FROM oven/bun:1 AS build
WORKDIR /app
COPY web-kitchen-rush/package.json web-kitchen-rush/bun.lock ./
RUN bun install --frozen-lockfile
COPY web-kitchen-rush ./
RUN bun run build

FROM node:20-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY web-kitchen-rush/package.json ./package.json
COPY server ./server
RUN mkdir -p /dev/shm/pesadilla_data /app/backups /app/nas \
    && chown -R node:node /app /dev/shm/pesadilla_data
USER node
ENV PORT=3000 PESADILLA_DIST=/app/dist PESADILLA_DATA_DIR=/dev/shm/pesadilla_data PESADILLA_LOCAL_BACKUP=/app/backups PESADILLA_NAS_BACKUP=/app/nas
EXPOSE 3000
STOPSIGNAL SIGTERM
CMD ["node", "server/server.mjs"]
