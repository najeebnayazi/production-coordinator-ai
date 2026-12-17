import Link from "next/link";
import { SHOW_CODE } from "@/lib/constants";

export default function AppHeader() {
  return (
    <header className="flex h-14 w-full shrink-0 items-center justify-between border-b border-card-border bg-card-bg px-6">
      <nav className="flex items-center gap-6">
        <Link href="/" className="text-sm font-semibold text-text-primary">
          Production Coordinator AI
        </Link>
        <Link href="/" className="text-sm text-text-secondary hover:text-text-primary">
          Sessions
        </Link>
      </nav>
      <p className="text-sm text-text-secondary">
        The Tumble Toads of Pondwick ({SHOW_CODE})
      </p>
    </header>
  );
}
