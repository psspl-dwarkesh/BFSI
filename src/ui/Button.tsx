import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'link' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonLookProps {
  /** primary: one per view. danger: only for kill switches and destructive confirms. Default secondary. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon. For an icon-only button, omit children and pass aria-label. */
  icon?: IconName;
  /** Trailing icon (e.g. arrow-right, external). */
  iconEnd?: IconName;
  /** Full width. */
  block?: boolean;
}

export function buttonClass(
  { variant = 'secondary', size = 'md', block, iconOnly }: ButtonLookProps & { iconOnly?: boolean },
  extra?: string,
): string {
  return cx('ui-btn', `ui-btn--${variant}`, `ui-btn--${size}`, block && 'ui-btn--block', iconOnly && 'ui-btn--icon', extra);
}

function hasContent(children: ReactNode): boolean {
  return children !== undefined && children !== null && children !== false && children !== '';
}

function Content({ icon, iconEnd, children, size }: { icon?: IconName; iconEnd?: IconName; children?: ReactNode; size: ButtonSize }) {
  const iconSize = size === 'sm' ? 16 : size === 'lg' ? 20 : 18;
  return (
    <>
      {icon ? <Icon name={icon} size={iconSize} /> : null}
      {hasContent(children) ? <span className="ui-btn__label">{children}</span> : null}
      {iconEnd ? <Icon name={iconEnd} size={iconSize} /> : null}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonLookProps {}

export function Button({ variant, size = 'md', icon, iconEnd, block, className, type = 'button', children, ...rest }: ButtonProps) {
  const iconOnly = !hasContent(children) && Boolean(icon || iconEnd);
  return (
    <button type={type} className={buttonClass({ variant, size, block, iconOnly }, className)} {...rest}>
      <Content icon={icon} iconEnd={iconEnd} size={size}>{children}</Content>
    </button>
  );
}

export interface ButtonLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>, ButtonLookProps {
  href: string;
  /** Opens in a new tab with rel=noopener and an external icon. */
  external?: boolean;
  prefetch?: boolean;
}

/** A link styled as a button. Use for navigation; use Button for actions. */
export function ButtonLink({ href, variant, size = 'md', icon, iconEnd, block, className, external, prefetch, children, ...rest }: ButtonLinkProps) {
  const iconOnly = !hasContent(children) && Boolean(icon || iconEnd);
  const cls = buttonClass({ variant, size, block, iconOnly }, className);
  if (external || /^(https?:|mailto:|tel:)/.test(href)) {
    return (
      <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
        <Content icon={icon} iconEnd={iconEnd ?? (external ? 'external' : undefined)} size={size}>{children}</Content>
      </a>
    );
  }
  return (
    <Link href={href} className={cls} prefetch={prefetch} {...rest}>
      <Content icon={icon} iconEnd={iconEnd} size={size}>{children}</Content>
    </Link>
  );
}
