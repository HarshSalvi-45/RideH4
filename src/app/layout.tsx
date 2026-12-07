import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getCurrentUser } from "@/lib/auth/session";
import { countUnreadNotifications } from "@/lib/db/notifications";
import { APP_FULL_NAME, APP_NAME, TAGLINE } from "@/lib/constants";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const sora = Sora({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-sora", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · ${TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: APP_FULL_NAME,
  applicationName: APP_NAME,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B1B3D",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const current = await getCurrentUser();
  // Only what the header needs is passed to the browser
  const account = current
    ? {
        name: current.profile.full_name,
        isAdmin: current.profile.role === "admin" && current.profile.status === "active",
        unread: await countUnreadNotifications(),
      }
    : null;

  return (
    <html lang="en-IN" className={`${inter.variable} ${sora.variable}`}>
      {/* suppressHydrationWarning: browser extensions add attributes to <body>; this ignores only those */}
      <body className="flex min-h-dvh flex-col bg-gray-50 text-navy-900 antialiased" suppressHydrationWarning>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg"
        >
          Skip to content
        </a>
        <SiteHeader account={account} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
