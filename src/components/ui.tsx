'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { CHANNELS } from '@/lib/crm';
import { useActiveBox, useTween } from '@/lib/motion';

export function PageHeader({ title, note, children }: { title: string; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div>
        <h1 className="text-2xl font-semibold leading-8">{title}</h1>
        {note && <p className="mt-1 text-[13px] leading-5 text-ink-2">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

interface StatProps {
  label: string;
  /** A missing value shows a dash, for figures that cannot be calculated yet. */
  value: number | null;
  format?: (value: number) => string;
  note: string;
}

export function Stat({ label, value, format = String, note }: StatProps) {
  const shown = useTween(value ?? 0);
  return (
    <div className="card p-4">
      <div className="text-[13px] text-ink-2">{label}</div>
      <div className="mt-2 whitespace-nowrap text-base font-semibold tabular-nums leading-7 sm:text-2xl sm:leading-8">{value === null ? '-' : format(Math.round(shown))}</div>
      <div className="mt-1 text-xs text-ink-3">{note}</div>
    </div>
  );
}

export function ChannelLabel({ channel }: { channel: string }) {
  const match = CHANNELS.find((c) => c.id === channel);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-2">
      <span className={`h-2 w-2 rounded-full ${match?.dot || 'bg-ink-3'}`} />
      {match?.label || channel}
    </span>
  );
}

export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap rounded-md bg-raised px-2 py-1 text-xs text-ink-2">{children}</span>;
}

export function Notice({ tone = 'info', children, onClose }: { tone?: 'info' | 'error'; children: React.ReactNode; onClose?: () => void }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`anim-rise flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-[13px] leading-5 ${
        tone === 'error' ? 'border-brand/25 bg-brand-soft text-brand-dark' : 'border-line bg-white text-ink'
      }`}
    >
      <span>{children}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Tutup pemberitahuan" className="mt-0.5 shrink-0 text-ink-3 hover:text-ink">
          <X size={16} strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const { ref, box } = useActiveBox<HTMLDivElement>('[aria-pressed="true"]', value);
  return (
    <div ref={ref} role="group" aria-label={label} className="relative flex rounded-lg bg-[#e9ebef] p-1">
      {box && (
        <span
          aria-hidden="true"
          className="glide absolute inset-x-0 inset-y-1 bg-white"
          style={{ clipPath: `inset(0 ${box.right}px 0 ${box.left}px round 4px)` }}
        />
      )}
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`relative h-7 flex-1 whitespace-nowrap rounded px-3 text-xs font-medium transition-colors duration-150 ${
            option.id === value ? 'text-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Native dialog: focus trapping and Escape come from the browser. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100vw-32px)] max-w-md rounded-2xl bg-white p-0 text-ink shadow-float"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-base font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Tutup" className="text-ink-3 hover:text-ink">
          <X size={18} strokeWidth={1.5} />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
