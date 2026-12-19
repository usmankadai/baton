import type { Metadata } from "next";
import type { ReactNode } from "react";

// A page's openGraph and twitter settings replace the root layout's instead of
// merging, so the card type and the share image are named again here.
const image = { url: "/opengraph-image", width: 1200, height: 630, alt: "Baton: live AI research rooms" };

type Params = { params: Promise<{ id: string }> };

/** A shared room link previews as an invitation to that room. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const title = `Join room ${id}`;
  const description = "You're invited to a live Baton room: watch the agent research, take the driver's seat, and edit the document together.";
  return {
    title,
    description,
    openGraph: { type: "website", siteName: "Baton", title: `${title} on Baton`, description, url: `/room/${id}`, images: [image] },
    twitter: { card: "summary_large_image", title: `${title} on Baton`, description, images: [image] },
  };
}

export default function RoomLayout({ children }: { children: ReactNode }) {
  return children;
}
