import type { ReactNode } from "react";
import "./globals.css";

// The real <html> lives in [locale]/layout.tsx so we can set lang + dir per locale.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
