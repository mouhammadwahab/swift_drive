'use client';

import { useRouter } from 'next/navigation';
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
      <aside className={styles.sidebar}>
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
              onClick={() => router.push(item.href)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button type="button" className={styles.logoutButton} onClick={handleLogout}>
          Logout
        </button>
      </aside>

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
  );
}