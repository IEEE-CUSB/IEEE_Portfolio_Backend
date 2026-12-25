FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
# Install all dependencies (including dev tools) so migrations can run
RUN npm ci

COPY . .

# Build the NestJS application
RUN npm run build

EXPOSE 3000

# Start script: Run migrations, seed vTools events idempotently (WebP -> MinIO), then start the server!
CMD npm run migration:run && SEED_NON_FATAL=true npm run seed:vtools-events:prod && npm run start:prod
