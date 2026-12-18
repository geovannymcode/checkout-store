import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { APP_CONFIG, AppConfig } from './infrastructure/config/app-config';
import { AllExceptionsFilter } from './infrastructure/http/all-exceptions.filter';

/** Shared HTTP hardening for the local server and the Lambda handler. */
export const configureApp = (app: INestApplication): INestApplication => {
  const config = app.get<AppConfig>(APP_CONFIG);
  const httpAdapter = app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void };
  httpAdapter.set('trust proxy', true);
  httpAdapter.set('x-powered-by', false);

  app.use(helmet());
  app.enableCors({
    origin: config.corsAllowedOrigins,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Idempotency-Key'],
    maxAge: 600,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Checkout Store API')
      .setDescription('Products, customers, card transactions and deliveries. Amounts are integer cents (COP).')
      .setVersion('1.0.0')
      .build(),
  );
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs/openapi.json' });
  return app;
};
