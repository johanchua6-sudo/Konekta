import './globals.css';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';

const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Konekta: inbox pelanggan dan sales CRM',
  description: 'Balas chat pelanggan, kelola pipeline penjualan, dan siapkan broadcast WhatsApp dari satu workspace.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={sans.variable}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
