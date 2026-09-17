import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Coach's Challenge",
  description: "NFL play-calling analysis — when coaches leave points on the field",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-gray-950 text-gray-100">
        <nav className="border-b border-gray-800 px-6 py-4">
          <div className="mx-auto max-w-7xl">
            <span className="text-lg font-semibold tracking-tight">
              Coach&apos;s Challenge
            </span>
          </div>
        </nav>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-gray-800 px-6 py-4 text-sm text-gray-500">
          <div className="mx-auto max-w-7xl">
            Data via nflverse &middot; Analysis by David Hardage
          </div>
        </footer>
      </body>
    </html>
  );
}
