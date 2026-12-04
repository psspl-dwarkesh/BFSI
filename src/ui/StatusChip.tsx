import type { ReactNode } from 'react';
import {
  claimStatusTone,
  renewalStatusTone,
  type ClaimStatus,
  type RenewalStatus,
  type StatusTone,
} from '@/server/core/types';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export type { StatusTone };

const TONE_ICON: Record<StatusTone, IconName> = {
  good: 'check-circle',
  warning: 'alert-circle',
  critical: 'alert',
  info: 'info',
  neutral: 'clock',
};

export interface StatusChipProps {
  /** good / warning / critical / info / neutral — from claimStatusTone(), renewalStatusTone() or slaTone(). */
  tone: StatusTone;
  children: ReactNode;
  /** Small leading dot instead of an icon. */
  dot?: boolean;
  /** Leading icon. Defaults to the tone's icon; pass false for text only. */
  icon?: IconName | false;
  size?: 'sm' | 'md';
  title?: string;
  className?: string;
}

/** A state label. Colour is reserved for state and always paired with text (and an icon or dot). */
export function StatusChip({ tone, children, dot, icon, size = 'md', title, className }: StatusChipProps) {
  const iconName = icon === false || dot ? null : (icon ?? TONE_ICON[tone]);
  return (
    <span className={cx('ui-chip', `ui-chip--${tone}`, size === 'sm' && 'ui-chip--sm', className)} title={title}>
      {dot ? <span className="ui-chip__dot" aria-hidden="true" /> : null}
      {iconName ? <Icon name={iconName} size={size === 'sm' ? 14 : 16} /> : null}
      <span>{children}</span>
    </span>
  );
}

export interface ClaimStatusChipProps {
  status: ClaimStatus;
  /** customer: plain wording; investigations are never named (§6.7). staff: operational wording. */
  audience?: 'customer' | 'staff';
  locale?: Locale;
  dot?: boolean;
  size?: 'sm' | 'md';
}

/** Claim status with the right wording for the audience. */
export function ClaimStatusChip({ status, audience = 'customer', locale = 'en', dot, size }: ClaimStatusChipProps) {
  const dict = getDictionary(locale);
  if (audience === 'customer') {
    // Customers see neutral wording: investigation reads as verification, a pending rejection reads as assessment.
    const shown: ClaimStatus =
      status === 'rejection_recommended' ? 'under_assessment' : status;
    const tone: StatusTone = status === 'under_investigation' ? 'info' : claimStatusTone(shown);
    return <StatusChip tone={tone} dot={dot} size={size}>{dict.claimStatus[shown]}</StatusChip>;
  }
  return <StatusChip tone={claimStatusTone(status)} dot={dot} size={size}>{dict.claimStatusStaff[status]}</StatusChip>;
}

export interface RenewalStatusChipProps {
  status: RenewalStatus;
  audience?: 'customer' | 'staff';
  locale?: Locale;
  dot?: boolean;
  size?: 'sm' | 'md';
}

export function RenewalStatusChip({ status, audience = 'customer', locale = 'en', dot, size }: RenewalStatusChipProps) {
  const dict = getDictionary(locale);
  const label = audience === 'customer' ? dict.renewalStatus[status] : dict.renewalStatusStaff[status];
  return <StatusChip tone={renewalStatusTone(status)} dot={dot} size={size}>{label}</StatusChip>;
}
