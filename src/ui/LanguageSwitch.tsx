'use client';

import { useFormStatus } from 'react-dom';
import { setLocaleAction } from '@/i18n/actions';
import { LOCALE_NAMES, LOCALES, getDictionary, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { cx } from './cx';

function Options({ current }: { current: Locale }) {
  const { pending } = useFormStatus();
  return (
    <>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="submit"
          name="lang"
          value={l}
          lang={l}
          aria-pressed={l === current}
          disabled={pending}
          className={cx('ui-lang__option', l === current && 'ui-lang__option--active')}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </>
  );
}

export interface LanguageSwitchProps {
  /** The current locale (from getLocale()). */
  current: Locale;
  className?: string;
}

/**
 * English / हिन्दी switch. Posts to a Server Action that sets the `lang` cookie; the route re-renders in the new
 * language (dates and numerals included). Works without JavaScript.
 */
export function LanguageSwitch({ current, className }: LanguageSwitchProps) {
  const dict = getDictionary(current).shell;
  return (
    <form action={setLocaleAction} className={cx('ui-lang', className)}>
      <Icon name="globe" size={16} className="ui-lang__icon" />
      <fieldset className="ui-lang__group">
        <legend className="visually-hidden">{dict.language}</legend>
        <Options current={current} />
      </fieldset>
    </form>
  );
}
