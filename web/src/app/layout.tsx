import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MEDNEXUS — Institutional Healthcare Supply Intelligence",
  description:
    "Institutional healthcare supply-chain intelligence platform for shortage forecasting, batch expiry monitoring, donor redistribution, and procurement planning.",
};

export const viewport: Viewport = {
  themeColor: "#F5F7F6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[var(--mnx-canvas)] text-[var(--mnx-text-primary)] font-sans overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
