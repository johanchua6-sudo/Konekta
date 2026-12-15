import React from 'react';

export function KonektaLogo({ size = 34, showWordmark = true }: { size?: number; showWordmark?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-[#0B0D11] border border-white/15 flex items-center justify-center shrink-0 shadow-sm"
      >
        <svg viewBox="0 0 36 36" className="w-3/4 h-3/4" fill="none">
          <path d="M8 6L13.5 11V17.5L8 22V6Z" fill="#F8FAFC" />
          <path d="M8 23.5L26 7H31L13.5 23.5V30L8 30V23.5Z" fill="#F8FAFC" />
          <path d="M18.5 20.5L29.5 30H23.2L15.4 23.2L18.5 20.5Z" fill="#F8FAFC" />
          <path d="M19.5 16.5L27.5 9.2" stroke="#EF4444" strokeWidth="2.4" strokeLinecap="square" />
        </svg>
      </div>
      {showWordmark && (
        <span className="font-bold tracking-[0.09em] text-sm text-white">
          KONEKTA<span className="text-red-500">.</span>
        </span>
      )}
    </div>
  );
}
