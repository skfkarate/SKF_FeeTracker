import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import PwaServiceWorker from "@/components/common/PwaServiceWorker";
import { ToastProvider } from "@/lib/use-toast";
import { ToastContainer } from "@/components/common/ToastContainer";
import "./globals.css";
import "./sumi.css";

const body = Manrope({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SKF Karate FeeTrack",
  description: "Dojo fee, admission and operations ledger",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FeeTrack",
  },
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/feetrack-180.png",
  },
};

export const viewport: import("next").Viewport = {
  themeColor: "#0a0a0a",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${body.variable} antialiased`}>
        <a href="#main-content" className="skip-to-content">Skip to main content</a>
        <PwaServiceWorker />
        <ToastProvider>
          {children}
          <ToastContainer />
        </ToastProvider>
      </body>
    </html>
  );
}
