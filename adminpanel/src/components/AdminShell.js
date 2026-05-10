'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import styles from './AdminShell.module.css';
import { BrandLogo } from '@/components/BrandLogo';

const navItems = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/bookings', label: 'Bookings' },
  { href: '/requests', label: 'Requests' },
  { href: '/showrooms', label: 'Showrooms' },
  { href: '/vehicles/my-vehicles', label: 'All vehicles' },
  { href: '/profile', label: 'Profile' },
];

export function AdminShell({ title, subtitle, activePath = '', children, actions }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('authToken');
      sessionStorage.removeItem('user');
    }
    router.replace('/auth/login');
  };

  return (
    <div className={styles.shell}>
      <button
        type="button"
        className={styles.overlay}
        aria-label="Close navigation"
        tabIndex={mobileNavOpen ? 0 : -1}
        onClick={() => setMobileNavOpen(false)}
        data-visible={mobileNavOpen ? 'true' : 'false'}
      />

      <aside
        id="admin-sidebar"
        className={styles.sidebar}
        data-open={mobileNavOpen ? 'true' : 'false'}
      >
        <div className={styles.sidebarInner}>
          <div className={styles.brandBlock}>
            <BrandLogo variant="light" size="sidebar" />
            <div className={styles.brandSub}>Admin Panel</div>
          </div>

          <nav className={styles.nav}>
            {navItems.map((item) => (
              <button
                key={item.href}
                type="button"
                className={`${styles.navItem} ${activePath === item.href ? styles.navItemActive : ''}`}
                onClick={() => {
                  router.push(item.href);
                  setMobileNavOpen(false);
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button type="button" className={styles.logoutButton} onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      <div className={styles.mainColumn}>
        <header className={styles.mobileTopbar}>
          <button
            type="button"
            className={styles.menuButton}
            aria-expanded={mobileNavOpen}
            aria-controls="admin-sidebar"
            onClick={() => setMobileNavOpen((o) => !o)}
          >
            <span className={styles.menuIcon} aria-hidden />
            <span className={styles.srOnly}>Menu</span>
          </button>
          <div className={styles.mobileBrand}>
            <BrandLogo variant="light" size="compact" />
            <span className={styles.mobileBrandSub}>Admin</span>
          </div>
        </header>

        <main className={styles.main}>
          <header className={styles.header}>
            <div>
              <h1 className={styles.title}>{title}</h1>
              {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
            </div>

            <div className={styles.actions}>{actions}</div>
          </header>

          {children}
        </main>
      </div>
    </div>
  );
}
