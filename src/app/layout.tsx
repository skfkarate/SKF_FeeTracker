import type { Metadata } from "next";
import PwaServiceWorker from "@/components/common/PwaServiceWorker";
import { ToastProvider } from "@/lib/use-toast";
import { ToastContainer } from "@/components/common/ToastContainer";
import "./globals.css";
import "./sumi.css";



export const metadata: Metadata = {
  title: "Team SKF",
  description: "Dojo fee, admission and operations ledger",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Team SKF",
  },
  icons: {
    icon: "/brand/team-skf-icon-192.png",
    shortcut: "/brand/team-skf-icon-192.png",
    apple: "/brand/team-skf-icon-180.png",
  },
};

export const viewport: import("next").Viewport = {
  themeColor: "#f5f4f0",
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
      <body className="antialiased">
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
