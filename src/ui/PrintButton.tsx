'use client';

import type { ButtonProps } from './Button';
import { Button } from './Button';

export interface PrintButtonProps extends Omit<ButtonProps, 'onClick' | 'type'> {
  /** Defaults to "Print". */
  label?: string;
}

/** Opens the browser print dialog. Print styles hide navigation and buttons and print black on white. */
export function PrintButton({ label = 'Print', icon = 'print', variant = 'secondary', children, ...rest }: PrintButtonProps) {
  return (
    <Button {...rest} variant={variant} icon={icon} onClick={() => window.print()}>
      {children ?? label}
    </Button>
  );
}
