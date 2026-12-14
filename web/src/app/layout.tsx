import type { Metadata, Viewport } from 'next';
import { Public_Sans } from 'next/font/google';
import { ThemeProvider, THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

const publicSans = Public_Sans({ variable: '--font-public-sans', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'rod_game', template: '%s · rod_game' },
  description: 'rod_game — arena permainan internal: Juragan Nusantara 3D, Ludo, Ular Tangga, Mahjong, Warung Sibuk, dan lainnya.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={publicSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
