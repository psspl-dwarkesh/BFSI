// The frame every portal layout renders: the shared shell, the user switcher (when personas are enabled), a clock
// chip while the clock runs offset, language and theme controls, sign-out, and the compliance footer on customer pages.
import type { ReactNode } from 'react';
import './frame.css';
import './page.css';
import { PortalShell, ComplianceFooter, LanguageSwitch, ThemeToggle, Icon, type ShellNavSection } from '@/ui';
import { getLocale, getTheme } from '@/i18n';
import { formatDuration } from '@/i18n/shared';
import { ROLE_LABELS, type Portal, type UserActor } from '@/server/core/types';
import { demoState } from '@/server/portal';
import { switchPersona, signOut } from '@/server/actions/auth';

const BRAND: Record<Portal, { name: string; tagline: string; href: string }> = {
  customer: { name: 'Abhaya Insurance', tagline: 'Health and motor cover', href: '/c' },
  partner: { name: 'Abhaya Partner Hub', tagline: 'Hospitals, garages and agents', href: '/p' },
  ops: { name: 'Abhaya Operations', tagline: 'Claims and renewals', href: '/ops' },
  admin: { name: 'Abhaya Control Console', tagline: 'Rules, access and audit', href: '/admin' },
};

const PORTAL_LABEL: Record<Portal, string> = { customer: 'Customer', partner: 'Partner', ops: 'Operations', admin: 'Admin' };

export function roleLabel(actor: UserActor): string {
  const first = actor.roles[0];
  const label = first ? ROLE_LABELS[first] : 'Signed in';
  return actor.partnerName ? `${label} · ${actor.partnerName}` : label;
}

export async function PortalFrame({ portal, actor, sections, topbarSlot, children }: {
  portal: Portal; actor: UserActor; sections: ShellNavSection[]; topbarSlot?: ReactNode; children: ReactNode;
}) {
  const [locale, theme, demo] = await Promise.all([getLocale(), getTheme(), demoState()]);
  const hi = locale === 'hi';
  const personaSlot = demo.enabled ? (
    <form action={switchPersona} className="ui-switch-user">
      <label htmlFor="persona-switch" className="visually-hidden">{hi ? 'उपयोगकर्ता बदलें' : 'Switch user'}</label>
      <select id="persona-switch" name="userId" defaultValue={actor.id} className="ui-switch-user__select">
        {(['customer', 'partner', 'ops', 'admin'] as const).map((p) => (
          <optgroup key={p} label={PORTAL_LABEL[p]}>
            {demo.personas.filter((x) => x.portal === p).map((x) => (
              <option key={x.id} value={x.id}>{x.name} · {x.roleLabel}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <button type="submit" className="ui-btn ui-btn--secondary ui-btn--sm">{hi ? 'बदलें' : 'Switch'}</button>
    </form>
  ) : null;
  const clockSlot = demo.clockOffsetMs ? (
    <span className="ui-clock-chip" title={hi ? 'सिस्टम घड़ी आगे चल रही है' : 'The system clock is running offset'}>
      <Icon name="clock" size={14} />
      {hi ? 'घड़ी' : 'Clock'} {demo.clockOffsetMs > 0 ? '+' : '−'}{formatDuration(Math.abs(demo.clockOffsetMs), locale)}
    </span>
  ) : null;

  return (
    <PortalShell
      portal={portal}
      brand={BRAND[portal]}
      user={{ name: actor.name, roleLabel: roleLabel(actor) }}
      sections={sections}
      locale={locale}
      topbarSlot={clockSlot || topbarSlot ? <>{clockSlot}{topbarSlot}</> : undefined}
      userSlot={
        <>
          {personaSlot}
          <LanguageSwitch current={locale} />
          <ThemeToggle initial={theme} locale={locale} />
          <form action={signOut}>
            <button type="submit" className="ui-btn ui-btn--ghost ui-btn--sm">{hi ? 'साइन आउट' : 'Sign out'}</button>
          </form>
        </>
      }
      footer={portal === 'customer' ? <ComplianceFooter locale={locale} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
