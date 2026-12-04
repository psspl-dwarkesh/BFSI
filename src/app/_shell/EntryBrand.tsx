import Link from 'next/link';
import { BrandMark } from '@/ui';

export function EntryBrand({ demoLabel }: { demoLabel: string }) {
  return (
    <Link href="/" className="entry-brand">
      <BrandMark />
      <span>Abhaya Insurance <small>{demoLabel}</small></span>
    </Link>
  );
}
