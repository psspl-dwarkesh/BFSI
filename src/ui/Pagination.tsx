import Link from 'next/link';
import { formatInteger, getDictionary, interpolate, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  /** Path without query, e.g. '/ops/queue'. */
  basePath: string;
  /** Other query params to keep (filters, sort). */
  query?: Record<string, string | undefined>;
  /** Query param name. Default 'page'. */
  param?: string;
  locale?: Locale;
}

function pageList(page: number, count: number): Array<number | 'gap'> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const pages = new Set([1, count, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const out: Array<number | 'gap'> = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

/** Link-based pagination that preserves filters. */
export function Pagination({ page, pageCount, basePath, query, param = 'page', locale = 'en' }: PaginationProps) {
  if (pageCount <= 1) return null;
  const dict = getDictionary(locale).pagination;
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== '' && k !== param) params.set(k, v);
    if (p > 1) params.set(param, String(p));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <nav className="ui-pagination" aria-label={dict.label}>
      <p className="ui-pagination__status">{interpolate(dict.pageOf, { page: formatInteger(page, locale), total: formatInteger(pageCount, locale) })}</p>
      <ul>
        <li>
          {page > 1 ? (
            <Link href={href(page - 1)} className="ui-pagination__step" aria-label={dict.previous}>
              <Icon name="chevron-left" size={16} />
            </Link>
          ) : (
            <span className="ui-pagination__step" aria-disabled="true"><Icon name="chevron-left" size={16} /></span>
          )}
        </li>
        {pageList(page, pageCount).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} className="ui-pagination__gap" aria-hidden="true">…</li>
          ) : (
            <li key={p}>
              <Link
                href={href(p)}
                className="ui-pagination__page"
                aria-current={p === page ? 'page' : undefined}
                aria-label={interpolate(dict.page, { page: formatInteger(p, locale) })}
              >
                {formatInteger(p, locale)}
              </Link>
            </li>
          ),
        )}
        <li>
          {page < pageCount ? (
            <Link href={href(page + 1)} className="ui-pagination__step" aria-label={dict.next}>
              <Icon name="chevron-right" size={16} />
            </Link>
          ) : (
            <span className="ui-pagination__step" aria-disabled="true"><Icon name="chevron-right" size={16} /></span>
          )}
        </li>
      </ul>
    </nav>
  );
}
