import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Estrategia 8 Días Vencimientos Mensuales (OPEX) | TQQQ & SQQQ',
  description: 'Simulación cuantitativa y Dashboard de trading mensual sobre Nasdaq-100 con TQQQ y SQQQ basado en el ciclo de vencimiento de contratos mensuales.',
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
