import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const readIdempotencyKey = (request: Pick<Request, 'header'>): string => {
  const key = request.header('idempotency-key');
  if (!key || !UUID.test(key)) {
    throw new BadRequestException('Idempotency-Key header must be a UUID');
  }
  return key.toLowerCase();
};

/** Extracts and validates the Idempotency-Key header. */
export const IdempotencyKey = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  readIdempotencyKey(context.switchToHttp().getRequest<Request>()),
);
