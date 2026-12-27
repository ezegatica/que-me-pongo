import type { AvatarType } from '@gati/auth';
import { UserCircle2 } from 'lucide-react';
import Image from 'next/image';
import React, { type JSX } from 'react';
import { proxy } from '../utils';
import { cn } from '@/lib/utils';

interface SsoAvatarProps {
  avatarType?: AvatarType | null;
  avatarValue?: string | null;
  avatarUrl?: string | null;
  alt?: string;
  size?: 'sm' | 'lg';
  className?: string;
}

export default function SsoAvatar({
  avatarType,
  avatarValue,
  avatarUrl,
  alt = '',
  size = 'sm',
  className
}: SsoAvatarProps): JSX.Element {
  const sizeClasses =
    size === 'lg'
      ? 'h-20 w-20 rounded-xl text-4xl'
      : 'h-8 w-8 rounded-full text-base';

  if (avatarType === 'emoji' && avatarValue) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'flex flex-none select-none items-center justify-center bg-secondary',
          sizeClasses,
          className
        )}
      >
        {avatarValue}
      </span>
    );
  }

  if (avatarUrl) {
    const proxiedSrc = proxy(avatarUrl);
    if (proxiedSrc) {
      const px = size === 'lg' ? 128 : 64;
      return (
        <Image
          width={px}
          height={px}
          quality={75}
          src={proxiedSrc}
          alt={alt}
          className={cn(
            'flex-none bg-secondary object-cover',
            sizeClasses,
            className
          )}
        />
      );
    }
  }

  return (
    <UserCircle2
      className={cn(
        'flex-none bg-secondary p-1 text-muted-foreground',
        sizeClasses,
        className
      )}
    />
  );
}
