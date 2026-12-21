import type { Metadata } from 'next';
import './globals.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/noto-sans-arabic';
import '@fontsource-variable/noto-sans-hebrew';
import '@fontsource-variable/noto-sans-tamil';
import { AppChrome } from '@/components/app-chrome';

export const metadata: Metadata = {
  metadataBase: new URL('https://poketschool.ai'),
  title: {
    default: 'Poket School — AI-Powered Learning for IGCSE, A Level & Beyond',
    template: '%s · Poket School',
  },
  description:
    'Adaptive AI learning built around how you think. ET AI tutors you one-to-one and turns any topic into lessons, quizzes, videos and audio across academic pathways.',
  applicationName: 'Poket School',
  keywords: ['IGCSE', 'A Level', 'AI tutor', 'online learning', 'Malaysia', 'SPM', 'Poket School'],
  authors: [{ name: 'Poket Media Sdn Bhd' }],
  openGraph: {
    type: 'website',
    siteName: 'Poket School',
    title: 'Poket School — AI-Powered Learning',
    description:
      'Adaptive AI learning built around how you think. ET AI tutors you, and builds your study materials.',
    locale: 'en_MY',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Poket School — AI-Powered Learning',
    description: 'ET AI tutors you, and builds your study materials.',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="font-sans antialiased" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans text-foreground" suppressHydrationWarning>
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}
