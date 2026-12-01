"use client";

import { useLocale } from "../lib/i18n/LocaleContext";

// Shown on listings an admin has approved. `overlay` sits on top of a card photo.
export function VerifiedListingBadge({ overlay = false, compact = false }) {
  const { t } = useLocale();
  const position = overlay ? `absolute left-2 top-2 bg-white/95 text-[#171b20] shadow-sm ${compact ? "max-sm:left-1 max-sm:top-1 max-sm:px-1.5" : ""}` : "bg-surface-muted text-ink";
  return <span title={t("listingTrust.listingVerifiedByAdmin")} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-5 ${position}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-3.5 shrink-0" aria-hidden="true"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>
    <span className={overlay && compact ? "max-sm:sr-only" : undefined}>{t("listingCard.verified")}</span>
  </span>;
}
