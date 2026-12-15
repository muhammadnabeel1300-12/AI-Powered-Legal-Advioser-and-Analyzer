/* Dashboard / sign-in illustration: faded Pakistan flag, Minar-e-Pakistan, brass-banded gavel on law books. */
export default function HeroArt({ width = 520, height = 200, className = '' }) {
  return (
    <svg className={className} width={width} height={height} viewBox="0 0 520 200" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ha-sky" x1="0" x2="1"><stop offset="0" stopColor="#D5F0E9" stopOpacity="0" /><stop offset=".35" stopColor="#CFECE5" /><stop offset="1" stopColor="#C4E7DE" /></linearGradient>
        <linearGradient id="ha-flag" x1="0" x2="1"><stop offset="0" stopColor="#69AE9D" stopOpacity=".55" /><stop offset="1" stopColor="#419C85" stopOpacity=".75" /></linearGradient>
        <linearGradient id="ha-minar" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F2F7F4" /><stop offset="1" stopColor="#DAE7E4" /></linearGradient>
        <linearGradient id="ha-wood" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8A5530" /><stop offset="1" stopColor="#5A3519" /></linearGradient>
        <linearGradient id="ha-brass" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#E9C46A" /><stop offset="1" stopColor="#B07C25" /></linearGradient>
        <linearGradient id="ha-book1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#9AC2B8" /><stop offset="1" stopColor="#6A9E91" /></linearGradient>
        <linearGradient id="ha-book2" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#E2EEE8" /><stop offset="1" stopColor="#C4D8D2" /></linearGradient>
        <filter id="ha-sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2F5D45" floodOpacity=".25" /></filter>
      </defs>
      <rect width="520" height="200" fill="url(#ha-sky)" />
      {/* faded flag */}
      <path d="M268 22 C318 12 362 30 418 18 L418 128 C362 140 318 122 268 132 Z" fill="url(#ha-flag)" />
      <path d="M268 22 C280 20 292 19 302 19 L302 128 C291 128 280 129 268 132 Z" fill="#FFFFFF" fillOpacity=".55" />
      <circle cx="368" cy="74" r="25" fill="#FFFFFF" fillOpacity=".8" />
      <circle cx="377" cy="67" r="21" fill="#59A290" fillOpacity=".9" />
      <path d="M388 52 l3 7.6 8 .4-6.3 5 2.2 7.8-6.9-4.5-6.8 4.5 2.2-7.8-6.3-5 8-.4z" fill="#FFFFFF" fillOpacity=".85" />
      <path d="M440 30 a12 12 0 1 0 10 18 a9 9 0 1 1 -10 -18z" fill="#FFFFFF" fillOpacity=".7" />
      {/* Minar-e-Pakistan */}
      <g filter="url(#ha-sh)">
        <path d="M450 198 L462 128 L494 128 L506 198 Z" fill="url(#ha-minar)" />
        <path d="M456 132 h44 v6 h-44z M458 150 h40 v4 h-40z" fill="#C7D7D3" />
        <path d="M466 128 L470 52 L486 52 L490 128 Z" fill="url(#ha-minar)" />
        <rect x="464" y="88" width="28" height="5" rx="1.5" fill="#C7D7D3" />
        <rect x="466" y="66" width="24" height="4" rx="1.5" fill="#C7D7D3" />
        <path d="M471 52 L474 34 L482 34 L485 52 Z" fill="#E6F0EC" />
        <path d="M473 34 C473 24 483 24 483 34 Z" fill="#DAE7E4" />
        <rect x="477" y="12" width="2" height="14" fill="#B4C9C3" />
      </g>
      {/* books */}
      <g filter="url(#ha-sh)">
        <rect x="246" y="140" width="190" height="28" rx="3" fill="#237762" /><rect x="250" y="146" width="182" height="16" rx="2" fill="#F1EEDF" /><rect x="246" y="150" width="190" height="18" rx="3" fill="url(#ha-book2)" opacity="0" />
        <rect x="246" y="150" width="190" height="4" rx="2" fill="#F2F9F5" />
        <rect x="236" y="168" width="206" height="18" rx="3" fill="#7A5A3A" /><rect x="240" y="172" width="198" height="10" rx="2" fill="#EFE9D6" />
        <rect x="236" y="168" width="206" height="4" rx="2" fill="#B5D6CE" />
        <rect x="252" y="186" width="196" height="12" rx="3" fill="#558F80" />
      </g>
      {/* sound block */}
      <g filter="url(#ha-sh)">
        <ellipse cx="226" cy="186" rx="44" ry="8" fill="#4A2B14" />
        <rect x="186" y="168" width="80" height="18" rx="6" fill="url(#ha-wood)" />
        <rect x="188" y="170" width="76" height="3" rx="1.5" fill="#A06A3E" />
      </g>
      {/* gavel */}
      <g filter="url(#ha-sh)" transform="translate(300 92) rotate(-28)">
        <rect x="-170" y="20" width="150" height="12" rx="6" fill="url(#ha-wood)" />
        <rect x="-172" y="19" width="14" height="14" rx="4" fill="url(#ha-brass)" />
        <rect x="-26" y="-10" width="60" height="72" rx="12" fill="url(#ha-wood)" />
        <rect x="-30" y="-2" width="68" height="10" rx="3" fill="url(#ha-brass)" />
        <rect x="-30" y="44" width="68" height="10" rx="3" fill="url(#ha-brass)" />
        <rect x="-18" y="-6" width="10" height="64" rx="5" fill="#B07A4A" fillOpacity=".35" />
      </g>
    </svg>
  )
}
