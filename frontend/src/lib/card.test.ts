import {
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  isExpiryInFuture,
  isValidCvc,
  lastFourDigits,
  parseExpiry,
  passesLuhn,
} from './card';

describe('card helpers', () => {
  it.each([
    ['4242 4242 4242 4242', 'VISA'],
    ['5555555555554444', 'MASTERCARD'],
    ['2221000000000009', 'MASTERCARD'],
    ['2720990000000000', 'MASTERCARD'],
    ['2721000000000000', 'UNKNOWN'],
    ['378282246310005', 'UNKNOWN'],
    ['', 'UNKNOWN'],
  ])('should_detect_brand_of_%s_as_%s', (number, brand) => {
    expect(detectCardBrand(number)).toBe(brand);
  });

  it.each([
    ['4242424242424242', true],
    ['4111 1111 1111 1111', true],
    ['5555555555554444', true],
    ['4242424242424241', false],
    ['424242424242', false],
    ['42424242424242424242', false],
  ])('should_validate_luhn_for_%s_as_%s', (number, expected) => {
    expect(passesLuhn(number)).toBe(expected);
  });

  it('should_format_card_numbers_and_expiry_while_typing', () => {
    expect(formatCardNumber('4242abc42424242424')).toBe('4242 4242 4242 424');
    expect(formatExpiry('1')).toBe('1');
    expect(formatExpiry('129')).toBe('12/9');
    expect(formatExpiry('12/299')).toBe('12/29');
  });

  it('should_parse_expiry_and_reject_invalid_months', () => {
    expect(parseExpiry('07/29')).toEqual({ month: '07', year: '29' });
    expect(parseExpiry('13/29')).toBeNull();
    expect(parseExpiry('00/29')).toBeNull();
    expect(parseExpiry('7/29')).toBeNull();
  });

  it('should_accept_cards_valid_through_the_end_of_the_current_month', () => {
    const today = new Date(2026, 11, 18);
    expect(isExpiryInFuture('12/26', today)).toBe(true);
    expect(isExpiryInFuture('11/26', today)).toBe(false);
    expect(isExpiryInFuture('01/27', today)).toBe(true);
    expect(isExpiryInFuture('12/99', today)).toBe(false);
    expect(isExpiryInFuture('bad', today)).toBe(false);
  });

  it('should_validate_cvc_and_extract_last_four', () => {
    expect(isValidCvc('123')).toBe(true);
    expect(isValidCvc('12')).toBe(false);
    expect(isValidCvc('12a')).toBe(false);
    expect(lastFourDigits('4242 4242 4242 1234')).toBe('1234');
  });
});
