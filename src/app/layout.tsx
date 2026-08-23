import type { Metadata } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";

/// Mesma fonte do site da VOULT (voult/src/lib/fonts.ts).
const displayFont = Inter_Tight({
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  display: "swap",
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "VOULT Leads",
  description: "Encontrar, diagnosticar e abordar negócios locais.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${displayFont.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
