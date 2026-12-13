FROM node:24-bookworm-slim AS build
WORKDIR /srv/studio
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 WEB_HOST=0.0.0.0
WORKDIR /srv/studio
COPY --from=build --chown=node:node /srv/studio /srv/studio
USER node
EXPOSE 3000
CMD ["npm","start"]
