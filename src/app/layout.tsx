import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ember Workspace',
  description: 'A local-first workbench for Markdown, architecture, project files, and coding agents.',
  icons: { icon: '/ember.svg' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
