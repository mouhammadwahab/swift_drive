'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  IoCarSportOutline,
  IoChatbubblesOutline,
  IoLogOutOutline,
  IoMenu,
  IoClose,
  IoSpeedometerOutline,
  IoCalendarOutline,
  IoPersonOutline,
} from 'react-icons/io5';
import { spSession } from '@/lib/spSession';
import { BrandLogo } from '@/components/BrandLogo';

export function ShowroomNavbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const user = spSession.getUser();

  const handleLogout = () => {
    spSession.clearSession();
    router.push('/showroom/login');
  };

  const label = user?.companyName || user?.email || 'Showroom';

  const nav = [
    { href: '/showroom/dashboard', label: 'Dashboard', icon: IoSpeedometerOutline },
    { href: '/showroom/bookings', label: 'Bookings', icon: IoCalendarOutline },
    { href: '/showroom/fleet', label: 'Fleet', icon: IoCarSportOutline },
    { href: '/showroom/messages', label: 'Messages', icon: IoChatbubblesOutline },
    { href: '/showroom/profile', label: 'Edit profile', icon: IoPersonOutline },
  ];

  const linkClass =
    'flex items-center gap-2 text-slate-200 hover:text-white transition rounded-lg px-2 py-1.5 md:py-0';
  const activeClass = 'text-white font-semibold underline decoration-sky-400 decoration-2 underline-offset-8';

  return (
    <nav className="bg-slate-900 text-white shadow-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between min-h-16 items-center">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo href="/showroom/dashboard" variant="light" size="compact" />
          <span className="text-slate-400 text-sm font-semibold uppercase tracking-wider hidden sm:inline border-l border-slate-600 pl-3">
            Showroom
          </span>
        </div>
        <div className="hidden md:flex items-center gap-6">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`${linkClass}${pathname === href ? ` ${activeClass}` : ''}`}
            >
              <Icon size={20} />
              {label}
            </Link>
          ))}
          <span className="text-slate-400 text-sm max-w-[200px] truncate">{label}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-sm font-medium"
          >
            <IoLogOutOutline size={18} />
            Logout
          </button>
        </div>
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-2 rounded-lg text-slate-200 hover:bg-slate-800"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <IoClose size={26} /> : <IoMenu size={26} />}
          </button>
        </div>
      </div>
      {menuOpen ? (
        <div className="md:hidden border-t border-slate-700 px-4 py-4 space-y-2">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-2 py-3 border-b border-slate-700/70 last:border-0 ${pathname === href ? 'text-sky-300 font-semibold' : 'text-slate-100'}`}
            >
              <Icon size={22} />
              {label}
            </Link>
          ))}
          <p className="text-slate-500 text-xs pt-2 truncate">{label}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full mt-3 flex justify-center items-center gap-2 py-3 rounded-lg bg-rose-600 hover:bg-rose-700 font-medium"
          >
            <IoLogOutOutline size={20} />
            Logout
          </button>
        </div>
      ) : null}
    </nav>
  );
}
