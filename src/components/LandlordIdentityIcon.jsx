"use client";

// Shield next to a landlord's name: filled with a check when their identity is verified,
// outlined with a "?" when not. The label is announced and shown as a tooltip.
export function LandlordIdentityIcon({ verified, label, className = "size-4" }) {
  return <span title={label} className={`inline-flex shrink-0 ${verified ? "text-ink" : "text-warn"}`}>
    <svg viewBox="0 0 24 24" fill={verified ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
      {verified ? <path d="m8.5 12 2.5 2.5 4.5-5" stroke="var(--color-canvas)" /> : <><path d="M9.8 9.6a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.4v.3" /><path d="M12 16.4h.01" /></>}
    </svg>
    <span className="sr-only">{label}</span>
  </span>;
}
