import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Navbar } from "@/components/Navbar";
import { ToastProvider } from "@/components/ToastProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "RMS — Request Management System",
  description: "Client service request management dashboard and workflow tracker",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <ToastProvider>
          <Suspense
            fallback={
              <header className="site-header" style={{ minBlockSize: "4rem" }} />
            }
          >
            <Navbar />
          </Suspense>
          <main className="app-main">{children}</main>
        </ToastProvider>
      </body>
    </html>
  );
}
