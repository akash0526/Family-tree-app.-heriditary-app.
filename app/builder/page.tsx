import Link from 'next/link';
import FamilyWorkspace from '../family-workspace';

export default function BuilderPage() {
  return <><div className="builder-return"><Link href="/">← Back to Family Atlas</Link></div><FamilyWorkspace /></>;
}
