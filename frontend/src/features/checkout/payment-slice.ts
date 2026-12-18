import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { AcceptanceTokens } from '../../services/api-types';

/** In-memory only (excluded from persistence): single-use card token and acceptance tokens. */
export interface PaymentState {
  cardToken: string | null;
  acceptance: AcceptanceTokens | null;
}

const initialState: PaymentState = { cardToken: null, acceptance: null };

const paymentSlice = createSlice({
  name: 'payment',
  initialState,
  reducers: {
    acceptanceLoaded(state, action: PayloadAction<AcceptanceTokens>) {
      state.acceptance = action.payload;
    },
    cardTokenized(state, action: PayloadAction<string>) {
      state.cardToken = action.payload;
    },
    /**
     * The gateway accepts each card token and each acceptance token only once, so both are dropped
     * after a charge; the next checkout fetches fresh ones.
     */
    paymentTokensConsumed(state) {
      state.cardToken = null;
      state.acceptance = null;
    },
  },
});

export const { acceptanceLoaded, cardTokenized, paymentTokensConsumed } = paymentSlice.actions;
export const paymentReducer = paymentSlice.reducer;
