import { BadRequestException } from '@nestjs/common';
import { readIdempotencyKey } from './idempotency-key.decorator';

const withHeader = (value?: string) => ({ header: () => value }) as never;

describe('readIdempotencyKey', () => {
  it('should_accept_and_normalize_uuid_keys', () => {
    expect(readIdempotencyKey(withHeader('3B241101-E2BB-4255-8CAF-4136C566A962'))).toBe(
      '3b241101-e2bb-4255-8caf-4136c566a962',
    );
  });

  it.each([undefined, '', 'abc', '3b241101e2bb42558caf4136c566a962'])('should_reject_%p', (value) => {
    expect(() => readIdempotencyKey(withHeader(value))).toThrow(BadRequestException);
  });
});
