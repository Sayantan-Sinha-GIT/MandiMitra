import { useEffect, useState } from 'react';

export function CountdownBadge({ closesAt, status }: { closesAt: string; status: string }) {
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.floor((new Date(closesAt).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    const sync = () =>
      setRemainingSec(Math.max(0, Math.floor((new Date(closesAt).getTime() - Date.now()) / 1000)));
    sync();
    const timer = setInterval(sync, 1000);
    return () => clearInterval(timer);
  }, [closesAt]);

  if (status !== 'live') {
    return (
      <span className="font-mono-num inline-flex items-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {status.replace('_', ' ')}
      </span>
    );
  }

  const hrs = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  const urgent = remainingSec <= 180;

  return (
    <span
      className={`font-mono-num inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1 text-xs font-semibold tracking-wider ${
        urgent
          ? 'bg-[var(--signal)] text-[var(--signal-ink)]'
          : 'border border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-bright)]'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 ${
          urgent ? 'bg-[var(--signal-ink)]' : 'bg-[var(--accent)]'
        }`}
      />
      {hrs > 0
        ? `${hrs}H ${String(mins).padStart(2, '0')}M`
        : `${String(mins).padStart(2, '0')}M ${String(secs).padStart(2, '0')}S`}
    </span>
  );
}
