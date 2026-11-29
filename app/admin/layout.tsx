import "../globals.css";
import type { Metadata } from "next";

import AdminGate from "./_components/AdminGate";

// Own root layout: no navbar / footer / SEO of the public site.
// Never indexed (see also X-Robots-Tag in next.config.ts and app/robots.ts).
export const metadata: Metadata = {
  title: "Admin",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body
        className="text-slate-800 text-sm"
        style={{ backgroundColor: "#f8fafc", backgroundImage: "none", fontFamily: "system-ui, sans-serif" }}
      >
        <AdminGate>{children}</AdminGate>
      </body>
    </html>
  );
}
