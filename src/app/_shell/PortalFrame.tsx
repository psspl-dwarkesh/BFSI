// The frame every portal layout renders: the shared shell, the demo strip with the persona switcher and the demo
// clock, language and theme controls, sign-out, and the compliance footer on customer pages.
import type { ReactNode } from 'react';
import './frame.css';
import './page.css';
import { PortalShell, DemoBar, ComplianceFooter, LanguageSwitch, ThemeToggle, type ShellNavSection } from '@/ui';
import { getLocale, getTheme } from '@/i18n';
import { ROLE_LABELS, type Portal, type UserActor } from '@/server/core/types';
import { demoState } from '@/server/portal';
import { switchPersona, signOut } from '@/server/actions/auth';

const BRAND: Record<Portal, { name: string; tagline: string; href: string }> = {
  customer: { name: 'Abhaya Insurance', tagline: 'Demo · synthetic data', href: '/c' },
  partner: { name: 'Abhaya Partner Hub', tagline: 'Demo · synthetic data', href: '/p' },
  ops: { name: 'Abhaya Operations', tagline: 'Demo · synthetic data', href: '/ops' },
  admin: { name: 'Abhaya Control Console', tagline: 'Demo · synthetic data', href: '/admin' },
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
  const personaSlot = demo.enabled ? (
    <form action={switchPersona} className="ui-demobar__persona">
      <label htmlFor="persona-switch" className="visually-hidden">Switch demo persona</label>
      <select id="persona-switch" name="userId" defaultValue={actor.id} className="ui-demobar__select">
        {(['customer', 'partner', 'ops', 'admin'] as const).map((p) => (
          <optgroup key={p} label={PORTAL_LABEL[p]}>
            {demo.personas.filter((x) => x.portal === p).map((x) => (
              <option key={x.id} value={x.id}>{x.name} — {x.roleLabel}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <button type="submit" className="ui-btn ui-btn--secondary ui-btn--sm">Switch</button>
    </form>
  ) : null;

  return (
    <PortalShell
      portal={portal}
      brand={BRAND[portal]}
      user={{ name: actor.name, roleLabel: roleLabel(actor), persona: actor.persona ?? undefined }}
      sections={sections}
      locale={locale}
      topbarSlot={topbarSlot}
      banner={<DemoBar locale={locale} clockOffsetMs={demo.clockOffsetMs} personaSlot={personaSlot} />}
      userSlot={
        <>
          <LanguageSwitch current={locale} />
          <ThemeToggle initial={theme} locale={locale} />
          <form action={signOut}>
            <button type="submit" className="ui-btn ui-btn--ghost ui-btn--sm">{locale === 'hi' ? 'साइन आउट' : 'Sign out'}</button>
          </form>
        </>
      }
      footer={portal === 'customer' ? <ComplianceFooter locale={locale} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
