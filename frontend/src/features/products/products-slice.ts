import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Dependencies } from '../../app/dependencies';
import { Product } from '../../services/api-types';
import { errorMessage } from '../../lib/error-message';

export interface ProductsState {
  items: Product[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialState: ProductsState = { items: [], status: 'idle', error: null };

export const fetchProducts = createAsyncThunk<Product[], void, { extra: Dependencies; rejectValue: string }>(
  'products/fetch',
  async (_, { extra, rejectWithValue }) => {
    try {
      return await extra.api.getProducts();
    } catch (error) {
      return rejectWithValue(errorMessage(error));
    }
  },
);

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload ?? 'No pudimos cargar los productos';
      });
  },
});

export const productsReducer = productsSlice.reducer;
