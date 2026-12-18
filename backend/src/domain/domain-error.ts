export type DomainErrorCode =
  | 'NOT_FOUND'
  | 'OUT_OF_STOCK'
  | 'INVALID_INPUT'
  | 'CONFLICT'
  | 'INVALID_STATE'
  | 'INVALID_SIGNATURE'
  | 'PAYMENT_GATEWAY_ERROR';

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: string;
}

export const domainError = (code: DomainErrorCode, message: string): DomainError => ({ code, message });

export const notFound = (entity: string, id: string): DomainError =>
  domainError('NOT_FOUND', `${entity} ${id} was not found`);
