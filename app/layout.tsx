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
  title: "IronEye — Python y visor 3D para el MyCobot 280 Pi",
  description:
    "Editor de Python en el navegador, simulador del MyCobot 280 Pi y visor 3D. Proyecto de código abierto.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-white font-sans text-[#171717] dark:bg-[#0a0a0a] dark:text-[#ededed]">
        {children}
      </body>
    </html>
  );
}
