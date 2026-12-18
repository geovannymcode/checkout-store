/**
 * Minimal Railway Oriented Programming toolkit.
 * Business failures travel on the error track instead of being thrown.
 */
export type Result<T, E> = Ok<T, E> | Err<T, E>;

interface ResultMethods<T, E> {
  isOk(): this is Ok<T, E>;
  isErr(): this is Err<T, E>;
  map<U>(fn: (value: T) => U): Result<U, E>;
  mapErr<F>(fn: (error: E) => F): Result<T, F>;
  andThen<U, F>(fn: (value: T) => Result<U, F>): Result<U, E | F>;
  match<R>(handlers: { ok: (value: T) => R; err: (error: E) => R }): R;
}

export class Ok<T, E> implements ResultMethods<T, E> {
  readonly ok = true as const;
  constructor(readonly value: T) {}

  isOk(): this is Ok<T, E> {
    return true;
  }

  isErr(): this is Err<T, E> {
    return false;
  }

  map<U>(fn: (value: T) => U): Result<U, E> {
    return new Ok(fn(this.value));
  }

  mapErr<F>(): Result<T, F> {
    return new Ok(this.value);
  }

  andThen<U, F>(fn: (value: T) => Result<U, F>): Result<U, E | F> {
    return fn(this.value);
  }

  match<R>(handlers: { ok: (value: T) => R }): R {
    return handlers.ok(this.value);
  }
}

export class Err<T, E> implements ResultMethods<T, E> {
  readonly ok = false as const;
  constructor(readonly error: E) {}

  isOk(): this is Ok<T, E> {
    return false;
  }

  isErr(): this is Err<T, E> {
    return true;
  }

  map<U>(): Result<U, E> {
    return new Err(this.error);
  }

  mapErr<F>(fn: (error: E) => F): Result<T, F> {
    return new Err(fn(this.error));
  }

  andThen<U, F>(): Result<U, E | F> {
    return new Err(this.error);
  }

  match<R>(handlers: { err: (error: E) => R }): R {
    return handlers.err(this.error);
  }
}

export const ok = <T, E = never>(value: T): Result<T, E> => new Ok(value);
export const err = <E, T = never>(error: E): Result<T, E> => new Err(error);

type Awaitable<T> = T | PromiseLike<T>;

/**
 * Async railway: chains steps that may return a Result or a Promise of one,
 * short-circuiting on the first failure.
 */
export class ResultAsync<T, E> implements PromiseLike<Result<T, E>> {
  private constructor(private readonly promise: Promise<Result<T, E>>) {}

  static from<T, E>(source: Awaitable<Result<T, E>>): ResultAsync<T, E> {
    return new ResultAsync(Promise.resolve(source));
  }

  static ok<T, E = never>(value: T): ResultAsync<T, E> {
    return ResultAsync.from(ok<T, E>(value));
  }

  static err<E, T = never>(error: E): ResultAsync<T, E> {
    return ResultAsync.from(err<E, T>(error));
  }

  /** Lifts a plain promise onto the success track; rejections stay as unexpected failures. */
  static fromPromise<T, E = never>(promise: PromiseLike<T>): ResultAsync<T, E> {
    return new ResultAsync(Promise.resolve(promise).then((value) => ok<T, E>(value)));
  }

  map<U>(fn: (value: T) => Awaitable<U>): ResultAsync<U, E> {
    return new ResultAsync(
      this.promise.then(async (result) =>
        result.isOk() ? ok<U, E>(await fn(result.value)) : err<E, U>(result.error),
      ),
    );
  }

  mapErr<F>(fn: (error: E) => F): ResultAsync<T, F> {
    return new ResultAsync(this.promise.then((result) => result.mapErr(fn)));
  }

  andThen<U, F>(fn: (value: T) => Awaitable<Result<U, F>> | ResultAsync<U, F>): ResultAsync<U, E | F> {
    return new ResultAsync<U, E | F>(
      this.promise.then((result) =>
        result.isOk() ? Promise.resolve(fn(result.value)) : err<E | F, U>(result.error),
      ),
    );
  }

  /** Recovers from a failure by switching back to the success track (or to a new error). */
  orElse<F>(fn: (error: E) => Awaitable<Result<T, F>> | ResultAsync<T, F>): ResultAsync<T, F> {
    return new ResultAsync<T, F>(
      this.promise.then((result) =>
        result.isErr() ? Promise.resolve(fn(result.error)) : ok<T, F>(result.value),
      ),
    );
  }

  /** Continues on either track: each branch decides the next result. */
  fold<U, F>(
    onOk: (value: T) => Awaitable<Result<U, F>> | ResultAsync<U, F>,
    onErr: (error: E) => Awaitable<Result<U, F>> | ResultAsync<U, F>,
  ): ResultAsync<U, F> {
    return new ResultAsync<U, F>(
      this.promise.then((result) =>
        Promise.resolve(result.isOk() ? onOk(result.value) : onErr(result.error)),
      ),
    );
  }

  then<R1 = Result<T, E>, R2 = never>(
    onfulfilled?: ((value: Result<T, E>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return this.promise.then(onfulfilled, onrejected);
  }
}

/** Turns a nullable lookup into a Result. */
export const fromNullable = <T, E>(value: T | null | undefined, error: E): Result<T, E> =>
  value === null || value === undefined ? err(error) : ok(value);
