import type { Metadata } from 'next';
import AtlasWorkspace from '../atlas/atlas-workspace';

export const metadata: Metadata = {
  title: 'Living Tree · Family Atlas',
  description: 'Explore the connected branches of a fictional family and try an invitation.',
};

export default function LivingTreePage() {
  return <AtlasWorkspace living />;
}
