/** Abhaya Insurance (demo) mark: a shield with an open arc, drawn in brand navy. Decorative; the name sits beside it. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="ui-brandmark" width={`${size / 16}rem`} height={`${size / 16}rem`} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M16 2.5 4.5 6.8v8.4c0 7 4.9 12.5 11.5 14.3 6.6-1.8 11.5-7.3 11.5-14.3V6.8z" className="ui-brandmark__shield" />
      <path d="M10.5 16.5c1.4 2.6 3.3 3.9 5.5 3.9s4.1-1.3 5.5-3.9" className="ui-brandmark__arc" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="11.5" r="2.1" className="ui-brandmark__dot" />
    </svg>
  );
}
