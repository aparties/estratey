import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OPEX·8 | Estrategia Cuantitativa TQQQ & SQQQ',
  description: 'Sistema algorítmico y dashboard de especulación a 8 días de vencimientos mensuales sobre Nasdaq-100 con TQQQ y SQQQ.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icon.svg', type: 'image/svg+xml' }
    ],
    apple: '/icon.svg',
  }
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className="dark">
      <body className="bg-slate-950 text-slate-100 min-h-screen antialiased selection:bg-emerald-500 selection:text-white">
        {children}
      </body>
    </html>
  );
}
