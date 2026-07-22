import type { Metadata, Viewport } from "next";
import { Inter, Manrope, Noto_Sans_Arabic, Noto_Sans_SC, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/aegis/theme-provider";
import { LocaleProvider } from "@/components/aegis/locale-provider";
import { QueryProvider } from "@/components/aegis/query-provider";
import { MotionProvider } from "@/components/aegis/motion-provider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoSC = Noto_Sans_SC({
  variable: "--font-cjk",
  subsets: ["chinese-simplified"],
  weight: ["400", "500", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono-stack",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aegis — Licensing, Entitlement & Authentication Platform",
  description:
    "Enterprise licensing, entitlement, and authentication platform. Passkey-first auth, signed offline license certificates, Stripe + crypto wallet billing, remote lock/wipe kill switch, and full i18n (en · fr · ar RTL · ru · zh-Hans).",
  keywords: [
    "Aegis",
    "software licensing",
    "entitlements",
    "WebAuthn",
    "passkeys",
    "Ed25519",
    "Stripe",
    "NOWPayments",
    "kill switch",
    "anti-piracy",
  ],
  authors: [{ name: "Aegis" }],
  applicationName: "Aegis Admin",
  icons: { icon: "/logo.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F6FA" },
    { media: "(prefers-color-scheme: dark)", color: "#101318" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${manrope.variable} ${notoArabic.variable} ${notoSC.variable} ${jetbrainsMono.variable} antialiased`}
      >
        {/* Skip-to-content link — WCAG 2.1 AA §2.4.1 Bypass Blocks */}
        <a href="#main-content" className="skip-link">Skip to content</a>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <LocaleProvider>
            <MotionProvider>
              <QueryProvider>
                {children}
                <Toaster />
                <SonnerToaster position="top-center" richColors />
              </QueryProvider>
            </MotionProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
