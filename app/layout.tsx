import type { Metadata } from "next";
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
  title: "IronEye — Python editor and 3D viewer for the MyCobot 280 Pi",
  description:
    "A Python editor in the browser, a MyCobot 280 Pi simulator, and a 3D viewer. Open-source project.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-white font-sans text-[#171717] dark:bg-[#0a0a0a] dark:text-[#ededed]">
        {children}
      </body>
    </html>
  );
}
