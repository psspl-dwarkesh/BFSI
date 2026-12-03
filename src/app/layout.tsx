import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Casefile | Lending operations demo',
  description: 'A sample lending case from intake to credit review.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
