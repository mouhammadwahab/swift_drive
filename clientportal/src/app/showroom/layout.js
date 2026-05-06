'use client';

import { usePathname } from 'next/navigation';
import { ShowroomNavbar } from '@/components/ShowroomNavbar';

const AUTH_ONLY = ['/showroom/login', '/showroom/register'];

export default function ShowroomLayout({ children }) {
  const pathname = usePathname();
  const hideNav = AUTH_ONLY.includes(pathname);

  if (hideNav) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <ShowroomNavbar />
      {children}
    </div>
  );
}
