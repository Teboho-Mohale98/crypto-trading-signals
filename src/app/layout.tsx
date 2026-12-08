import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

const title = "SignalDesk: tested breakout setups for crypto, forex and indices";
const description =
  "Shows a trade only where the rule made money after costs in two separate test periods. Entry, trailing stop, position size and a practice journal. No login.";

export const viewport: Viewport = { themeColor: "#0e1112" };

export const metadata: Metadata = {
  title,
  description,
  applicationName: "SignalDesk",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "SignalDesk" },
  openGraph: { title, description, type: "website" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} antialiased`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
