import serverlessExpress from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import type { Callback, Context, Handler } from 'aws-lambda';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

let cachedHandler: Handler | undefined;

const bootstrap = async (): Promise<Handler> => {
  const app = configureApp(await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] }));
  await app.init();
  return serverlessExpress({ app: app.getHttpAdapter().getInstance() });
};

/** Reuses the Nest application across warm invocations. */
export const handler: Handler = async (event: unknown, context: Context, callback: Callback) => {
  cachedHandler ??= await bootstrap();
  return cachedHandler(event, context, callback);
};
