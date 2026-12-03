"use client";
import { useEffect, useRef, useState } from "react";

export type CityOption = { id: number; name: string; country: string; population?: number };

const regionNames = typeof Intl !== "undefined" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const country = (c: string) => {
  try {
    return regionNames?.of(c) ?? c;
  } catch {
    return c;
  }
};

export function CityPicker({ value, onChange }: { value: CityOption | null; onChange: (c: CityOption) => void }) {
  const [q, setQ] = useState(value ? value.name : "");
  const [list, setList] = useState<CityOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2 || (value && q === value.name)) {
      setList([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/cities?q=${encodeURIComponent(q.trim())}`);
        const j = await r.json();
        setList(j.cities ?? []);
        setOpen(true);
      } finally {
        setLoading(false);
      }
    }, 200);
  }, [q, value]);

  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => list.length && setOpen(true)}
        placeholder="Search your city — e.g. Ahmedabad"
        className="w-full rounded-xl border border-line bg-raised px-4 py-3.5 text-base outline-none placeholder:text-muted focus:border-lime"
        aria-label="City"
        autoComplete="off"
      />
      {loading && <span className="absolute right-4 top-4 text-xs text-muted">…</span>}
      {open && list.length > 0 && (
        <ul className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-xl border border-line bg-raised py-1 shadow-2xl">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(c);
                  setQ(c.name);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-card"
              >
                <span>{c.name}</span>
                <span className="text-sm text-muted">{country(c.country)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {value && (
        <p className="mt-2 text-sm text-muted">
          Selected: <span className="text-white">{value.name}</span>, {country(value.country)}
        </p>
      )}
    </div>
  );
}
