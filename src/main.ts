import { createApp } from './create-app';

async function bootstrap() {
  const app = await createApp();
  const server = await app.listen(process.env.PORT ?? 3000);
  // Keep Node HTTP timeouts above Nginx proxy timeouts (120s) for slow cellular uploads
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 125_000;
  server.requestTimeout = 180_000;
}
bootstrap();
