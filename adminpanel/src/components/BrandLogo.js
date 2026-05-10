'use client';

import Image from 'next/image';

const DIMENSIONS = {
  sidebar: { width: 160, height: 36 },
  auth: { width: 188, height: 42 },
  compact: { width: 132, height: 30 },
};

/**
 * @param {'default' | 'light'} variant — light wordmark for dark sidebar
 * @param {'sidebar' | 'auth' | 'compact'} size
 */
export function BrandLogo({
  variant = 'default',
  size = 'sidebar',
  className = '',
  priority = false,
}) {
  const src = variant === 'light' ? '/brand/logo-light.svg' : '/brand/logo.svg';
  const dim = DIMENSIONS[size] || DIMENSIONS.sidebar;

  return (
    <Image
      src={src}
      alt="SwiftDrive"
      width={dim.width}
      height={dim.height}
      className={`h-auto w-auto max-w-full ${className}`}
      priority={priority}
      unoptimized
    />
  );
}
