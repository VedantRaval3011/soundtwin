import Link from "next/link";
import { Sidebar, TabBar } from "@/components/Nav";
import { requireUser } from "@/lib/session";
import { MiniPlayer } from "@/components/MiniPlayer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-12">{children}</main>
        <footer className="mx-auto mb-24 flex w-full max-w-4xl flex-wrap gap-x-4 px-4 text-xs text-muted md:mb-6 md:px-8">
          <span>Not affiliated with Spotify or Last.fm.</span>
          <Link href="/privacy" className="hover:text-white">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-white">
            Terms
          </Link>
        </footer>
      </div>
      <MiniPlayer />
      <TabBar />
    </div>
  );
}
