import { HttpException, HttpStatus } from '@nestjs/common';
import { DomainError, DomainErrorCode } from '../../domain/domain-error';
import { ResultAsync } from '../../shared/result';

const STATUS_BY_CODE: Record<DomainErrorCode, HttpStatus> = {
  NOT_FOUND: HttpStatus.NOT_FOUND,
  OUT_OF_STOCK: HttpStatus.CONFLICT,
  CONFLICT: HttpStatus.CONFLICT,
  INVALID_STATE: HttpStatus.CONFLICT,
  INVALID_INPUT: HttpStatus.UNPROCESSABLE_ENTITY,
  INVALID_SIGNATURE: HttpStatus.UNAUTHORIZED,
  PAYMENT_GATEWAY_ERROR: HttpStatus.BAD_GATEWAY,
};

export const toHttpException = (error: DomainError): HttpException =>
  new HttpException(
    { statusCode: STATUS_BY_CODE[error.code], error: error.code, message: error.message },
    STATUS_BY_CODE[error.code],
  );

/** End of the railway: controllers translate the error track into HTTP responses here. */
export const unwrapOrThrow = async <T>(result: ResultAsync<T, DomainError>): Promise<T> => {
  const settled = await result;
  if (settled.isErr()) {
    throw toHttpException(settled.error);
  }
  return settled.value;
};
