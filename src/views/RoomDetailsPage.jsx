"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import ListingInformation from "../components/ListingInformation";
import { publicContainerClassName, publicPageLinkClassName } from "../components/layoutStyles";
import { primaryButtonClassName, quietButtonClassName, statusBadgeClassName } from "../components/uiStyles";
import { supabase, listingImageUrl } from "../lib/supabase";
import { listingPhotos } from "../lib/listingPhotos";
import { money } from "../lib/listingCosts";
import { getLocalizedTitle, isListingVerified, LISTING_REVIEW_EMBED } from "../lib/listingFields";
import { VerifiedListingBadge } from "../components/VerifiedListingBadge";
import { useLocale } from "../lib/i18n/LocaleContext";
import { filterQueryFrom, withQuery } from "../lib/useListingFilters";
import { loginHref } from "../lib/loginRedirect";
import { activeViewingHref, findActiveViewing } from "../lib/activeViewing";
import { playSound } from "../lib/sounds";

function RoomDetails() {
  const { id } = useParams();
  const router = useRouter();
  // Explore/map filters the visitor came from, carried on back/map links.
  const filterQuery = filterQueryFrom(useSearchParams());
  const { t, locale } = useLocale();
  const [listing, setListing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [userId, setUserId] = useState(null);
  const [role, setRole] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [activePhoto, setActivePhoto] = useState(0);
  // A pending or upcoming accepted viewing replaces "Request a viewing" with a link to it.
  const [existingViewing, setExistingViewing] = useState(null);
  const carousel = useRef(null);
  const [error, setError] = useState("");
  // i18n key of a load failure; translated at render so a language change
  // doesn't refetch (and reset photo/saved state).
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    setListing(null); setSaved(false); setExistingViewing(null); setUserId(null); setRole(null); setAuthReady(false); setActivePhoto(0); setError(""); setLoadError("");
    async function load() {
      if (!supabase || !id) { setLoadError("roomDetails.missingListingError"); return; }
      try {
        const { data, error: queryError } = await supabase.from("listings").select(`*,${LISTING_REVIEW_EMBED}`).eq("id", id).single();
        if (!active) return;
        if (queryError || !data) { setLoadError("roomDetails.unavailableError"); return; }
        setListing(data);
        const { data: { user } } = await supabase.auth.getUser();
        if (!active) return;
        setUserId(user?.id ?? null);
        if (user) {
          const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
          if (!active) return;
          setRole(profile?.role ?? "unknown");
          const [{ data: savedListing }, current] = await Promise.all([
            supabase.from("saved_listings").select("listing_id").eq("listing_id", id).eq("student_id", user.id).maybeSingle(),
            profile?.role === "student" ? findActiveViewing(supabase, id, user.id) : null,
          ]);
          if (active) { setSaved(Boolean(savedListing)); setExistingViewing(current); }
        }
        if (active) setAuthReady(true);
      } catch (cause) { if (active) setError(cause.message); }
    }
    load();
    return () => { active = false; };
  }, [id]);

  async function toggleSaved() {
    if (!userId) { router.push(loginHref()); return; }
    if (saving) return;
    setSaving(true); setError("");
    try {
      const query = saved ? supabase.from("saved_listings").delete().eq("listing_id", id).eq("student_id", userId) : supabase.from("saved_listings").insert({ listing_id: id, student_id: userId });
      const { error: saveError } = await query;
      if (saveError) throw saveError;
      if (!saved) playSound("save");
      setSaved(!saved);
    } catch (cause) { setError(cause.message); }
    finally { setSaving(false); }
  }
  const isOwner = Boolean(userId && listing?.landlord_id === userId);
  const photos = listingPhotos(listing);
  const rent = listing ? money(listing.monthly_rent, locale) : "";
  const mapHref = withQuery(`/map?listing=${encodeURIComponent(id)}`, filterQuery);
  const errorText = loadError ? t(loadError) : error;
  const failed = Boolean(errorText);
  const title = listing ? getLocalizedTitle(listing, locale) : "";

  // Thumbnails (sm+) and the swipe strip (mobile) stay on the same photo.
  function showPhoto(index) {
    setActivePhoto(index);
    const strip = carousel.current;
    if (strip) strip.scrollTo({ left: index * strip.clientWidth, behavior: "smooth" });
  }
  const requestHref = existingViewing ? activeViewingHref(existingViewing) : `/request-viewing?listing=${encodeURIComponent(id)}`;
  const requestLabel = !existingViewing ? t("roomDetails.requestViewing") : existingViewing.status === "accepted" ? t("requestViewing.openChat") : t("roomDetails.viewingRequested");
  const canRequest = authReady && !isOwner && role !== "admin" && (!userId || role === "student");

  // Mobile keeps the price and main action in a bar above the bottom navigation.
  return <main className={`${publicContainerClassName} py-6 text-ink sm:py-8 ${listing ? "pb-28 md:pb-8" : ""}`}>
    <Link href={isOwner ? "/listings" : withQuery("/", filterQuery)} className={publicPageLinkClassName}>{isOwner ? t("roomDetails.backToListings") : t("roomDetails.backToExplore")}</Link>
    {errorText && <p role="alert" className="mt-4 rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm text-accent">{errorText}</p>}
    {!listing ? <div role="status" className="my-10 py-8">
      <h1 className="text-xl font-semibold">{failed ? t("roomDetails.unavailableHeading") : t("roomDetails.loadingHeading")}</h1>
      {failed && <p className="mt-2 text-sm text-muted">{t("roomDetails.returnToExplore")}</p>}
    </div> : <>
      <header className="mb-6 mt-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="text-muted">{t(`common.propertyType.${listing.property_type}`)}</span>
          <VerifiedListingBadge verified={isListingVerified(listing)} />
          {isOwner && <span className={statusBadgeClassName}>{t("roomDetails.yourListingStatus", { status: t(`common.listingStatus.${listing.status}`) })}</span>}
        </div>
        <h1 className="mt-3 max-w-4xl break-words text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-3 max-w-3xl break-words text-sm leading-6 text-muted">{listing.address}</p>
      </header>

      <div className="grid min-w-0 items-start gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-10">
        <div className="min-w-0">
          {/* Mobile: full-width strip you can swipe through. */}
          <div className="relative -mx-5 sm:hidden">
            <div ref={carousel} aria-label={t("roomDetails.photoGallery")} onScroll={(event) => { const strip = event.currentTarget; const index = Math.round(strip.scrollLeft / strip.clientWidth); if (index !== activePhoto) setActivePhoto(index); }} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(photos.length ? photos : [null]).map((path, index) => <img key={`${path}-${index}`} src={listingImageUrl(path)} alt={t("roomDetails.photoAlt", { title, n: index + 1 })} loading={index ? "lazy" : "eager"} className="aspect-[4/3] w-full shrink-0 snap-center bg-surface-muted object-cover" />)}
            </div>
            {photos.length > 1 && <span aria-live="polite" className="absolute right-4 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white tabular-nums">{t("roomDetails.photoOf", { current: activePhoto + 1, total: photos.length })}</span>}
          </div>
          <figure className="hidden overflow-hidden rounded-lg bg-surface-muted sm:block">
            <img src={listingImageUrl(photos[activePhoto])} alt={t("roomDetails.photoAlt", { title, n: activePhoto + 1 })} className="aspect-[16/10] w-full object-cover" />
          </figure>
          {photos.length > 1 && <div className="mt-3 hidden sm:block" aria-label={t("roomDetails.photoGallery")}>
            <p className="mb-2 text-xs text-muted" aria-live="polite">{t("roomDetails.photoOf", { current: activePhoto + 1, total: photos.length })}</p>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {photos.map((path, index) => <button key={`${path}-${index}`} type="button" onClick={() => showPhoto(index)} aria-label={t("roomDetails.showPhoto", { n: index + 1, total: photos.length })} aria-pressed={activePhoto === index} className={`w-24 shrink-0 overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${activePhoto === index ? "border-ink" : "border-transparent"}`}>
                <img src={listingImageUrl(path)} alt="" className="aspect-[4/3] w-full object-cover" />
              </button>)}
            </div>
          </div>}
        </div>
        <aside aria-label={isOwner ? t("roomDetails.manageAria") : t("roomDetails.rentAndViewingAria")} className="min-w-0 border-t border-line py-6 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-28 lg:border-t-0 lg:border-l lg:py-0 lg:pl-8">
          <p className="text-xs font-medium text-muted">{t("roomDetails.monthlyRent")}</p>
          <p className="mt-2 flex flex-wrap items-baseline gap-2"><span className="text-3xl font-semibold tracking-tight tabular-nums">{rent}</span><span className="text-sm text-muted">{t("listingCard.perMonth")}</span></p>
          <p className="mt-3 text-sm leading-6 text-muted">{listing.lease_duration_months ? t("roomDetails.minLeaseSentence", { count: listing.lease_duration_months }) : t("roomDetails.askAboutLeaseLength")}</p>
          <div className="my-6" />
          {!authReady ? <p className="text-sm text-muted">{t("roomDetails.loadingAccount")}</p> : isOwner ? <div className="space-y-3">
            <p className="text-sm font-semibold">{t("roomDetails.managePropertyHeading")}</p>
            <p className="text-sm text-muted">{listing.status === "published" ? t("roomDetails.visibleInExplore") : t("roomDetails.draftVisibility")}</p>
            <Link href={`/listings/${id}/edit`} className={`w-full min-h-12 ${primaryButtonClassName}`}>{t("roomDetails.editDetails")}</Link>
            <Link href="/landlord-appointments" className={`w-full ${quietButtonClassName}`}>{t("roomDetails.manageViewingRequests")}</Link>
          </div> : role === "admin" ? <Link href="/manage-listings" className={`w-full min-h-12 ${primaryButtonClassName}`}>{t("roomDetails.manageListings")}</Link> : !userId || role === "student" ? <div className="hidden md:block">
            <Link href={requestHref} className={`w-full min-h-12 ${primaryButtonClassName}`}>{requestLabel}</Link>
            <button type="button" onClick={toggleSaved} disabled={saving} aria-pressed={saved} className={`mt-3 w-full ${quietButtonClassName}`}><span>{saving ? t("roomDetails.saving") : saved ? t("roomDetails.savedToHomes") : t("roomDetails.saveThisHome")}</span></button>
          </div> : <p className="text-sm text-muted">{t("roomDetails.studentOnly")}</p>}
        </aside>
        <div className="min-w-0 lg:col-start-1">
          <ListingInformation listing={listing} mapHref={mapHref} />
        </div>

      </div>
      {canRequest && <div className="fixed inset-x-0 bottom-[calc(4.5rem+1px+env(safe-area-inset-bottom))] z-40 border-t border-line bg-canvas/95 backdrop-blur-lg md:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-5 py-3">
          <p className="min-w-0 flex-1 leading-tight"><span className="block text-lg font-semibold tabular-nums">{rent}</span><span className="text-xs text-muted">{t("listingCard.perMonth")}</span></p>
          <button type="button" onClick={toggleSaved} disabled={saving} aria-pressed={saved} aria-label={saved ? t("roomDetails.savedToHomes") : t("roomDetails.saveThisHome")} className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink hover:bg-line focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-50">
            <svg viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className="size-5" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>
          </button>
          <Link href={requestHref} className={`min-h-12 shrink-0 ${primaryButtonClassName}`}>{requestLabel}</Link>
        </div>
      </div>}
    </>}
  </main>;
}

export default function RoomDetailsPage() {
  const { t } = useLocale();
  return <Suspense fallback={<main className={`${publicContainerClassName} py-6 text-ink sm:py-8`}><p role="status" className="my-10 py-8 text-xl font-semibold">{t("roomDetails.loadingHeading")}</p></main>}><RoomDetails /></Suspense>;
}
