'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Fades its children up when they scroll into view. Visible straight away without IntersectionObserver
 *  or with reduced motion (the CSS drops the transition). */
export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no observer: show at once rather than stay hidden
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -48px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`landing-reveal ${shown ? 'is-shown' : ''} ${className}`.trim()}>
      {children}
    </div>
  );
}
