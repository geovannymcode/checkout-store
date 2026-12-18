import { detectCardBrand, isExpiryInFuture, isValidCvc, passesLuhn } from './card';

export interface CardForm {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
  installments: number;
}

export interface DeliveryForm {
  fullName: string;
  email: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
}

export interface ConsentForm {
  acceptedTerms: boolean;
  acceptedPersonalData: boolean;
}

export type FormErrors<T> = Partial<Record<keyof T, string>>;

export const INSTALLMENT_OPTIONS = [1, 2, 3, 6, 12, 24, 36] as const;

export const COLOMBIAN_REGIONS = [
  'Amazonas', 'Antioquia', 'Arauca', 'Atlántico', 'Bogotá D.C.', 'Bolívar', 'Boyacá', 'Caldas', 'Caquetá',
  'Casanare', 'Cauca', 'Cesar', 'Chocó', 'Córdoba', 'Cundinamarca', 'Guainía', 'Guaviare', 'Huila',
  'La Guajira', 'Magdalena', 'Meta', 'Nariño', 'Norte de Santander', 'Putumayo', 'Quindío', 'Risaralda',
  'San Andrés y Providencia', 'Santander', 'Sucre', 'Tolima', 'Valle del Cauca', 'Vaupés', 'Vichada',
] as const;

const NAME_PATTERN = /^[\p{L}][\p{L} .'-]+$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE_PATTERN = /^3\d{9}$/;

const collect = <T>(checks: Array<[keyof T, boolean, string]>): FormErrors<T> =>
  checks.reduce<FormErrors<T>>((errors, [field, invalid, message]) => {
    if (invalid && !errors[field]) {
      errors[field] = message;
    }
    return errors;
  }, {});

export const validateCard = (card: CardForm, today?: Date): FormErrors<CardForm> =>
  collect<CardForm>([
    ['number', !passesLuhn(card.number), 'Número de tarjeta inválido'],
    ['number', detectCardBrand(card.number) === 'UNKNOWN', 'Solo aceptamos VISA y Mastercard'],
    ['holder', card.holder.trim().length < 5 || !NAME_PATTERN.test(card.holder.trim()), 'Escribe el nombre como aparece en la tarjeta'],
    ['expiry', !isExpiryInFuture(card.expiry, today), 'Fecha de vencimiento inválida o vencida'],
    ['cvc', !isValidCvc(card.cvc), 'CVC de 3 o 4 dígitos'],
    ['installments', !INSTALLMENT_OPTIONS.includes(card.installments as (typeof INSTALLMENT_OPTIONS)[number]), 'Elige el número de cuotas'],
  ]);

export const validateDelivery = (delivery: DeliveryForm): FormErrors<DeliveryForm> =>
  collect<DeliveryForm>([
    ['fullName', delivery.fullName.trim().length < 3 || !NAME_PATTERN.test(delivery.fullName.trim()), 'Escribe tu nombre completo'],
    ['email', !EMAIL_PATTERN.test(delivery.email.trim()), 'Correo electrónico inválido'],
    ['phoneNumber', !MOBILE_PATTERN.test(delivery.phoneNumber.trim()), 'Celular de 10 dígitos que empiece por 3'],
    ['addressLine1', delivery.addressLine1.trim().length < 5, 'Escribe la dirección de entrega'],
    ['addressLine2', delivery.addressLine2.trim().length > 120, 'Máximo 120 caracteres'],
    ['city', delivery.city.trim().length < 2, 'Escribe la ciudad'],
    ['region', !COLOMBIAN_REGIONS.includes(delivery.region as (typeof COLOMBIAN_REGIONS)[number]), 'Elige el departamento'],
    ['postalCode', delivery.postalCode.trim() !== '' && !/^\d{6}$/.test(delivery.postalCode.trim()), 'Código postal de 6 dígitos'],
  ]);

export const validateConsent = (consent: ConsentForm): FormErrors<ConsentForm> =>
  collect<ConsentForm>([
    ['acceptedTerms', !consent.acceptedTerms, 'Debes aceptar los términos'],
    ['acceptedPersonalData', !consent.acceptedPersonalData, 'Debes autorizar el tratamiento de datos'],
  ]);

export const hasErrors = (errors: object): boolean => Object.keys(errors).length > 0;
