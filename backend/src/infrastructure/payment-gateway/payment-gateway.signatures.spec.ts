import { createHash } from 'node:crypto';
import { checksumsMatch, eventChecksum, integritySignature, readPath } from './payment-gateway.signatures';

describe('Payment gateway signatures', () => {
  it('should_match_the_documented_integrity_signature_example', () => {
    expect(
      integritySignature('sk8-438k4-xmxm392-sn2m', 2490000, 'COP', 'prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6'),
    ).toBe('37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5');
  });

  it('should_hash_property_values_then_timestamp_then_secret_as_documented', () => {
    // The docs print an example hash that does not match their own example string, so the
    // documented concatenation rule is asserted against an independent SHA-256 computation.
    const checksum = eventChecksum(
      ['1234-1610641025-49201', 'APPROVED', '4490000'],
      1530291411,
      'prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z',
    );
    const expected = createHash('sha256')
      .update('1234-1610641025-49201APPROVED44900001530291411prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z')
      .digest('hex');
    expect(checksum).toBe(expected);
  });

  it('should_compare_checksums_case_insensitively_and_reject_different_lengths', () => {
    expect(checksumsMatch('abcd', 'ABCD')).toBe(true);
    expect(checksumsMatch('abcd', 'abce')).toBe(false);
    expect(checksumsMatch('abcd', 'abc')).toBe(false);
  });

  it('should_read_dotted_paths', () => {
    const data = { transaction: { id: 'tx', amount_in_cents: 100 } };
    expect(readPath(data, 'transaction.amount_in_cents')).toBe(100);
    expect(readPath(data, 'transaction.missing.deep')).toBeUndefined();
  });
});
