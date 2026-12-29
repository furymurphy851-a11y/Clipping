import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ClipForge — Viral Video Clipping",
  description: "Turn long videos into viral 9:16 and 1:1 clips locally.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} min-h-screen bg-[#090A0D] text-[#F8FAFC] antialiased`}>
        {children}
      </body>
    </html>
  );
}
