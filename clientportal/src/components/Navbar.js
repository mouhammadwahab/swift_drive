'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import {
  IoLogOut,
  IoMenu,
  IoClose,
  IoSettings,
  IoHome,
  IoCalendarOutline,
  IoImageOutline,
  IoCarSportOutline,
  IoHelpCircleOutline,
  IoPersonOutline,
  IoChatbubbleEllipsesOutline,
} from 'react-icons/io5';
import { useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';

export function Navbar() {
  const router = useRouter();
  const { user, logoutUser } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logoutUser();
    router.push('/login');
  };

  const navItems = [
    { label: 'Dashboard', icon: IoHome, href: '/dashboard' },
    { label: 'Messages', icon: IoChatbubbleEllipsesOutline, href: '/dashboard/messages' },
    { label: 'Bookings', icon: IoCalendarOutline, href: '/bookings' },
    { label: 'Inspections', icon: IoImageOutline, href: '/inspections' },
    { label: 'Browse vehicles', icon: IoCarSportOutline, href: '/vehicles/browse' },
    { label: 'Edit profile', icon: IoPersonOutline, href: '/profile' },
    { label: 'Settings', icon: IoSettings, href: '/settings' },
    { label: 'Help', icon: IoHelpCircleOutline, href: '/help' },
  ];

  return (
    <nav className="bg-white border-b border-slate-200/80 shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center min-w-0 pr-2">
            <BrandLogo href="/dashboard" size="nav" priority />
          </div>

          {/* Desktop Menu */}
          <div className="hidden md:flex items-center space-x-8">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center space-x-1 text-gray-700 hover:text-blue-600 transition"
                >
                  <Icon size={20} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="text-gray-700 font-medium">
              {user?.firstName} {user?.lastName}
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center space-x-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
            >
              <IoLogOut size={20} />
              <span>Logout</span>
            </button>
          </div>

          {/* Mobile Menu Toggle */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="text-gray-700"
            >
              {menuOpen ? <IoClose size={24} /> : <IoMenu size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {menuOpen && (
          <div className="md:hidden pb-4 border-t">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center space-x-2 px-4 py-2 text-gray-700 hover:bg-gray-100"
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon size={20} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="px-4 py-2 text-gray-700 font-medium">
              {user?.firstName} {user?.lastName}
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center space-x-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition mt-2"
            >
              <IoLogOut size={20} />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
