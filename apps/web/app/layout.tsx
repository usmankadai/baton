import type { Metadata } from "next";
import type { ReactNode } from "react";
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
