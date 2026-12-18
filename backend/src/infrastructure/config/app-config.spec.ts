import { loadAppConfig } from './app-config';

const validEnv = {
  PORT: '4000',
  NODE_ENV: 'test',
  CORS_ALLOWED_ORIGINS: 'https://shop.test, http://localhost:5173',
  DYNAMODB_TABLE_PREFIX: 'checkout-test',
  BASE_FEE_IN_CENTS: '300000',
  DELIVERY_FEE_IN_CENTS: '1000000',
  PAYMENT_GATEWAY_BASE_URL: 'https://gateway.test/v1/',
  PAYMENT_GATEWAY_PUBLIC_KEY: 'pub',
  PAYMENT_GATEWAY_PRIVATE_KEY: 'prv',
  PAYMENT_GATEWAY_EVENTS_SECRET: 'events',
  PAYMENT_GATEWAY_INTEGRITY_SECRET: 'integrity',
};

describe('loadAppConfig', () => {
  it('should_parse_a_valid_environment', () => {
    const config = loadAppConfig(validEnv);

    expect(config.port).toBe(4000);
    expect(config.corsAllowedOrigins).toEqual(['https://shop.test', 'http://localhost:5173']);
    expect(config.fees).toEqual({ baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 });
    expect(config.paymentGateway.baseUrl).toBe('https://gateway.test/v1');
    expect(config.dynamoDbEndpoint).toBeUndefined();
    expect(config.polling.onCreate).toEqual({ maxAttempts: 5, intervalMs: 2000 });
  });

  it('should_list_every_problem_without_echoing_secret_values', () => {
    const env = { ...validEnv, PAYMENT_GATEWAY_PRIVATE_KEY: '', BASE_FEE_IN_CENTS: '10.5', CORS_ALLOWED_ORIGINS: undefined };

    expect(() => loadAppConfig(env)).toThrow(
      'Invalid configuration: CORS_ALLOWED_ORIGINS is required; BASE_FEE_IN_CENTS must be a non-negative integer; PAYMENT_GATEWAY_PRIVATE_KEY is required',
    );
  });

  it('should_use_defaults_for_optional_values', () => {
    const { PORT: _port, NODE_ENV: _env, BASE_FEE_IN_CENTS: _fee, ...rest } = validEnv;
    const config = loadAppConfig({ ...rest, DYNAMODB_ENDPOINT: 'http://localhost:8000' });

    expect(config.port).toBe(3000);
    expect(config.nodeEnv).toBe('production');
    expect(config.fees.baseFeeInCents).toBe(0);
    expect(config.dynamoDbEndpoint).toBe('http://localhost:8000');
  });
});
