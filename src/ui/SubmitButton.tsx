'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button, type ButtonProps } from './Button';

export interface SubmitButtonProps extends Omit<ButtonProps, 'type'> {
  /** Label while the form's action is running, e.g. "Saving…". */
  pendingLabel?: ReactNode;
}

/** Submit button that disables itself and swaps its label while the enclosing form's action is pending. */
export function SubmitButton({ pendingLabel, children, disabled, variant = 'primary', ...rest }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button {...rest} type="submit" variant={variant} disabled={disabled || pending} aria-disabled={disabled || pending || undefined}>
      {pending ? (pendingLabel ?? children) : children}
      {pending ? <span className="ui-spinner" aria-hidden="true" /> : null}
    </Button>
  );
}
