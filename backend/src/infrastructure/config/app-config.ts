export interface AppConfig {
  readonly port: number;
  readonly nodeEnv: string;
  readonly corsAllowedOrigins: string[];
  readonly awsRegion: string;
  readonly dynamoDbEndpoint?: string;
  readonly tablePrefix: string;
  readonly fees: { readonly baseFeeInCents: number; readonly deliveryFeeInCents: number };
  readonly paymentGateway: {
    readonly baseUrl: string;
    readonly publicKey: string;
    readonly privateKey: string;
    readonly eventsSecret: string;
    readonly integritySecret: string;
    readonly timeoutMs: number;
  };
  readonly polling: {
    readonly onCreate: { readonly maxAttempts: number; readonly intervalMs: number };
    readonly onRead: { readonly maxAttempts: number; readonly intervalMs: number };
  };
}

export const APP_CONFIG = Symbol('AppConfig');

type Env = Record<string, string | undefined>;

const required = (env: Env, key: string, problems: string[]): string => {
  const value = env[key]?.trim();
  if (!value) {
    problems.push(`${key} is required`);
    return '';
  }
  return value;
};

const nonNegativeInteger = (env: Env, key: string, fallback: number, problems: string[]): number => {
  const raw = env[key]?.trim();
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) {
    problems.push(`${key} must be a non-negative integer`);
  }
  return value;
};

/** Fails fast at startup with every missing or malformed variable, without echoing secret values. */
export const loadAppConfig = (env: Env): AppConfig => {
  const problems: string[] = [];
  const config: AppConfig = {
    port: nonNegativeInteger(env, 'PORT', 3000, problems),
    nodeEnv: env.NODE_ENV ?? 'production',
    corsAllowedOrigins: required(env, 'CORS_ALLOWED_ORIGINS', problems)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    awsRegion: env.AWS_REGION ?? 'us-east-2',
    dynamoDbEndpoint: env.DYNAMODB_ENDPOINT?.trim() || undefined,
    tablePrefix: required(env, 'DYNAMODB_TABLE_PREFIX', problems),
    fees: {
      baseFeeInCents: nonNegativeInteger(env, 'BASE_FEE_IN_CENTS', 0, problems),
      deliveryFeeInCents: nonNegativeInteger(env, 'DELIVERY_FEE_IN_CENTS', 0, problems),
    },
    paymentGateway: {
      baseUrl: required(env, 'PAYMENT_GATEWAY_BASE_URL', problems).replace(/\/+$/, ''),
      publicKey: required(env, 'PAYMENT_GATEWAY_PUBLIC_KEY', problems),
      privateKey: required(env, 'PAYMENT_GATEWAY_PRIVATE_KEY', problems),
      eventsSecret: required(env, 'PAYMENT_GATEWAY_EVENTS_SECRET', problems),
      integritySecret: required(env, 'PAYMENT_GATEWAY_INTEGRITY_SECRET', problems),
      timeoutMs: nonNegativeInteger(env, 'PAYMENT_GATEWAY_TIMEOUT_MS', 8000, problems),
    },
    polling: {
      onCreate: {
        maxAttempts: nonNegativeInteger(env, 'PAYMENT_POLL_ATTEMPTS', 5, problems),
        intervalMs: nonNegativeInteger(env, 'PAYMENT_POLL_INTERVAL_MS', 2000, problems),
      },
      onRead: { maxAttempts: 1, intervalMs: 0 },
    },
  };
  if (problems.length > 0) {
    throw new Error(`Invalid configuration: ${problems.join('; ')}`);
  }
  return config;
};
