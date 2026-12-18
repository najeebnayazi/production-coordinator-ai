import { Inter } from "next/font/google";
import { Suspense } from "react";
import Sidebar from "@/components/sidebar";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata = {
  title: "Production Coordinator AI",
};

// Sidebar uses usePathname() to highlight the current nav item, which Next
// treats as a dynamic client API needing a Suspense boundary — without one,
// a route that ends up fully static (like /sessions/[id] in Vercel demo
// mode, which never touches the DB) fails to prerender at build time.
function SidebarFallback() {
  return <div className="h-full w-60 shrink-0 border-r border-card-border bg-card-bg" />;
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="flex min-h-full font-sans antialiased">
        <Suspense fallback={<SidebarFallback />}>
          <Sidebar />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </body>
    </html>
  );
}
