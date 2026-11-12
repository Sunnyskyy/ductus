import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ductus — MŌRE",
  description: "Rácsra épülő betűtervező, beépített AI-asszisztenssel.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hu">
      <head>
        {/* A vászon (canvas) is ezeket a családneveket használja, ezért nem next/font. */}
        <link rel="stylesheet" href="/fonts/fonts.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
