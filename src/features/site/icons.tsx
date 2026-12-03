/* One inline line-icon component. 24px grid, currentColor, round caps. No icon library. */

const PATHS: Record<string, string> = {
  arrow: 'M4 12h14M12 5l7 7-7 7',
  arrowRight: 'M5 12h12M11 6l6 6-6 6',
  check: 'M5 12.5l4 4 10-10.5',
  file: 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z M14 3v5h5',
  shield: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Z',
  scale: 'M12 4v16M7 20h10M6 7h12M6 7l-3 6a3 3 0 0 0 6 0L6 7Zm12 0l-3 6a3 3 0 0 0 6 0l-3-6Z',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  users: 'M16 19v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM22 19v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 16 11',
  layers: 'M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17l9 5 9-5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 21l-4-4',
  stamp: 'M4 21h16M8 17h8l-1-4a4 4 0 1 0-6 0l-1 4Z',
  route: 'M6 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 11v2a3 3 0 0 1-3 3H9a3 3 0 0 0-3 3',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9Z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  chart: 'M4 4v16h16M8 16v-5M13 16V8M18 16v-9',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5',
  switch: 'M4 8h13l-3-3M20 16H7l3 3',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  plus: 'M12 5v14M5 12h14',
  chevronRight: 'M9 18l6-6-6-6',
  chevronDown: 'M6 9l6 6 6-6',
  alertCircle: 'M12 8v4M12 16h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  trendUp: 'M22 7l-9 9-4-4-6 6M17 7h5v5',
  trendDown: 'M22 17l-9-9-4 4-6-6M17 17h5v-5',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  grid: 'M3 3h8v8H3V3Zm0 10h8v8H3v-8Zm10-10h8v8h-8V3Zm0 10h8v8h-8v-8Z',
};

export function Icon({ name, size = 20, className, strokeWidth = 1.6, style }: { name: keyof typeof PATHS | string; size?: number; className?: string; strokeWidth?: number; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name] ?? PATHS.arrow} />
    </svg>
  );
}

// Back-compat helpers
export function ArrowIcon({ className }: { className?: string }) { return <Icon name="arrowRight" size={18} className={className} />; }
export function CheckIcon({ className }: { className?: string }) { return <Icon name="check" size={20} className={className} />; }
