import type React from "react"
import type { Metadata } from "next"
import "./globals.css"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { Analytics } from "@vercel/analytics/react"
import { SentryClientInit } from "@/components/monitoring/sentry-client-init"
import { SITE_URL } from "@/lib/site-url"
import { Figtree } from "next/font/google"

// One typeface everywhere. latin-ext carries the rupee sign.
const body = Figtree({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
})

const defaultTitle = "UpTrade — see what your trading habits cost you"
const description =
  "Add your broker’s trade file and see what your fees and habits cost you. It runs in your browser and nothing is uploaded. Free while in beta."

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: defaultTitle,
    template: "%s · UpTrade",
  },
  description,
  applicationName: "UpTrade",
  openGraph: {
    type: "website",
    siteName: "UpTrade",
    title: defaultTitle,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: defaultTitle,
    description,
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="dark h-full">
      <body className={`font-sans antialiased ${body.variable} min-h-screen relative bg-ink selection:bg-coral selection:text-ink`}>
        <div className="relative z-10 flex flex-col min-h-screen">
          {children}
          <SpeedInsights />
          <Analytics />
          <SentryClientInit />
        </div>
      </body>
    </html>
  )
}
