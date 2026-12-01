"use client";
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useLocale } from '../lib/i18n/LocaleContext';
import { INTL_LOCALES } from '../lib/i18n/config';
import Avatar from './Avatar';

export function VerificationBadge({ verified, children }) {
  return <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${verified ? 'text-ink' : 'text-muted'}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden="true"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />{verified ? <path d="m8 12 3 3 5-6" /> : <><path d="M12 8v5" /><path d="M12 16h.01" /></>}</svg>{children}
  </span>;
}
export default function ListingTrust({ listingId }) {
  const { t, locale } = useLocale();
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let active = true;
    setInfo(null);
    if (!supabase) return;
    Promise.all([
      supabase.rpc('listing_poster', { listing_id: listingId }),
      supabase.from('listing_reviews').select('status,reviewed_at').eq('listing_id', listingId).maybeSingle(),
    ]).then(([poster, review]) => {
      if (active) setInfo({ poster: poster.error ? null : poster.data?.[0], review: review.data, reviewError: Boolean(review.error) });
    });
    return () => { active = false; };
  }, [listingId]);
  const reviewStatus = info?.review?.status;
  // Placed above "About this home" so students see who they'd be renting from straight away.
  return <section aria-label={t("listingTrust.listedByAria")} className="border-y border-line py-5">
    <div className="flex items-center gap-4">
      <Avatar className="size-14" />
      <div className="min-w-0">
        <p className="text-xs text-muted">{t("listingTrust.listedBy")}</p>
        <h2 className="mt-0.5 break-words text-base font-semibold text-ink">{!info ? t("listingTrust.loadingLandlord") : info.poster?.full_name || t("listingTrust.landlordNameUnavailable")}</h2>
        <div className="mt-1"><VerificationBadge verified={Boolean(info?.poster?.verified)}>{!info ? t("listingTrust.checkingVerification") : !info.poster ? t("listingTrust.verificationUnavailable") : info.poster.verified ? t("listingTrust.identityVerified") : t("listingTrust.identityNotVerified")}</VerificationBadge></div>
      </div>
    </div>
    <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1">
      <VerificationBadge verified={reviewStatus === "approved"}>{!info ? t("listingTrust.checkingListingReview") : info.reviewError ? t("listingTrust.listingReviewUnavailable") : reviewStatus === "approved" ? t("listingTrust.listingVerifiedByAdmin") : reviewStatus === "rejected" ? t("listingTrust.listingNotApproved") : t("listingTrust.listingAwaitingReview")}</VerificationBadge>
      {info?.review?.reviewed_at && <span className="text-xs text-muted">· {new Date(info.review.reviewed_at).toLocaleDateString(INTL_LOCALES[locale] ?? locale, { month: "short", day: "numeric", year: "numeric" })}</span>}
    </p>
  </section>;
}
