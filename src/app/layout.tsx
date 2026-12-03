import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "GSA Oficina Técnica", description: "Asistente de inspección ITE" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
