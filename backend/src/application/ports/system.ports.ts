export const CLOCK = Symbol('Clock');
export const ID_GENERATOR = Symbol('IdGenerator');
export const SLEEPER = Symbol('Sleeper');

export interface Clock {
  /** ISO-8601 timestamp. */
  now(): string;
}

export interface IdGenerator {
  generate(): string;
}

export interface Sleeper {
  sleep(milliseconds: number): Promise<void>;
}

export interface PollingPolicy {
  readonly maxAttempts: number;
  readonly intervalMs: number;
}
