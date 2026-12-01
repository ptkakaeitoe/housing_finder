"use client";

import { useLocale } from "../lib/i18n/LocaleContext";

// Listing review status for everyone: a filled shield with a check once an admin has
// approved the listing, an outlined shield with "?" until then. `overlay` sits on a card
// photo; `compact` shows the icon only on phones (thumbnail rows).
export function VerifiedListingBadge({ verified = true, overlay = false, compact = false }) {
  const { t } = useLocale();
  const label = verified ? t("listingCard.verified") : t("listingCard.notVerified");
  const tone = overlay
    ? `absolute left-2 top-2 shadow-sm ${verified ? "bg-white/95 text-[#171b20]" : "bg-[#f6bf3a] text-[#3b2600]"} ${compact ? "max-sm:left-1 max-sm:top-1 max-sm:px-1.5" : ""}`
    : verified ? "bg-surface-muted text-ink" : "bg-warn-soft text-warn";
  return <span title={verified ? t("listingTrust.listingVerifiedByAdmin") : t("listingTrust.listingAwaitingReview")} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-5 ${tone}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-3.5 shrink-0" aria-hidden="true">
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
      {verified ? <path d="m8.5 12 2.5 2.5 4.5-5" /> : <><path d="M9.8 9.6a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.4v.3" /><path d="M12 16.4h.01" /></>}
    </svg>
    <span className={overlay && compact ? "max-sm:sr-only" : undefined}>{label}</span>
  </span>;
}
