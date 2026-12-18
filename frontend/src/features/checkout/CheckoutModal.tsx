import { FormEvent, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { CardBrandLogo } from '../../components/brand/CardBrandLogo';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Checkbox } from '../../components/ui/Checkbox';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { detectCardBrand, formatCardNumber, formatExpiry, onlyDigits } from '../../lib/card';
import {
  CardForm,
  COLOMBIAN_REGIONS,
  ConsentForm,
  DeliveryForm,
  FormErrors,
  hasErrors,
  INSTALLMENT_OPTIONS,
  validateCard,
  validateConsent,
  validateDelivery,
} from '../../lib/checkout-form';
import { CardPreview } from './CardPreview';
import { detailsCancelled } from './checkout-slice';
import { submitDetails } from './checkout-thunks';
import styles from './CheckoutModal.module.css';

const EMPTY_CARD: CardForm = { number: '', holder: '', expiry: '', cvc: '', installments: 1 };
const EMPTY_DELIVERY: DeliveryForm = {
  fullName: '',
  email: '',
  phoneNumber: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  region: '',
  postalCode: '',
};

const regionOptions = COLOMBIAN_REGIONS.map((region) => ({ value: region, label: region }));
const installmentOptions = INSTALLMENT_OPTIONS.map((count) => ({
  value: String(count),
  label: count === 1 ? '1 cuota' : `${count} cuotas`,
}));

/**
 * Card data lives only in this component's state: it is tokenized with the gateway on submit
 * and never enters the Redux store or localStorage.
 */
export const CheckoutModal = () => {
  const dispatch = useAppDispatch();
  const { delivery: savedDelivery, busy, error, notice } = useAppSelector((state) => state.checkout);
  const acceptance = useAppSelector((state) => state.payment.acceptance);

  const [card, setCard] = useState<CardForm>(EMPTY_CARD);
  const [delivery, setDelivery] = useState<DeliveryForm>(savedDelivery ?? EMPTY_DELIVERY);
  const [consent, setConsent] = useState<ConsentForm>({ acceptedTerms: false, acceptedPersonalData: false });
  const [submitted, setSubmitted] = useState(false);

  const cardErrors: FormErrors<CardForm> = submitted ? validateCard(card) : {};
  const deliveryErrors: FormErrors<DeliveryForm> = submitted ? validateDelivery(delivery) : {};
  const consentErrors: FormErrors<ConsentForm> = submitted ? validateConsent(consent) : {};
  const brand = detectCardBrand(card.number);

  const updateCard = (patch: Partial<CardForm>) => setCard((current) => ({ ...current, ...patch }));
  const updateDelivery = (patch: Partial<DeliveryForm>) => setDelivery((current) => ({ ...current, ...patch }));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const invalid =
      hasErrors(validateCard(card)) || hasErrors(validateDelivery(delivery)) || hasErrors(validateConsent(consent));
    if (!invalid) {
      void dispatch(submitDetails({ card, delivery }));
    }
  };

  return (
    <Modal title="Pagar con tarjeta" onClose={() => dispatch(detailsCancelled())}>
      <form className={styles.form} onSubmit={onSubmit} noValidate>
        {notice && <Alert tone="info">{notice}</Alert>}

        <fieldset className={styles.section}>
          <legend className={styles.legend}>Datos de la tarjeta</legend>
          <div className={styles.full}>
            <CardPreview number={card.number} holder={card.holder} expiry={card.expiry} />
          </div>
          <TextField
            className={styles.full}
            label="Número de tarjeta"
            name="cc-number"
            autoComplete="cc-number"
            inputMode="numeric"
            placeholder="0000 0000 0000 0000"
            value={card.number}
            onChange={(event) => updateCard({ number: formatCardNumber(event.target.value) })}
            error={cardErrors.number}
            adornment={<CardBrandLogo brand={brand} />}
          />
          <TextField
            className={styles.full}
            label="Nombre del titular"
            name="cc-name"
            autoComplete="cc-name"
            value={card.holder}
            maxLength={60}
            onChange={(event) => updateCard({ holder: event.target.value })}
            error={cardErrors.holder}
          />
          <TextField
            label="Vencimiento"
            name="cc-exp"
            autoComplete="cc-exp"
            inputMode="numeric"
            placeholder="MM/AA"
            value={card.expiry}
            onChange={(event) => updateCard({ expiry: formatExpiry(event.target.value) })}
            error={cardErrors.expiry}
          />
          <TextField
            label="CVC"
            name="cc-csc"
            autoComplete="cc-csc"
            inputMode="numeric"
            type="password"
            placeholder="123"
            value={card.cvc}
            onChange={(event) => updateCard({ cvc: onlyDigits(event.target.value).slice(0, 4) })}
            error={cardErrors.cvc}
          />
          <SelectField
            className={styles.full}
            label="Cuotas"
            value={String(card.installments)}
            options={installmentOptions}
            onChange={(event) => updateCard({ installments: Number(event.target.value) })}
            error={cardErrors.installments}
          />
        </fieldset>

        <fieldset className={styles.section}>
          <legend className={styles.legend}>Datos de entrega</legend>
          <TextField
            className={styles.full}
            label="Nombre completo"
            autoComplete="name"
            value={delivery.fullName}
            maxLength={80}
            onChange={(event) => updateDelivery({ fullName: event.target.value })}
            error={deliveryErrors.fullName}
          />
          <TextField
            className={styles.full}
            label="Correo electrónico"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={delivery.email}
            maxLength={254}
            onChange={(event) => updateDelivery({ email: event.target.value })}
            error={deliveryErrors.email}
          />
          <TextField
            className={styles.full}
            label="Celular"
            type="tel"
            autoComplete="tel-national"
            inputMode="numeric"
            placeholder="3001234567"
            value={delivery.phoneNumber}
            onChange={(event) => updateDelivery({ phoneNumber: onlyDigits(event.target.value).slice(0, 10) })}
            error={deliveryErrors.phoneNumber}
          />
          <TextField
            className={styles.full}
            label="Dirección"
            autoComplete="address-line1"
            placeholder="Calle 80 # 45-10"
            value={delivery.addressLine1}
            maxLength={120}
            onChange={(event) => updateDelivery({ addressLine1: event.target.value })}
            error={deliveryErrors.addressLine1}
          />
          <TextField
            className={styles.full}
            label="Apartamento, torre u oficina (opcional)"
            autoComplete="address-line2"
            value={delivery.addressLine2}
            maxLength={120}
            onChange={(event) => updateDelivery({ addressLine2: event.target.value })}
            error={deliveryErrors.addressLine2}
          />
          <TextField
            label="Ciudad"
            autoComplete="address-level2"
            value={delivery.city}
            maxLength={60}
            onChange={(event) => updateDelivery({ city: event.target.value })}
            error={deliveryErrors.city}
          />
          <TextField
            label="Código postal (opcional)"
            autoComplete="postal-code"
            inputMode="numeric"
            value={delivery.postalCode}
            onChange={(event) => updateDelivery({ postalCode: onlyDigits(event.target.value).slice(0, 6) })}
            error={deliveryErrors.postalCode}
          />
          <SelectField
            className={styles.full}
            label="Departamento"
            placeholder="Selecciona"
            autoComplete="address-level1"
            value={delivery.region}
            options={regionOptions}
            onChange={(event) => updateDelivery({ region: event.target.value })}
            error={deliveryErrors.region}
          />
        </fieldset>

        <fieldset className={styles.section}>
          <legend className={styles.legend}>Autorizaciones</legend>
          <div className={styles.full}>
            <Checkbox
              checked={consent.acceptedTerms}
              onChange={(event) => setConsent((current) => ({ ...current, acceptedTerms: event.target.checked }))}
              error={consentErrors.acceptedTerms}
              label={
                <>
                  Acepto los{' '}
                  <a href={acceptance?.acceptanceTermsUrl} target="_blank" rel="noopener noreferrer">
                    términos y condiciones
                  </a>{' '}
                  de la pasarela de pagos
                </>
              }
            />
          </div>
          <div className={styles.full}>
            <Checkbox
              checked={consent.acceptedPersonalData}
              onChange={(event) =>
                setConsent((current) => ({ ...current, acceptedPersonalData: event.target.checked }))
              }
              error={consentErrors.acceptedPersonalData}
              label={
                <>
                  Autorizo el{' '}
                  <a href={acceptance?.personalDataAuthTermsUrl} target="_blank" rel="noopener noreferrer">
                    tratamiento de mis datos personales
                  </a>
                </>
              }
            />
          </div>
        </fieldset>

        {error && <Alert>{error}</Alert>}

        <div className={styles.actions}>
          <Button type="submit" variant="primary" block loading={busy}>
            Continuar al resumen
          </Button>
          <p className={styles.secureNote}>Tu tarjeta se cifra en este dispositivo y no se guarda en nuestra tienda.</p>
        </div>
      </form>
    </Modal>
  );
};
