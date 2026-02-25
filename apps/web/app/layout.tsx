import type { Metadata } from 'next';
import { Syne, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const syne = Syne({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-syne',
  display: 'swap',
});

const ibmSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-ibm-sans',
  display: 'swap',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'STM Live Transit',
  description: 'Real-time bus tracking for Montréal STM.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${ibmSans.variable} ${ibmMono.variable}`}
    >
      <body className="m-0 p-0 h-screen overflow-hidden bg-canvas text-hi font-ibm-sans antialiased">
        {children}
      </body>
    </html>
  );
}
