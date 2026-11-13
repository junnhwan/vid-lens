export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#17160F" />
      <path d="M16 6.5c5 3 7.5 6.2 7.5 9.5S21 22.5 16 25.5C11 22.5 8.5 19.3 8.5 16S11 9.5 16 6.5z" fill="none" stroke="#F2F0EA" strokeWidth="2" />
      <circle cx="16" cy="16" r="3.4" fill="#FFE24F" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo__word">
        Vid<em>Lens</em>
      </span>
    </span>
  )
}
