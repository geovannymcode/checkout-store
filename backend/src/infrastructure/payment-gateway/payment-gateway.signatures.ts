import { createHash, timingSafeEqual } from 'node:crypto';

const sha256Hex = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');

/** Integrity signature: SHA-256 of reference + amount in cents + currency + integrity secret. */
export const integritySignature = (
  reference: string,
  amountInCents: number,
  currency: string,
  integritySecret: string,
): string => sha256Hex(`${reference}${amountInCents}${currency}${integritySecret}`);

/** Event checksum: SHA-256 of the listed property values, then the timestamp, then the events secret. */
export const eventChecksum = (propertyValues: string[], timestamp: number | string, eventsSecret: string): string =>
  sha256Hex(`${propertyValues.join('')}${timestamp}${eventsSecret}`);

export const checksumsMatch = (expected: string, received: string): boolean => {
  const left = Buffer.from(expected.toUpperCase());
  const right = Buffer.from(received.toUpperCase());
  return left.length === right.length && timingSafeEqual(left, right);
};

/** Reads a dotted path such as "transaction.amount_in_cents" from the event data object. */
export const readPath = (source: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>(
    (current, key) => (current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined),
    source,
  );
