/** SoundTwin mark: two overlapping circles (two listeners) with a sound wave where they meet. */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <clipPath id="st-lens">
          <circle cx="18" cy="24" r="13" />
        </clipPath>
      </defs>
      <circle cx="18" cy="24" r="13" stroke="#8B5CFF" strokeWidth="3" />
      <circle cx="30" cy="24" r="13" stroke="#FF4FA3" strokeWidth="3" />
      <g clipPath="url(#st-lens)">
        <circle cx="30" cy="24" r="13" fill="#C6FF3D" fillOpacity="0.16" />
      </g>
      <path
        d="M19.5 24h1.6l1.4-5 2 10 1.6-7.5 1.2 2.5h1.2"
        stroke="#C6FF3D"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} />
      <span className="font-display text-xl font-bold tracking-tight">
        Sound<span className="text-lime">Twin</span>
      </span>
    </span>
  );
}
