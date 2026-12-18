import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { AppHeader } from './components/AppHeader';
import { CheckoutModal } from './features/checkout/CheckoutModal';
import { resumeCheckout } from './features/checkout/checkout-thunks';
import { ResultScreen } from './features/checkout/ResultScreen';
import { SummaryBackdrop } from './features/checkout/SummaryBackdrop';
import { ProductPage } from './features/products/ProductPage';

export const App = () => {
  const dispatch = useAppDispatch();
  const step = useAppSelector((state) => state.checkout.step);

  useEffect(() => {
    void dispatch(resumeCheckout());
  }, [dispatch]);

  return (
    <>
      <AppHeader />
      <ProductPage />
      {step === 'DETAILS' && <CheckoutModal />}
      {(step === 'SUMMARY' || step === 'PROCESSING') && <SummaryBackdrop />}
      {step === 'RESULT' && <ResultScreen />}
    </>
  );
};
