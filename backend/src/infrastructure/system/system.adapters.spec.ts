import { SystemClock, TimerSleeper, UuidGenerator } from './system.adapters';

describe('System adapters', () => {
  it('should_return_iso_timestamps', () => {
    expect(new SystemClock().now()).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('should_generate_unique_uuids', () => {
    const ids = new UuidGenerator();
    expect(ids.generate()).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids.generate()).not.toBe(ids.generate());
  });

  it('should_sleep_for_the_given_time', async () => {
    jest.useFakeTimers();
    const sleeping = new TimerSleeper().sleep(1000);
    jest.advanceTimersByTime(1000);
    await expect(sleeping).resolves.toBeUndefined();
    jest.useRealTimers();
  });
});
