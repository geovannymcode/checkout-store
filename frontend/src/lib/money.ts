const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Amounts travel as integer cents; they are only converted for display. */
export const formatCents = (amountInCents: number): string => copFormatter.format(amountInCents / 100);
