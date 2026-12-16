import { notFound } from 'next/navigation';
import '../../../astro-app/src/ui/forge/theme/tokens.css';
import '../../../astro-app/src/ui/forge/theme/forge-components.css';
import { ForgePlayground } from '../../../astro-app/src/ui/forge/playground/ForgePlayground';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Ember Forge — Interactive Design Playground',
  description: 'Isolated interactive design system playground for the Ember Forge UI overhaul.',
};

export default function ForgePlaygroundPage() {
  if (process.env.NODE_ENV === 'production' && process.env.EMBER_ENABLE_PLAYGROUND !== '1') {
    notFound();
  }
  return <ForgePlayground />;
}
