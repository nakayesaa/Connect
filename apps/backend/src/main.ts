import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

// Bootstraps the NestJS application and starts the HTTP server.
async function ignite() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(Number(process.env.PORT ?? '3000'));
}

void ignite();
