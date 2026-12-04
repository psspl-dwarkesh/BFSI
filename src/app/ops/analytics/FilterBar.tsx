// Link-based segmented filters for the analytics views. Each option is a URL (back, forward and deep links work);
// the active option carries aria-current. Used on /ops/analytics and /ops/renewals.
import Link from 'next/link';

export type FilterOption = { key: string; label: string; href: string };

export function FilterGroup({ label, options, current }: { label: string; options: FilterOption[]; current: string }) {
  return (
    <nav className="an-filter" aria-label={label}>
      <span className="an-filter__label" aria-hidden="true">{label}</span>
      <ul className="an-seg" role="list">
        {options.map((o) => (
          <li key={o.key}>
            <Link href={o.href} className="an-seg__link" aria-current={o.key === current ? 'page' : undefined} scroll={false} prefetch={false}>
              {o.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
