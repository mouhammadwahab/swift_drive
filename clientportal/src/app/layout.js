import "./globals.css";
import { RootLayoutContent } from './RootLayoutClient';

export const metadata = {
  title: 'SwiftDrive Client Portal',
  description: 'Book vehicles with SwiftDrive',
  icons: {
    icon: '/brand/app_logo.png',
    apple: '/brand/app_logo.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <RootLayoutContent>
      {children}
    </RootLayoutContent>
  );
}
