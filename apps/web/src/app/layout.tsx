import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Navbar } from '@/components/Navbar';
import { Providers } from '@/components/Providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'LearnPulse — Online Learning & AI Course Recommendations',
  description:
    'Discover personalized courses, track your learning progress, close skill gaps, and master modern engineering skills.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <Providers>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">
              <div className="mx-auto max-w-7xl px-4">
                LearnPulse EdTech Platform &copy; {new Date().getFullYear()} — Powered by Next.js, NestJS, Meilisearch &amp; FastAPI Hybrid Recommender
              </div>
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
