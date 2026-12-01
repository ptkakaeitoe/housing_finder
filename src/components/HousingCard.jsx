"use client";

import Link from "next/link";
import { listingImageUrl } from "../lib/supabase";
import { money } from "../lib/listingCosts";
import { listingDistance, withQuery } from "../lib/useListingFilters";
import { getLocalizedTitle, isListingVerified } from "../lib/listingFields";
import { VerifiedListingBadge } from "./VerifiedListingBadge";
import { useLocale } from "../lib/i18n/LocaleContext";

function HeartIcon({ filled }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
    </svg>
  );
}

// `onToggleSave` should only be passed for visitors/students (see
// useSavedListings().canSave); without it no heart is shown. `university`
// measures distance to that campus instead of the listing's nearest one, and
// `linkQuery` carries the current filters to the room page. `compact` shows a
// thumbnail row on phones (for management lists) and the normal card from sm up.
export default function HousingCard({ listing, saved = false, onToggleSave, action, isOwner = false, university = null, linkQuery = "", compact = false }) {
  const { t, locale } = useLocale();
  const nearest = listingDistance(listing, university);
  const canSave = Boolean(onToggleSave) && !isOwner;
  const title = getLocalizedTitle(listing, locale);
  const verified = isListingVerified(listing);
  const details = [
    isOwner ? t("listingCard.listedByYou") : null,
    t(`common.propertyType.${listing.property_type}`),
    nearest ? t("listingCard.distanceFromUniversity", { distance: nearest.distanceKm.toFixed(1), university: nearest.university.shortName }) : listing.address,
  ].filter(Boolean).join(" · ");

  function handleHeart(event) {
    event.preventDefault();
    event.stopPropagation();
    onToggleSave(listing.id);
  }

  return <article className="group relative flex h-full min-w-0 flex-col text-ink">
    <Link href={withQuery(`/rooms/${listing.id}`, linkQuery)} className={`flex flex-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink ${compact ? "flex-row gap-4 sm:flex-col sm:gap-0" : "flex-col"}`}>
      <div className={`relative shrink-0 overflow-hidden rounded-lg bg-surface-muted ${compact ? "aspect-[4/3] w-28 sm:aspect-[3/2] sm:w-auto" : "aspect-[3/2]"}`}>
        <img src={listingImageUrl(listing.image_path)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.025] motion-reduce:transform-none" />
        <VerifiedListingBadge verified={verified} overlay compact={compact} />
      </div>
      <div className={`flex min-w-0 flex-1 flex-col ${compact ? "sm:pt-3" : "pt-3"}`}>
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-6 tracking-tight break-words text-ink group-hover:underline group-hover:underline-offset-4">{title}</h3>
        <p className="mt-1 truncate text-xs leading-5 text-muted" title={details}>{details}</p>
        <p className="mt-2 text-sm text-ink"><span className="font-semibold tabular-nums">{money(listing.monthly_rent, locale)}</span> <span className="text-xs text-muted">{t("listingCard.perMonth")}</span></p>
      </div>
    </Link>
        {canSave && <button
          type="button"
          onClick={handleHeart}
          aria-label={saved ? t("listingCard.removeSaved") : t("listingCard.save")}
          aria-pressed={saved}
          className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-white/95 text-[#171b20] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <HeartIcon filled={saved} />
        </button>}
    {action && <div className={compact ? "mt-2 sm:mt-4" : "mt-4"}>{action}</div>}
  </article>;
}
