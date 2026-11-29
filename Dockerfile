# Stage 1: build the React app and bundle the server
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# npm ci can miss platform-specific optional packages when the lockfile came
# from another OS or CPU, so fall back to a plain install if it fails.
RUN npm ci --no-audit --no-fund || (rm -rf node_modules && npm install --no-audit --no-fund)
COPY . .
RUN npm run build

# Stage 2: the server has no runtime dependencies, so only dist/ is copied
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data
COPY --from=build /app/dist ./dist
EXPOSE 3000
CMD ["node", "dist/server.mjs"]

FROM runtime AS demo
RUN apk add --no-cache espeak-ng
ENV HELLOPAY_DEMO_TTS=1

FROM runtime AS production
