interface CardBrandLogoProps {
  brand: string;
  height?: number;
}

const VisaLogo = ({ height }: { height: number }) => (
  <svg viewBox="0 0 48 16" height={height} width={height * 3} role="img" aria-label="VISA">
    <text
      x="24"
      y="13.5"
      textAnchor="middle"
      fontFamily="Arial Black, Arial, sans-serif"
      fontSize="15"
      fontStyle="italic"
      fontWeight="900"
      fill="#1a1f71"
      letterSpacing="0.5"
    >
      VISA
    </text>
  </svg>
);

const MastercardLogo = ({ height }: { height: number }) => (
  <svg viewBox="0 0 38 24" height={height} width={(height * 38) / 24} role="img" aria-label="Mastercard">
    <circle cx="13" cy="12" r="10" fill="#eb001b" />
    <circle cx="25" cy="12" r="10" fill="#f79e1b" />
    <path d="M19 4a10 10 0 0 1 0 16a10 10 0 0 1 0-16z" fill="#ff5f00" />
  </svg>
);

/** Shows the detected network while the customer types. */
export const CardBrandLogo = ({ brand, height = 20 }: CardBrandLogoProps) => {
  if (brand === 'VISA') {
    return <VisaLogo height={height} />;
  }
  if (brand === 'MASTERCARD') {
    return <MastercardLogo height={height} />;
  }
  return null;
};
