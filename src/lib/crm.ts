export const STAGES = [
  { id: 'new_lead', label: 'Lead baru', probability: 20 },
  { id: 'qualified', label: 'Terkualifikasi', probability: 40 },
  { id: 'proposal', label: 'Proposal', probability: 65 },
  { id: 'negotiation', label: 'Negosiasi', probability: 85 },
  { id: 'closed_won', label: 'Menang', probability: 100 },
  { id: 'closed_lost', label: 'Kalah', probability: 0 },
] as const;

export const isOpenStage = (stage: string) => stage !== 'closed_won' && stage !== 'closed_lost';

export const stageLabel = (stage: string) => STAGES.find((s) => s.id === stage)?.label || stage;

export const CHANNELS = [
  { id: 'whatsapp', label: 'WhatsApp', dot: 'bg-[#16a34a]' },
  { id: 'instagram', label: 'Instagram', dot: 'bg-[#db2777]' },
  { id: 'meta_leads', label: 'Meta Ads', dot: 'bg-[#2563eb]' },
  { id: 'email', label: 'Email', dot: 'bg-[#d97706]' },
  { id: 'webchat', label: 'Webchat', dot: 'bg-[#64748b]' },
] as const;

export const CONTACT_TAGS = ['Hot Lead', 'VIP', 'Meta Ads', 'Follow Up', 'Komplain'];

export const formatIdr = (value: number) => `Rp ${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;

/** Compact form for chart labels, e.g. Rp 48 jt. */
export function formatIdrShort(value: number) {
  const n = (divisor: number) => (value / divisor).toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (value >= 1e9) return `Rp ${n(1e9)} M`;
  if (value >= 1e6) return `Rp ${n(1e6)} jt`;
  if (value >= 1e3) return `Rp ${n(1e3)} rb`;
  return `Rp ${value}`;
}

export const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

export function formatRecent(iso: string) {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString()
    ? formatTime(iso)
    : date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}
