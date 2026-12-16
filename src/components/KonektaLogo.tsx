import React from 'react';

interface KonektaLogoProps {
  size?: number;
  showWordmark?: boolean;
  /** Surface the logo sits on. */
  on?: 'dark' | 'light';
}

export function KonektaLogo({ size = 32, showWordmark = true, on = 'light' }: KonektaLogoProps) {
  return (
    <span className="inline-flex select-none items-center gap-3">
      <span
        style={{ width: size, height: size }}
        className={`flex shrink-0 items-center justify-center rounded-lg bg-nav ${
          on === 'dark' ? 'border border-white/15' : ''
        }`}
      >
        <svg viewBox="0 0 36 36" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <path d="M8 6L13.5 11V17.5L8 22V6Z" fill="#F8FAFC" />
          <path d="M8 23.5L26 7H31L13.5 23.5V30L8 30V23.5Z" fill="#F8FAFC" />
          <path d="M18.5 20.5L29.5 30H23.2L15.4 23.2L18.5 20.5Z" fill="#F8FAFC" />
          <path d="M19.5 16.5L27.5 9.2" stroke="#EF4444" strokeWidth="2.4" strokeLinecap="square" />
        </svg>
      </span>
      {showWordmark && (
        <span className={`text-base font-semibold tracking-[0.06em] ${on === 'dark' ? 'text-white' : 'text-ink'}`}>
          KONEKTA<span className="text-brand">.</span>
        </span>
      )}
    </span>
  );
}
