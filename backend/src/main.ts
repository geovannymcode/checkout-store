import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { APP_CONFIG, AppConfig } from './infrastructure/config/app-config';

const loadLocalEnvFile = (): void => {
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env file: rely on the process environment.
  }
};

const bootstrap = async (): Promise<void> => {
  loadLocalEnvFile();
  const app = configureApp(await NestFactory.create(AppModule));
  const { port } = app.get<AppConfig>(APP_CONFIG);
  await app.listen(port);
  Logger.log(`API listening on port ${port}, docs at /docs`, 'Bootstrap');
};

void bootstrap();
