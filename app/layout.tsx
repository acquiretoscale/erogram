import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter_Tight, Baloo_2, Bebas_Neue, Archivo } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import LayoutWrapper from "@/components/LayoutWrapper";
import ClarityScript from "@/components/ClarityScript";
import { getLocale } from "@/lib/i18n/server";
import { getDictionary, LocaleProvider } from "@/lib/i18n";
import { LOCALE_HREFLANG, DEFAULT_LOCALE } from "@/lib/i18n/config";
import { buildSocialMeta } from "@/lib/seo/socialMeta";
import { getPublicActiveVisitors } from "@/lib/stats/liveVisitors";
import { LiveVisitorProvider } from "@/components/LiveVisitorSeed";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  preload: false, // only download on pages that use it
  subsets: ["latin"],
});

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

// Condensed black display font — hero title on homepage.
const bebasNeue = Bebas_Neue({
  variable: "--font-bebas",
  preload: false, // only download on pages that use it
  subsets: ["latin"],
  weight: "400",
});

// Wide heavy grotesque (Arial Black Italic vibe) — ainsfw futuristic headlines + logo.
const archivo = Archivo({
  variable: "--font-archivo",
  preload: false, // only download on pages that use it
  subsets: ["latin"],
  weight: ["800", "900"],
  style: ["normal", "italic"],
});

// Rounded heavy display font — used (for now) only on the home page hero test.
const baloo2 = Baloo_2({
  variable: "--font-baloo",
  preload: false, // only download on pages that use it
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://erogramx.com';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const m = dict.meta || {};

  const title = m.homeTitle || "Best Porn Telegram Groups, Bots, VR, Porn sites & AI Tools (2026)";
  const description = m.homeDesc || "Find and explore the best Telegram groups from around the world. Connect with communities that match your interests.";

  // './' = this page's own URL. Next fills it in per route, so the layout
  // no longer reads request headers (that made every page skip the cache).
  const alternates = { canonical: './' };
  const canonical = './';

  return {
    title: { default: title, template: "%s | EROGRAMX.com" },
    description,
    keywords: "porn telegram, telegram porn, best porn telegram groups, nsfw telegram, nsfw telegram groups, adult telegram directory, porn telegram channels, telegram porn groups",
    icons: {
      icon: [
        { url: '/favicon-32.png?v=6', type: 'image/png', sizes: '32x32' },
        { url: '/favicon-48.png?v=6', type: 'image/png', sizes: '48x48' },
        { url: '/erogram-icon.png?v=6', type: 'image/png', sizes: '192x192' },
        { url: '/favicon.ico?v=6', sizes: 'any' },
      ],
      shortcut: '/favicon-32.png?v=6',
      apple: '/icons/icon-192.png?v=6',
    },
    metadataBase: new URL(siteUrl),
    alternates,
    ...buildSocialMeta({
      title,
      description,
      url: canonical,
      type: 'website',
    }),
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    other: {
      rating: 'adult',
      'RATING': 'RTA-5042-1996-1400-1577-RTA',
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const liveVisitors = await getPublicActiveVisitors().catch(() => 0);

  return (
    <html lang={LOCALE_HREFLANG[DEFAULT_LOCALE]}>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#111111" />
        <meta name="generator" content="Next.js 16" />

        <link rel="manifest" href="/manifest.json?v=5" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png?v=5" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Erogram" />

        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />

        {/* SW registered site-wide for PWA install — see PwaInstallBanner */}
      </head>
        <body
        className={`${geistSans.variable} ${geistMono.variable} ${interTight.variable} ${baloo2.variable} ${bebasNeue.variable} ${archivo.variable} antialiased`}
      >
        {/* Google Analytics 4 */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-1LS0T31C7J"
          strategy="afterInteractive"
        />
        <Script id="ga4-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-1LS0T31C7J');
          `}
        </Script>

        <ClarityScript />

        <LocaleProvider locale={locale} dict={dict}>
          <LiveVisitorProvider count={liveVisitors}>
            <LayoutWrapper>
              {children}
            </LayoutWrapper>
          </LiveVisitorProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
