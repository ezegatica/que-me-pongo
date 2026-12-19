'use client';

import { Loader2 } from 'lucide-react';
import React, { type JSX } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';

export default function FormButton({
  children,
  variant = 'primary',
  type = 'submit',
  disabled = false,
  className = ''
}: {
  children: React.ReactNode;
  variant?: 'primary' | 'danger' | 'secondary';
  type?: 'submit' | 'button' | 'reset';
  disabled?: boolean;
  className?: string;
}): JSX.Element {
  const { pending } = useFormStatus();
  const mappedVariant =
    variant === 'danger'
      ? 'destructive'
      : variant === 'secondary'
      ? 'secondary'
      : 'default';

  return (
    <Button
      type={type}
      variant={mappedVariant}
      disabled={disabled || pending}
      className={className}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </Button>
  );
}
