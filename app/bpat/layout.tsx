import type { Metadata } from "next"

// page.tsx is a client component ("use client"), which can't export metadata,
// so the title lives here. No robots/noindex: unlike app/amd/case-study, this
// is the only page about BPAT, not a duplicate of another one.
// 📖 Learn: Next.js metadata in layouts vs. client components
export const metadata: Metadata = {
  title: "Modernizing Engineering at BPAT",
  description:
    "How a WhatsApp integration lets anyone on the Bike Parking Alliance of Toronto team edit bpat.ca and see changes live within minutes.",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
