export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1.5" y="1.5" width="29" height="29" rx="1.5" stroke="var(--border-strong)" strokeWidth="1.5" />
      <path d="M7 22V10L12.5 16L18 10V22" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="square" strokeLinejoin="miter" />
      <rect x="21" y="10" width="4.5" height="4.5" fill="var(--accent)" />
      <rect x="21" y="17.5" width="4.5" height="4.5" stroke="var(--signal)" strokeWidth="1.5" />
    </svg>
  );
}
