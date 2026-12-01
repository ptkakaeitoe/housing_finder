"use client";
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useLocale } from '../lib/i18n/LocaleContext';
import Avatar from './Avatar';

// verified: true (check), false (amber "?"), undefined while still loading (grey).
export function VerificationBadge({ verified, children }) {
  const tone = verified ? 'text-ink' : verified === false ? 'text-warn' : 'text-muted';
  return <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden="true"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />{verified ? <path d="m8 12 3 3 5-6" /> : <><path d="M9.8 9.6a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.4v.3" /><path d="M12 16.4h.01" /></>}</svg>{children}
  </span>;
}
export default function ListingTrust({ listingId, landlordId }) {
  const { t } = useLocale();
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let active = true;
    setInfo(null);
    if (!supabase) return;
    // The listing's own review status is shown by the badge in the page header.
    supabase.rpc('listing_poster', { listing_id: listingId }).then((poster) => {
      if (active) setInfo({ poster: poster.error ? null : poster.data?.[0] });
    });
    return () => { active = false; };
  }, [listingId]);
  // Placed above "About this home" so students see who they'd be renting from straight away.
  return <section aria-label={t("listingTrust.listedByAria")} className="border-y border-line py-5">
    <div className="flex items-center gap-4">
      <Avatar seed={landlordId} className="size-14" />
      <div className="min-w-0">
        <p className="text-xs text-muted">{t("listingTrust.listedBy")}</p>
        <h2 className="mt-0.5 break-words text-base font-semibold text-ink">{!info ? t("listingTrust.loadingLandlord") : info.poster?.full_name || t("listingTrust.landlordNameUnavailable")}</h2>
        <div className="mt-1"><VerificationBadge verified={info?.poster ? Boolean(info.poster.verified) : undefined}>{!info ? t("listingTrust.checkingVerification") : !info.poster ? t("listingTrust.verificationUnavailable") : info.poster.verified ? t("listingTrust.identityVerified") : t("listingTrust.identityNotVerified")}</VerificationBadge></div>
      </div>
    </div>
  </section>;
}
