export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label="AI Healthcare Intelligence Logo"
      className="shrink-0"
    >
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#0F172A" />
      <rect x="2" y="2" width="60" height="60" rx="14" stroke="#0EA5E9" strokeWidth="1.5" strokeOpacity="0.4" />
      <path
        d="M27 16H37V27H48V37H37V48H27V37H16V27H27V16Z"
        fill="#0D9488"
        fillOpacity="0.22"
        stroke="#2DD4BF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <line x1="20" y1="20" x2="32" y2="32" stroke="#38BDF8" strokeWidth="1.75" strokeLinecap="round" />
      <line x1="44" y1="20" x2="32" y2="32" stroke="#38BDF8" strokeWidth="1.75" strokeLinecap="round" />
      <line x1="20" y1="44" x2="32" y2="32" stroke="#38BDF8" strokeWidth="1.75" strokeLinecap="round" />
      <line x1="44" y1="44" x2="32" y2="32" stroke="#38BDF8" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="32" cy="32" r="4.5" fill="#38BDF8" />
      <circle cx="20" cy="20" r="2.75" fill="#F0F9FF" />
      <circle cx="44" cy="20" r="2.75" fill="#F0F9FF" />
      <circle cx="20" cy="44" r="2.75" fill="#F0F9FF" />
      <circle cx="44" cy="44" r="2.75" fill="#F0F9FF" />
    </svg>
  );
}
