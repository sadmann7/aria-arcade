export function Mark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>
      <path d="M10 4H44L54 14V60H10Z" fill="var(--color-primary)" />
      <path
        d="M16 8h12v2H16zM16 12h12v2H16z"
        fill="var(--color-background)"
        fillOpacity="0.5"
      />
      <rect
        x="16"
        y="18"
        width="32"
        height="26"
        fill="var(--color-background)"
      />
      <path
        d="M27 40V30.5C27 26 29.5 23.5 32 22c2.5 1.5 5 4 5 8.5V40Z"
        fill="var(--color-ring)"
      />
      <path
        d="M16 52h4v8h-4zM23 52h4v8h-4zM30 52h4v8h-4zM37 52h4v8h-4zM44 52h4v8h-4z"
        fill="var(--color-background)"
      />
    </svg>
  );
}
