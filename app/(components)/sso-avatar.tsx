import type { AvatarType } from '@gati/auth';
import { UserCircleIcon } from '@heroicons/react/24/outline';
import Image from 'next/image';
import React, { type JSX } from 'react';
import { classNames, proxy } from '../utils';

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
      ? 'h-24 w-24 rounded-lg text-5xl'
      : 'h-8 w-8 rounded-full text-lg';

  if (avatarType === 'emoji' && avatarValue) {
    return (
      <span
        aria-hidden="true"
        className={classNames(
          'flex flex-none select-none items-center justify-center bg-gray-800',
          sizeClasses,
          className || ''
        )}
      >
        {avatarValue}
      </span>
    );
  }

  if (avatarUrl) {
    const px = size === 'lg' ? 128 : 64;
    return (
      <Image
        width={px}
        height={px}
        quality={75}
        src={proxy(avatarUrl)}
        alt={alt}
        className={classNames(
          'flex-none bg-gray-800 object-cover',
          sizeClasses,
          className || ''
        )}
      />
    );
  }

  return (
    <UserCircleIcon
      className={classNames(
        'flex-none bg-gray-800 text-gray-400',
        sizeClasses,
        className || ''
      )}
    />
  );
}
