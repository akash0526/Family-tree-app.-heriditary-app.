import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Family Atlas',
  description: 'Explore family trees and trace the connections between people.'
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
