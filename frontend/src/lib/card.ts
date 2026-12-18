export type CardBrand = 'VISA' | 'MASTERCARD' | 'UNKNOWN';

export const onlyDigits = (value: string): string => value.replace(/\D/g, '');

/** VISA starts with 4; Mastercard uses 51-55 and 2221-2720. */
export const detectCardBrand = (cardNumber: string): CardBrand => {
  const digits = onlyDigits(cardNumber);
  if (/^4/.test(digits)) {
    return 'VISA';
  }
  const firstFour = Number(digits.slice(0, 4));
  if (/^5[1-5]/.test(digits) || (digits.length >= 4 && firstFour >= 2221 && firstFour <= 2720)) {
    return 'MASTERCARD';
  }
  return 'UNKNOWN';
};

export const passesLuhn = (cardNumber: string): boolean => {
  const digits = onlyDigits(cardNumber);
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }
  const sum = [...digits].reverse().reduce((total, char, index) => {
    const digit = Number(char);
    if (index % 2 === 0) {
      return total + digit;
    }
    const doubled = digit * 2;
    return total + (doubled > 9 ? doubled - 9 : doubled);
  }, 0);
  return sum % 10 === 0;
};

/** Groups digits in blocks of four while typing: "4242 4242 4242 4242". */
export const formatCardNumber = (value: string): string =>
  onlyDigits(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** Formats expiry input as "MM/YY". */
export const formatExpiry = (value: string): string => {
  const digits = onlyDigits(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

export interface Expiry {
  readonly month: string;
  readonly year: string;
}

export const parseExpiry = (value: string): Expiry | null => {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const month = Number(match[1]);
  return month >= 1 && month <= 12 ? { month: match[1], year: match[2] } : null;
};

/** A card is valid through the last day of its expiry month. */
export const isExpiryInFuture = (value: string, today: Date = new Date()): boolean => {
  const expiry = parseExpiry(value);
  if (!expiry) {
    return false;
  }
  const year = 2000 + Number(expiry.year);
  const firstDayAfterExpiry = new Date(year, Number(expiry.month), 1);
  const maxValidYear = today.getFullYear() + 20;
  return firstDayAfterExpiry > today && year <= maxValidYear;
};

export const isValidCvc = (cvc: string): boolean => /^\d{3,4}$/.test(cvc);

export const lastFourDigits = (cardNumber: string): string => onlyDigits(cardNumber).slice(-4);

/** Masks the middle digits so the full number is never displayed back. */
export const maskCardNumber = (cardNumber: string): string => {
  const digits = onlyDigits(cardNumber).padEnd(16, '•');
  return digits
    .split('')
    .map((char, index) => (index >= 4 && index < digits.length - 4 && char !== '•' ? '•' : char))
    .join('')
    .replace(/(.{4})(?=.)/g, '$1 ');
};
