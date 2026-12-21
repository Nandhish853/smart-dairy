import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/AuthContext';
import { CartProvider } from '@/components/CartContext';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'Smart Dairy — Fresh Farm-to-Home Marketplace | Kuppam',
  description:
    'Connecting local dairy and agricultural farmers in Kuppam directly with households and businesses.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <AuthProvider>
          <CartProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-[var(--sd-border)] bg-white py-6 text-center text-xs text-[var(--sd-muted)]">
              Smart Dairy • Kuppam, Andhra Pradesh • Built with ₹0 MVP Architecture
            </footer>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
