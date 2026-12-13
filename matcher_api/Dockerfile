# Runs the db_project matcher server on Node.js, with production dependencies only.
#
# Build: docker build -t db_project_matcher_api .
# Run:   docker run --rm -p 3000:3000 db_project_matcher_api
# Check: http://localhost:3000/health

FROM node:24-alpine

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/health" || exit 1
CMD ["node", "src/index.js"]
