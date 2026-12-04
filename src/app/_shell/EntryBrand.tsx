import Link from 'next/link';
import { BrandMark } from '@/ui';

export function EntryBrand() {
  return (
    <Link href="/" className="entry-brand">
      <BrandMark />
      <span>Abhaya Insurance</span>
    </Link>
  );
}
