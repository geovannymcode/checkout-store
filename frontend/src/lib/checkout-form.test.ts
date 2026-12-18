import { CardForm, DeliveryForm, hasErrors, validateCard, validateConsent, validateDelivery } from './checkout-form';

const today = new Date(2026, 11, 18);

const validCard: CardForm = {
  number: '4242 4242 4242 4242',
  holder: 'Ana Pérez',
  expiry: '12/29',
  cvc: '123',
  installments: 1,
};

const validDelivery: DeliveryForm = {
  fullName: 'Ana Pérez',
  email: 'ana@example.com',
  phoneNumber: '3001234567',
  addressLine1: 'Calle 80 # 45-10',
  addressLine2: '',
  city: 'Barranquilla',
  region: 'Atlántico',
  postalCode: '',
};

describe('validateCard', () => {
  it('should_accept_a_valid_card', () => {
    expect(validateCard(validCard, today)).toEqual({});
  });

  it('should_report_one_message_per_invalid_field', () => {
    const errors = validateCard(
      { number: '4242424242424241', holder: 'An', expiry: '01/20', cvc: '1', installments: 5 },
      today,
    );
    expect(errors).toEqual({
      number: 'Número de tarjeta inválido',
      holder: 'Escribe el nombre como aparece en la tarjeta',
      expiry: 'Fecha de vencimiento inválida o vencida',
      cvc: 'CVC de 3 o 4 dígitos',
      installments: 'Elige el número de cuotas',
    });
  });

  it('should_reject_luhn_valid_cards_of_unsupported_brands', () => {
    expect(validateCard({ ...validCard, number: '378282246310005' }, today).number).toBe(
      'Solo aceptamos VISA y Mastercard',
    );
  });

  it('should_use_the_current_date_by_default', () => {
    expect(validateCard({ ...validCard, expiry: '01/20' }).expiry).toBeDefined();
  });
});

describe('validateDelivery', () => {
  it('should_accept_valid_delivery_data', () => {
    expect(validateDelivery(validDelivery)).toEqual({});
    expect(validateDelivery({ ...validDelivery, postalCode: '080001' })).toEqual({});
  });

  it('should_flag_every_invalid_field', () => {
    const errors = validateDelivery({
      fullName: '1',
      email: 'ana@',
      phoneNumber: '2001234567',
      addressLine1: 'x',
      addressLine2: 'x'.repeat(121),
      city: '',
      region: 'Narnia',
      postalCode: '12',
    });
    expect(Object.keys(errors)).toEqual([
      'fullName',
      'email',
      'phoneNumber',
      'addressLine1',
      'addressLine2',
      'city',
      'region',
      'postalCode',
    ]);
  });
});

describe('validateConsent', () => {
  it('should_require_both_acceptances', () => {
    expect(hasErrors(validateConsent({ acceptedTerms: true, acceptedPersonalData: true }))).toBe(false);
    expect(validateConsent({ acceptedTerms: false, acceptedPersonalData: false })).toEqual({
      acceptedTerms: 'Debes aceptar los términos',
      acceptedPersonalData: 'Debes autorizar el tratamiento de datos',
    });
  });
});
