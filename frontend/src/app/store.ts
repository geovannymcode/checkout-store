import { combineReducers, configureStore, type ThunkDispatch, type UnknownAction } from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  persistReducer,
  persistStore,
  PURGE,
  REGISTER,
  REHYDRATE,
  type PersistConfig,
} from 'redux-persist';
import type { PersistPartial } from 'redux-persist/es/persistReducer';
import { checkoutReducer } from '../features/checkout/checkout-slice';
import { paymentReducer } from '../features/checkout/payment-slice';
import { productsReducer } from '../features/products/products-slice';
import { browserDependencies, Dependencies } from './dependencies';
import { localStorageAdapter } from './local-storage';

const rootReducer = combineReducers({
  products: productsReducer,
  checkout: checkoutReducer,
  payment: paymentReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

/** Only the checkout progress is persisted; card tokens and catalog data are never stored. */
const persistConfig: PersistConfig<RootState> = {
  key: 'checkout-store',
  version: 1,
  storage: localStorageAdapter,
  whitelist: ['checkout'],
};

export const createAppStore = (dependencies: Dependencies = browserDependencies, preloadedState?: Partial<RootState>) =>
  configureStore({
    reducer: persistReducer(persistConfig, rootReducer),
    preloadedState: preloadedState as (RootState & PersistPartial) | undefined,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        thunk: { extraArgument: dependencies },
        serializableCheck: { ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER] },
      }),
  });

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = ThunkDispatch<RootState, Dependencies, UnknownAction>;

export const createPersistor = (store: AppStore) => persistStore(store);
