import './globals.css';
import { Geist } from 'next/font/google';
import { AdminRootLayoutContent } from './RootLayoutClient';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

export const metadata = {
  title: 'SwiftDrive Admin Panel',
  description: 'Manage requests and approvals',
};

export default function RootLayout({ children }) {
  return (
    <AdminRootLayoutContent fontVariable={geistSans.variable}>
      {children}
    </AdminRootLayoutContent>
  );
}
