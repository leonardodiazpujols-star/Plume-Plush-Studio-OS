import type { Metadata } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"] });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "Plume & Plush · Studio OS",
  description: "Internal CRM and operations dashboard",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB">
      <body className={`${montserrat.variable} ${playfair.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
