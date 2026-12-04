import type { ReactNode } from 'react';
import { Icon } from '@/features/site/icons';
import styles from '../workspace.module.css';

export function PageHeader({
  eyebrow,
  icon,
  title,
  subtitle,
  right,
}: {
  eyebrow?: ReactNode;
  icon?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className={styles.heading}>
      <div>
        {eyebrow && (
          <p className={styles.context}>
            {icon && <Icon name={icon} size={13} />}
            {eyebrow}
          </p>
        )}
        <h1>{title}</h1>
        {subtitle && <p className={styles.muted}>{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}
