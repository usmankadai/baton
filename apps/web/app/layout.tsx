import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { DESCRIPTION, SITE_URL } from "./brand";
import "./globals.css";

// Icons and share images come from the files next to this one (icon.svg,
// apple-icon.tsx, opengraph-image.tsx, twitter-image.tsx); Next adds their tags.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Baton: live AI research rooms", template: "%s · Baton" },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "Baton", title: "Baton: live AI research rooms", description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "Baton: live AI research rooms", description: DESCRIPTION },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f3" },
    { media: "(prefers-color-scheme: dark)", color: "#141416" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The boot script sets data-theme before React hydrates, hence suppressHydrationWarning.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
