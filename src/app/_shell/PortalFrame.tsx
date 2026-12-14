// The frame every portal layout renders. The top bar is the same in all four portals: brand and portal on the
// left; the role switcher, language switch and profile menu on the right. The profile popup holds the account
// details, the theme toggle and sign-out. Customer pages also get the compliance footer.
import type { ReactNode } from 'react';
import './frame.css';
import './page.css';
import { PortalShell, ComplianceFooter, LanguageSwitch, ThemeToggle, Icon, HeaderPopover, PopoverSubmit, WalkthroughPlayer, type ShellNavSection } from '@/ui';
import { getLocale, getTheme } from '@/i18n';
import { formatDuration, type Locale } from '@/i18n/shared';
import { ROLE_LABELS, type Portal, type Role, type UserActor } from '@/server/core/types';
import { demoState } from '@/server/portal';
import { signOut, switchPersona } from '@/server/actions/auth';
import { QUICK_ROLES } from '@/server/auth/quick-roles';

const BRAND: Record<Portal, { name: string; tagline: string; href: string }> = {
  customer: { name: 'Abhaya Insurance', tagline: 'Health and motor cover', href: '/c' },
  partner: { name: 'Abhaya Partner Hub', tagline: 'Hospitals, garages and agents', href: '/p' },
  ops: { name: 'Abhaya Operations', tagline: 'Claims and renewals', href: '/ops' },
  admin: { name: 'Abhaya Control Console', tagline: 'Rules, access and audit', href: '/admin' },
};

const PORTAL_LABEL: Record<Portal, { en: string; hi: string }> = {
  customer: { en: 'Customers', hi: 'ग्राहक' },
  partner: { en: 'Partners', hi: 'पार्टनर' },
  ops: { en: 'Operations', hi: 'ऑपरेशंस' },
  admin: { en: 'Admin', hi: 'एडमिन' },
};

const TONES = ['teal', 'blue', 'violet', 'amber', 'slate', 'green'] as const;

// Customer pages read in Hindi too, so the customer roles have Hindi names. Staff and partner roles stay in English.
const ROLE_LABELS_HI: Partial<Record<Role, string>> = {
  policyholder: 'पॉलिसीधारक', member_delegate: 'परिवार के प्रतिनिधि', nominee: 'नॉमिनी', corporate_hr: 'कॉर्पोरेट HR एडमिन',
};

function nameOfRole(role: Role, locale: Locale): string {
  return (locale === 'hi' && ROLE_LABELS_HI[role]) || ROLE_LABELS[role];
}

export function roleLabel(actor: UserActor, locale: Locale = 'en'): string {
  const first = actor.roles[0];
  const label = first ? nameOfRole(first, locale) : (locale === 'hi' ? 'साइन इन' : 'Signed in');
  return actor.partnerName ? `${label} · ${actor.partnerName}` : label;
}

function initials(name: string): string {
  const parts = name.replace(/^Dr\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export async function PortalFrame({ portal, actor, sections, topbarSlot, children }: {
  portal: Portal; actor: UserActor; sections: ShellNavSection[]; topbarSlot?: ReactNode; children: ReactNode;
}) {
  const [locale, theme, demo] = await Promise.all([getLocale(), getTheme(), demoState()]);
  const hi = locale === 'hi';
  const first = actor.roles[0];
  const role = first ? nameOfRole(first, locale) : (hi ? 'साइन इन' : 'Signed in');

  // The switcher offers the same five people as the sign-in cards, in the same order.
  const quickPeople = QUICK_ROLES.flatMap((key) => demo.personas.filter((x) => x.persona === key));
  // Everyone else (finance, the review committee, garages, surveyors, agents...) below, by portal, so every step of a
  // claim or renewal can be shown by the person who does it.
  const portalOrder = ['customer', 'partner', 'ops', 'admin'];
  const otherPeople = demo.personas
    .filter((x) => !quickPeople.some((q) => q.id === x.id))
    .sort((a, b) => portalOrder.indexOf(a.portal) - portalOrder.indexOf(b.portal) || a.name.localeCompare(b.name));
  const personRow = (x: (typeof quickPeople)[number], i: number) => (
    <li key={x.id}>
      <form action={switchPersona}>
        <input type="hidden" name="userId" value={x.id} />
        <PopoverSubmit className="ui-roles__item" current={x.id === actor.id}>
          <span className="ui-roles__avatar" data-tone={TONES[i % TONES.length]} aria-hidden="true">{initials(x.name)}</span>
          <span className="ui-roles__text"><b>{x.name}</b><small>{x.roleLabel}</small></span>
          <span className="ui-roles__portal">{PORTAL_LABEL[x.portal][locale]}</span>
        </PopoverSubmit>
      </form>
    </li>
  );
  const roleSwitcher = demo.enabled && quickPeople.length > 1 ? (
    <HeaderPopover
      label={hi ? 'भूमिका बदलें' : 'Switch role'}
      triggerClassName="ui-headbtn"
      panelClassName="ui-roles"
      trigger={<><Icon name="users" size={16} /><span className="ui-headbtn__text">{hi ? 'भूमिका बदलें' : 'Switch role'}</span><Icon name="chevron-down" size={14} /></>}
    >
      <p className="ui-roles__title">{hi ? 'किसी दूसरी भूमिका से देखें' : 'View the portal as another role'}</p>
      <ul className="ui-roles__list">{quickPeople.map(personRow)}</ul>
      {otherPeople.length ? (
        <>
          <p className="ui-roles__title ui-roles__title--more">{hi ? 'सभी भूमिकाएँ' : 'Every other role'}</p>
          <ul className="ui-roles__list">{otherPeople.map((x, i) => personRow(x, i + quickPeople.length))}</ul>
        </>
      ) : null}
    </HeaderPopover>
  ) : null;

  const profileMenu = (
    <HeaderPopover
      label={hi ? `${actor.name}, खाता मेन्यू` : `${actor.name}, account menu`}
      triggerClassName="ui-profile-trigger"
      panelClassName="ui-profile"
      trigger={
        <>
          <span className="ui-avatar" aria-hidden="true">{initials(actor.name)}</span>
          <span className="ui-profile-trigger__text">
            <span className="ui-profile-trigger__name">{actor.name}</span>
            <span className="ui-profile-trigger__role">{role}</span>
          </span>
          <Icon name="chevron-down" size={14} />
        </>
      }
    >
      <div className="ui-profile__head">
        <span className="ui-avatar ui-avatar--lg" aria-hidden="true">{initials(actor.name)}</span>
        <span className="ui-profile__who">
          <b>{actor.name}</b>
          <span>{roleLabel(actor, locale)}</span>
        </span>
      </div>
      <dl className="ui-profile__facts">
        <div><dt>{hi ? 'ईमेल' : 'Email'}</dt><dd>{actor.email}</dd></div>
        <div><dt>{hi ? 'पोर्टल' : 'Portal'}</dt><dd>{PORTAL_LABEL[portal][locale]}</dd></div>
        {actor.roles.length > 1 ? (
          <div><dt>{hi ? 'भूमिकाएँ' : 'Roles'}</dt><dd>{actor.roles.map((r) => nameOfRole(r, locale)).join(', ')}</dd></div>
        ) : null}
      </dl>
      <div className="ui-profile__row">
        <span>{hi ? 'थीम' : 'Theme'}</span>
        <ThemeToggle initial={theme} locale={locale} showLabel />
      </div>
      <form action={signOut} className="ui-profile__signout">
        <PopoverSubmit className="ui-btn ui-btn--secondary ui-btn--block">
          <Icon name="logout" size={16} />{hi ? 'साइन आउट' : 'Sign out'}
        </PopoverSubmit>
      </form>
    </HeaderPopover>
  );

  const clockSlot = demo.clockOffsetMs ? (
    <span className="ui-clock-chip" title={hi ? 'सिस्टम घड़ी आगे चल रही है' : 'The system clock is running offset'}>
      <Icon name="clock" size={14} />
      {hi ? 'घड़ी' : 'Clock'} {demo.clockOffsetMs > 0 ? '+' : '−'}{formatDuration(Math.abs(demo.clockOffsetMs), locale)}
    </span>
  ) : null;

  // The walkthrough player sits beside the shell (not inside <main>, whose container query would trap its fixed
  // position). Each portal layout renders this frame, so the player stays mounted while the viewer moves between pages.
  return (
    <>
      <PortalShell
        portal={portal}
        brand={BRAND[portal]}
        user={{ name: actor.name, roleLabel: roleLabel(actor, locale) }}
        sections={sections}
        locale={locale}
        topbarSlot={clockSlot || topbarSlot ? <>{clockSlot}{topbarSlot}</> : undefined}
        userSlot={<>{roleSwitcher}<LanguageSwitch current={locale} /></>}
        profileMenu={profileMenu}
        footer={portal === 'customer' ? <ComplianceFooter locale={locale} /> : undefined}
      >
        {children}
      </PortalShell>
      <WalkthroughPlayer portal={portal} locale={locale} />
    </>
  );
}
