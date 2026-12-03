"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function FollowButton({ userId, initial, followsYou }: { userId: string; initial: boolean; followsYou?: boolean }) {
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function toggle() {
    setBusy(true);
    const next = !following;
    setFollowing(next);
    const r = await fetch("/api/follow", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId, follow: next }) });
    if (!r.ok) setFollowing(!next);
    setBusy(false);
    router.refresh();
  }
  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`rounded-full px-5 py-2.5 text-sm font-bold transition active:scale-95 ${following ? "border border-line bg-raised text-white" : "bg-lime text-black"}`}
    >
      {following ? (followsYou ? "Friends ✓" : "Following") : followsYou ? "Follow back" : "Follow"}
    </button>
  );
}

export function RefreshButton({ label = "Refresh my taste" }: { label?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const router = useRouter();
  async function go() {
    setState("busy");
    const r = await fetch("/api/taste/refresh", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      setState("done");
      setMsg(
        j.artistCount < 20
          ? `Found ${j.artistCount} artists so far. We need 20 to match you, so keep listening.`
          : j.scored === 0
            ? `Found ${j.artistCount} artists. No one else to match with yet, so invite friends!`
            : `Found ${j.artistCount} artists · matched against ${j.scored} people`,
      );
      router.refresh();
    } else {
      setState("error");
      setMsg(j.error ?? "Refresh failed");
    }
  }
  return (
    <div className="flex flex-col items-start gap-1.5">
      <button onClick={go} disabled={state === "busy"} className="rounded-full border border-line bg-raised px-4 py-2 text-sm font-semibold disabled:opacity-50">
        {state === "busy" ? "Reading Last.fm…" : label}
      </button>
      {msg && <p className={`text-xs ${state === "error" ? "text-pink" : "text-muted"}`}>{msg}</p>}
    </div>
  );
}
