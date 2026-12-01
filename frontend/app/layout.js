/**
 * Root layout shared by every page: fonts, global styles, and the providers.
 *
 * Provider order matters: AuthProvider sits inside ToastProvider so auth code can
 * show notifications, and both wrap the Navbar and the page so either can call
 * useAuth() and useToast().
 */
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AuthProvider } from "@/components/AuthProvider";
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
          <AuthProvider>
            {/* Navbar reads the URL (usePathname), which needs a Suspense boundary
                with cacheComponents enabled. The fallback keeps the header height. */}
            <Suspense
              fallback={
                <header className="site-header" style={{ minBlockSize: "4rem" }} />
              }
            >
              <Navbar />
            </Suspense>
            <main className="app-main">{children}</main>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
