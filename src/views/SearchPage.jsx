"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { publicPageClassName, publicPageHeadingClassName, publicPageLinkClassName } from "../components/layoutStyles";
import { useRouter } from "next/navigation";
import HousingCard from "../components/HousingCard";
import FilterBar from "../components/FilterBar";
import { useListings } from "../lib/useListings";
import { useSavedListings } from "../lib/useSavedListings";
import { isSupabaseConfigured } from "../lib/supabase";
import { universities } from "../lib/universities";
import { useListingFilters, filterListings, withQuery } from "../lib/useListingFilters";
import { loginHref } from "../lib/loginRedirect";
import { useLocale } from "../lib/i18n/LocaleContext";

function ExploreContent() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { listings, loading, error, refresh } = useListings();
  const { savedIds, toggle, signedIn, userId, canSave, error: savedError, reload: reloadSaved } = useSavedListings();
  const {
    filters, applied, selectedUniversity, queryString, hasFilters, clearAll,
    setSearch, setType, setMinRent, setMaxRent, setLeaseMax, setMaxDistanceKm, setUniversitySlug,
  } = useListingFilters();
  const { search, type, minRent, maxRent, leaseMax, maxDistanceKm, universitySlug } = filters;
  const visible = useMemo(() => filterListings(listings, applied, locale), [listings, applied, locale]);

  function handleToggleSave(id) {
    if (!signedIn) { router.push(loginHref()); return; }
    toggle(id);
  }

  return <main className={publicPageClassName}>
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h1 className={publicPageHeadingClassName}>{t("search.heading", { university: selectedUniversity ? selectedUniversity.shortName : t("search.yourUniversity") })}</h1>
      <Link href={withQuery("/map", queryString)} className={publicPageLinkClassName}>{t("search.viewMap")}</Link>
    </div>
    <FilterBar
      search={search} setSearch={setSearch}
      universitySlug={universitySlug} setUniversitySlug={setUniversitySlug} universities={universities}
      type={type} setType={setType}
      minRent={minRent} setMinRent={setMinRent}
      maxRent={maxRent} setMaxRent={setMaxRent}
      leaseMax={leaseMax} setLeaseMax={setLeaseMax}
      maxDistanceKm={maxDistanceKm} setMaxDistanceKm={setMaxDistanceKm}
      onClearAll={clearAll}
    />
    {savedError && <p role="alert" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-accent">{t("search.savedLoadError")}<button type="button" onClick={reloadSaved} className="min-h-11 font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{t("common.retry")}</button></p>}
    <div className="mb-4 mt-6 flex items-baseline justify-between sm:mb-6 sm:mt-10" role="status" aria-live="polite"><span className="text-sm text-muted">{loading ? t("common.loading") : error ? t("search.resultsUnavailable") : t("search.placeCount", { count: visible.length })}</span></div>
    {error ? <div role="alert" className="py-8">
      <h2 className="text-lg font-semibold text-ink">{t("search.resultsUnavailable")}</h2>
      <p className="mt-2 text-sm text-muted">{error}</p>
      <button type="button" onClick={refresh} className="mt-5 min-h-11 rounded-lg bg-ink px-5 text-sm font-medium text-canvas hover:opacity-80">{t("common.retry")}</button>
    </div> : loading ? <div aria-hidden="true" className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <div key={index} className="animate-pulse motion-reduce:animate-none"><div className="aspect-[4/3] rounded-lg bg-surface-muted" /><div className="mt-4 h-3 w-1/3 rounded bg-surface-muted" /><div className="mt-3 h-4 w-4/5 rounded bg-surface-muted" /><div className="mt-3 h-3 w-3/5 rounded bg-surface-muted" /></div>)}</div>
    : visible.length ? <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visible.map((listing) => <HousingCard key={listing.id} listing={listing} isOwner={Boolean(userId && listing.landlord_id === userId)} saved={savedIds.has(listing.id)} onToggleSave={canSave ? handleToggleSave : undefined} university={selectedUniversity} linkQuery={queryString} />)}</div>
    : <div role="status" className="py-10">
      <p className="max-w-md text-base text-muted">{t(!isSupabaseConfigured ? "search.liveUnavailable" : hasFilters ? "search.noMatches" : "search.noHomes")}</p>
      {hasFilters && <button type="button" onClick={clearAll} className="mt-4 min-h-11 text-sm font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{t("filters.clearAll")}</button>}
    </div>}
  </main>;
}

export default function ExplorePage() {
  const { t } = useLocale();
  return <Suspense fallback={<main className={publicPageClassName}><p role="status" className="text-sm text-muted">{t("common.loading")}</p></main>}><ExploreContent /></Suspense>;
}
