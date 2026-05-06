import './globals.css';

export const metadata = {
  title: 'SwiftDrive Admin Panel',
  description: 'Manage requests and approvals',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
