'use client';

import Image from 'next/image';
import Link from 'next/link';

/** Square asset: assets/app_logo.png → public/brand/app_logo.png */
const LOGO_SRC = '/brand/app_logo.png';

const DIMENSIONS = {
  nav: { width: 44, height: 44 },
  auth: { width: 160, height: 160 },
  compact: { width: 36, height: 36 },
};

/**
 * @param {'default' | 'light'} variant — reserved for layout context (same mark on light/dark chrome)
 * @param {'nav' | 'auth' | 'compact'} size
 */
export function BrandLogo({
  variant = 'default',
  size = 'nav',
  href,
  className = '',
  priority = false,
}) {
  const dim = DIMENSIONS[size] || DIMENSIONS.nav;
  const frameClass =
    variant === 'default'
      ? 'rounded-lg ring-1 ring-slate-200/80 shadow-sm'
      : 'rounded-lg ring-1 ring-white/15';

  const img = (
    <Image
      src={LOGO_SRC}
      alt="SWIFT Drive"
      width={dim.width}
      height={dim.height}
      className={`h-auto w-auto max-w-full object-contain ${frameClass} ${className}`}
      priority={priority}
    />
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md">
        {img}
      </Link>
    );
  }

  return <span className="inline-flex items-center shrink-0">{img}</span>;
}
