import { Clock, IdGenerator, Sleeper } from '../../src/application/ports/system.ports';

export class FixedClock implements Clock {
  constructor(private current = '2026-01-01T00:00:00.000Z') {}

  now(): string {
    return this.current;
  }

  set(isoDate: string): void {
    this.current = isoDate;
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly prefix = 'id') {}

  generate(): string {
    this.counter += 1;
    return `${this.prefix}-${this.counter}`;
  }
}

export class RecordingSleeper implements Sleeper {
  readonly calls: number[] = [];

  async sleep(milliseconds: number): Promise<void> {
    this.calls.push(milliseconds);
  }
}
