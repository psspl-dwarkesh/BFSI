'use client';
import { useEffect } from 'react';

/**
 * Customer pages stream in behind a loading screen, so the browser's own jump to `#id` runs before the section exists.
 * Rendered inside the section, this repeats the jump once the section is on the page. It does nothing without the hash.
 */
export function JumpToHash({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash !== `#${id}`) return;
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [id]);
  return null;
}
