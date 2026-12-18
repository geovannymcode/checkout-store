import { err, fromNullable, ok, Result, ResultAsync } from './result';

describe('Result', () => {
  it('should_map_and_chain_values_on_the_success_track', () => {
    const result = ok<number, string>(2)
      .map((value) => value * 10)
      .andThen((value) => ok<string, string>(`total:${value}`));

    expect(result.isOk()).toBe(true);
    expect(result.match({ ok: (value) => value, err: () => 'failed' })).toBe('total:20');
  });

  it('should_short_circuit_and_keep_the_first_error', () => {
    const chainedStep = jest.fn();
    const result: Result<number, string> = err<string, number>('boom').map(chainedStep).andThen(chainedStep);

    expect(chainedStep).not.toHaveBeenCalled();
    expect(result.isErr()).toBe(true);
    expect(result.match({ ok: () => 'ok', err: (error) => error })).toBe('boom');
  });

  it('should_transform_only_errors_with_mapErr', () => {
    expect(err<string, number>('boom').mapErr((error) => error.length).match({ ok: () => 0, err: (e) => e })).toBe(4);
    expect(ok<number, string>(1).mapErr((error) => error.length).isOk()).toBe(true);
  });
});

describe('ResultAsync', () => {
  it('should_chain_sync_and_async_steps', async () => {
    const result = await ResultAsync.ok<number, string>(1)
      .map(async (value) => value + 1)
      .andThen((value) => ok<number, string>(value * 3))
      .andThen(async (value) => ok<number, string>(value + 4))
      .andThen((value) => ResultAsync.ok<number, string>(value * 2));

    expect(result.isOk() && result.value).toBe(20);
  });

  it('should_stop_at_the_first_failure', async () => {
    const nextStep = jest.fn();
    const result = await ResultAsync.ok<number, string>(1)
      .andThen(() => err<string, number>('out of stock'))
      .map(nextStep)
      .andThen(nextStep);

    expect(nextStep).not.toHaveBeenCalled();
    expect(result.isErr() && result.error).toBe('out of stock');
  });

  it('should_map_errors_and_recover_with_orElse', async () => {
    const mapped = await ResultAsync.err<string, number>('x').mapErr((error) => `${error}!`);
    expect(mapped.isErr() && mapped.error).toBe('x!');

    const recovered = await ResultAsync.err<string, number>('conflict').orElse(() => ok<number, never>(7));
    expect(recovered.isOk() && recovered.value).toBe(7);

    const untouched = await ResultAsync.ok<number, string>(3).orElse(() => ok<number, never>(0));
    expect(untouched.isOk() && untouched.value).toBe(3);
  });

  it('should_reject_when_a_step_throws_unexpectedly', async () => {
    const failing = ResultAsync.ok<number, string>(1).map(() => {
      throw new Error('infrastructure down');
    });
    await expect(Promise.resolve(failing)).rejects.toThrow('infrastructure down');
  });
});

describe('ResultAsync.fold', () => {
  it('should_continue_on_the_matching_branch', async () => {
    const fromOk = await ResultAsync.ok<number, string>(2).fold(
      (value) => ok<string, string>(`ok:${value}`),
      (error) => ok<string, string>(`recovered:${error}`),
    );
    const fromErr = await ResultAsync.err<string, number>('declined').fold(
      (value) => ok<string, string>(`ok:${value}`),
      (error) => ResultAsync.ok<string, string>(`recovered:${error}`),
    );
    expect(fromOk.isOk() && fromOk.value).toBe('ok:2');
    expect(fromErr.isOk() && fromErr.value).toBe('recovered:declined');
  });
});

describe('helpers', () => {
  it('should_lift_promises_onto_the_success_track', async () => {
    const result = await ResultAsync.fromPromise(Promise.resolve('value'));
    expect(result.isOk() && result.value).toBe('value');
  });

  it('should_convert_nullable_values', () => {
    expect(fromNullable('x', 'missing').isOk()).toBe(true);
    expect(fromNullable(null, 'missing').isErr()).toBe(true);
    expect(fromNullable(undefined, 'missing').isErr()).toBe(true);
  });
});
