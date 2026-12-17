FROM node:22-alpine AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
COPY server/src/cleanUsage.js server/src/metrics.js server/src/insights.js /server/src/
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY server/test ./test
COPY --from=client /client/dist ./public
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
