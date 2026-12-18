import { aTransaction, makeStore, withCheckout } from '../../test/test-utils';
import { cardTokenized } from '../features/checkout/payment-slice';
import { browserDependencies } from './dependencies';
import { localStorageAdapter } from './local-storage';
import { createPersistor } from './store';

describe('localStorageAdapter', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    window.localStorage.clear();
  });

  it('should_read_write_and_remove_items', async () => {
    await localStorageAdapter.setItem('k', 'v');
    expect(await localStorageAdapter.getItem('k')).toBe('v');
    await localStorageAdapter.removeItem('k');
    expect(await localStorageAdapter.getItem('k')).toBeNull();
  });

  it('should_tolerate_unavailable_storage', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });

    await expect(localStorageAdapter.getItem('k')).resolves.toBeNull();
    await expect(localStorageAdapter.setItem('k', 'v')).resolves.toBeUndefined();
    await expect(localStorageAdapter.removeItem('k')).resolves.toBeUndefined();
  });
});

describe('store persistence', () => {
  it('should_persist_checkout_progress_but_never_the_card_token', async () => {
    const store = makeStore({ preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction() }) });
    const persistor = createPersistor(store);
    await new Promise<void>((resolve) => {
      const unsubscribe = persistor.subscribe(() => {
        if (persistor.getState().bootstrapped) {
          unsubscribe();
          resolve();
        }
      });
    });
    store.dispatch(cardTokenized('tok_secret_123'));
    await persistor.flush();

    const persisted = window.localStorage.getItem('persist:checkout-store') ?? '';
    expect(persisted).toContain('RESULT');
    expect(persisted).not.toContain('tok_secret_123');
    expect(Object.keys(JSON.parse(persisted))).toEqual(['checkout', '_persist']);
    persistor.pause();
  });
});

describe('browserDependencies', () => {
  it('should_sleep_and_generate_uuids', async () => {
    jest.useFakeTimers();
    const sleeping = browserDependencies.sleep(100);
    jest.advanceTimersByTime(100);
    await expect(sleeping).resolves.toBeUndefined();
    jest.useRealTimers();
    expect(browserDependencies.generateId()).toMatch(/^[0-9a-f-]{36}$/);
  });
});
