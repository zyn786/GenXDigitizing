import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import Script from "next/script";
import { LiveOrderGate } from "@/components/social-proof/LiveOrderGate";
import { OrganizationSchema, WebSiteSchema } from "@/components/shared/StructuredData";
import { SITE_CLAIMS, TURNAROUND_RANGE_LABEL } from "@/lib/site-config";
import "./globals.css";

// Self-hosted (SIL OFL) latin variable fonts, the same files Google Fonts serves.
// next/font/google downloads them at build time and intermittently crashes
// ("Cannot read properties of null (reading '1')") when Google returns a font
// URL without a file extension; that failed Amplify builds. Local files make
// the build independent of fonts.googleapis.com.
// Display face: Archivo, slightly widened. It reads like a garment label and,
// unlike Syne, its numerals sit level, which matters on a site full of prices.
// The CSS variable and the `font-syne` class keep their names because several
// hundred components use them.
const syne = localFont({
  src: "./fonts/archivo-latin-variable.woff2",
  weight: "400 800",
  variable: "--font-syne",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin-variable.woff2",
  weight: "400 800",
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: `genxdigitizing — Premium Embroidery Digitizing from ${SITE_CLAIMS.price.value}`,
  // Built from the claim constants. This sentence and its openGraph twin both
  // said "12hr turnaround" for a day after the site moved to the published
  // range — they are the global description, so they appear in search results
  // and on every share card, which is where a stale claim travels furthest.
  description:
    `Production-ready embroidery digitizing, vector art conversion, and custom patches from ` +
    `${SITE_CLAIMS.price.value}. Clean proofs, ${TURNAROUND_RANGE_LABEL} turnaround, free unlimited revisions.`,
  keywords: [
    "embroidery digitizing",
    "DST files",
    "PES files",
    "EMB files",
    "cap logo digitizing",
    "embroidery file conversion",
    "vector art conversion",
    "custom patches",
  ],
  authors: [{ name: "genxdigitizing" }],
  creator: "genxdigitizing",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://www.genxdigitizing.com"),
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "genxdigitizing",
    title: "genxdigitizing — Production-Ready Embroidery Files",
    description:
      `Professional embroidery digitizing from ${SITE_CLAIMS.price.value}. Free revisions. ` +
      `${TURNAROUND_RANGE_LABEL} delivery. Every major machine format.`,
    images: [
      {
        url: "/images/black_logo.png",
        width: 1200,
        height: 630,
        alt: "genxdigitizing — Professional Embroidery Digitizing",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "genxdigitizing — Production-Ready Embroidery Files",
    images: ["/images/black_logo.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  // Per-page canonical set individually. No global default — wrong default
  // tells Google every page is a duplicate of the homepage.
};

export const viewport: Viewport = {
  themeColor: "#2563EB",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${syne.variable} ${inter.variable}`}>
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />

        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        {/* Google Analytics — deferred to idle to keep critical path clear */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-GMTE7KLBJH"
          strategy="lazyOnload"
        />
        <Script id="google-analytics" strategy="lazyOnload">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-GMTE7KLBJH');
          `}
        </Script>
      </head>
      <body className="antialiased">
        <OrganizationSchema />
        <WebSiteSchema />
        {/* Register Service Worker for push notifications */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              document.documentElement.classList.add('js');
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('/sw.js').catch(function(err){
                  console.error('[SW] Registration failed:', err);
                });
              }
            `,
          }}
        />
        {/* Skip to content — accessibility */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[9999] focus:rounded-lg focus:bg-[#2563EB] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:ring-offset-2"
        >
          Skip to content
        </a>
        <main id="main-content" role="main">
          {children}
        </main>
        <Toaster
          position="bottom-right"
          richColors
          toastOptions={{
            style: {
              fontFamily: "var(--font-inter), Inter, sans-serif",
              fontSize: "13px",
            },
          }}
        />
        <LiveOrderGate />
      </body>
    </html>
  );
}
