import type { Metadata, Viewport } from 'next';
import '@fontsource/yellowtail/latin-400.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Apex Building – Team C',
  description: 'Open your Team C invitation to RSVP, share work availability or review your response.',
  icons: { icon: '/icon.svg' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#fff8e9' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-AU"><body>{children}</body></html>;
}
