"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CityPicker, type CityOption } from "@/components/CityPicker";

type Initial = {
  display_name: string;
  hide_from_matching: boolean;
  hide_live_listening: boolean;
  private_mode: boolean;
  city: CityOption | null;
  lastfm_username: string;
};

async function patch(body: Record<string, unknown>) {
  const r = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't save");
}

const SPOTIFY_MSGS: Record<string, string> = {
  cancelled: "Spotify connection cancelled.",
  expired: "That Spotify login expired. Try again.",
  error: "Spotify connection failed. Check that your Spotify email is added under User Management in the Spotify developer dashboard.",
  not_configured: "Spotify isn't set up on the server yet (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET).",
};

export function SettingsForm({ initial, spotify, spotifyMsg }: { initial: Initial; spotify: "connected" | "available" | "off"; spotifyMsg: string | null }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [name, setName] = useState(initial.display_name);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save(body: Record<string, unknown>, ok = "Saved") {
    setMsg(null);
    try {
      await patch(body);
      setMsg({ text: ok });
      router.refresh();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Couldn't save", error: true });
    }
  }

  async function toggle(key: "hide_from_matching" | "hide_live_listening" | "private_mode") {
    const next = !s[key];
    setS({ ...s, [key]: next });
    await save({ [key]: next });
  }

  async function deleteAccount() {
    const r = await fetch("/api/me", { method: "DELETE" });
    if (r.ok) window.location.href = "/";
    else setMsg({ text: "Couldn't delete your account. Try again.", error: true });
  }

  return (
    <div className="space-y-6">
      {msg && <p className={`text-sm ${msg.error ? "text-pink" : "text-lime"}`}>{msg.text}</p>}

      <Group title="Profile">
        <label className="block text-sm text-muted" htmlFor="name">
          Display name
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="name"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-line bg-raised px-4 py-3 outline-none focus:border-lime"
          />
          <button onClick={() => save({ display_name: name })} className="rounded-xl bg-lime px-4 font-bold text-black">
            Save
          </button>
        </div>
        <p className="mt-5 mb-2 text-sm text-muted">City</p>
        <CityPicker value={s.city} onChange={(c) => { setS({ ...s, city: c }); save({ city_id: c.id }, "City saved"); }} />
      </Group>

      <Group title="Privacy">
        <Toggle label="Hide me from matching" hint="You won't appear in anyone's twin list, and you won't see yours." on={s.hide_from_matching} onClick={() => toggle("hide_from_matching")} />
        <Toggle label="Hide my live listening" hint="Friends won't see what you're playing right now." on={s.hide_live_listening} onClick={() => toggle("hide_live_listening")} />
        <Toggle label="Private mode (1 hour)" hint="Pauses live listening for the next hour." on={s.private_mode} onClick={() => toggle("private_mode")} />
      </Group>

      <Group title="Connected accounts">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Last.fm</p>
            <p className="text-sm text-muted">@{s.lastfm_username}</p>
          </div>
          <span className="text-sm text-live">Connected</span>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
          <div>
            <p className="font-medium">Spotify</p>
            <p className="text-sm text-muted">
              {spotify === "connected" ? "Exact lyric sync on this device" : spotify === "available" ? "Optional: exact lyric sync and pause detection" : "Not set up on this server"}
            </p>
          </div>
          {spotify === "connected" ? (
            <button
              onClick={async () => {
                await fetch("/api/auth/spotify/disconnect", { method: "POST" });
                router.refresh();
              }}
              className="rounded-full border border-line bg-raised px-4 py-2 text-sm font-semibold"
            >
              Disconnect
            </button>
          ) : spotify === "available" ? (
            <a href="/api/auth/spotify/start?next=/settings" className="rounded-full bg-white px-4 py-2 text-sm font-bold text-black">
              Connect
            </a>
          ) : null}
        </div>
        {spotifyMsg && SPOTIFY_MSGS[spotifyMsg] && <p className="mt-3 text-sm text-pink">{SPOTIFY_MSGS[spotifyMsg]}</p>}
        <p className="mt-3 text-xs text-muted">Not affiliated with Spotify.</p>
      </Group>

      <Group title="Account">
        <form action="/api/auth/logout" method="post">
          <button className="w-full rounded-xl border border-line bg-raised py-3 font-semibold">Log out</button>
        </form>
        {!confirmDelete ? (
          <button onClick={() => setConfirmDelete(true)} className="mt-3 w-full rounded-xl py-3 font-semibold text-pink">
            Delete account
          </button>
        ) : (
          <div className="mt-3 rounded-xl border border-pink/40 bg-pink/10 p-4">
            <p className="text-sm">This permanently deletes your profile, matches and follows. You can sign up again later.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-xl border border-line bg-raised py-2.5 font-semibold">
                Cancel
              </button>
              <button onClick={deleteAccount} className="flex-1 rounded-xl bg-pink py-2.5 font-bold text-black">
                Delete forever
              </button>
            </div>
          </div>
        )}
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[16px] border border-line bg-card p-4">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Toggle({ label, hint, on, onClick }: { label: string; hint: string; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-4 py-2.5 text-left">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-lime" : "bg-line"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6 bg-black" : "left-1"}`} />
      </span>
    </button>
  );
}
