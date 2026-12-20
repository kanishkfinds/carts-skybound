FROM node:22-alpine
WORKDIR /app
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev
COPY server/index.js ./server/
COPY dist/engine.js ./dist/
USER node
CMD ["node","server/index.js"]
