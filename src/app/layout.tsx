import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'KONEKTA. — Multi-Tenant Omnichannel CRM & Sales SaaS',
  description: 'B2B Omnichannel Inbox, Kanban Sales CRM, WhatsApp Broadcast & Gemini AI Automation',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="bg-[#0B0D11] text-slate-100 antialiased min-h-screen">{children}</body>
    </html>
  );
}
