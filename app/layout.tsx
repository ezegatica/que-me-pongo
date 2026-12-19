import './globals.css';
import { Analytics } from '@vercel/analytics/react';
import type { Metadata, Viewport } from 'next';
import { Noto_Sans } from 'next/font/google';
import type { JSX } from 'react';
import { AppToaster } from '@/components/app-toaster';
import { ThemeProvider } from '@/components/theme-provider';

const noto = Noto_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700']
});

export const viewport: Viewport = {
  minimumScale: 1,
  initialScale: 1,
  width: 'device-width',
  viewportFit: 'cover',
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f6f8' },
    { media: '(prefers-color-scheme: dark)', color: '#111827' }
  ]
};

export const metadata: Metadata = {
  metadataBase: new URL('https://qmp.ezegatica.com/'),
  applicationName: '¿Qué me pongo?',
  title: '¿Qué me pongo?, by Eze Gatica',
  description:
    'Una aplicación para ayudarte a elegir que ponerte en base al clima y a tus preferencias pasadas. ¡No más perder tiempo!',
  manifest: '/manifest.webmanifest',
  twitter: {
    card: 'summary',
    creator: '@ezegaticaa',
    description:
      'Una aplicación para ayudarte a elegir que ponerte en base al clima y a tus preferencias pasadas. ¡No más perder tiempo!',
    site: 'https://qmp.ezegatica.com',
    title: '¿Qué me pongo?',
    images: 'https://qmp.ezegatica.com/api/og'
  },
  openGraph: {
    description:
      'Una aplicación para ayudarte a elegir que ponerte en base al clima y a tus preferencias pasadas. ¡No más perder tiempo!',
    images: [
      {
        url: 'https://qmp.ezegatica.com/api/og',
        width: 1200,
        height: 630,
        alt: 'Imagen de portada'
      }
    ],
    siteName: '¿Qué me pongo?',
    title: '¿Qué me pongo?',
    type: 'website',
    url: 'https://qmp.ezegatica.com'
  },
  icons: {
    apple: '/icon-192x192.png'
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}): JSX.Element {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`h-full bg-background ${noto.className}`}
    >
      <body className="h-full bg-background text-foreground">
        <ThemeProvider>
          {children}
          <AppToaster />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
