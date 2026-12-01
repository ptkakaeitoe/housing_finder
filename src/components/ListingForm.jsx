"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { listingPhotos, validateListingPhotos } from "../lib/listingPhotos";
import ListingCostsForm from "./ListingCostsForm";
import { listingCostPayload } from "../lib/listingCosts";
import LocationPicker from "./LocationPicker";
import { requireSupabase, supabase, listingImageUrl } from "../lib/supabase";
import { universities, nearestUniversity } from "../lib/universities";
import { useLocale } from "../lib/i18n/LocaleContext";
import { publicPageClassName, publicPageHeadingClassName } from "./layoutStyles";
import { inputClassName, selectClassName, fieldLabelClassName, primaryButtonClassName, quietButtonClassName } from "./uiStyles";
import { playSound } from "../lib/sounds";

const inputClass = `mt-2 ${inputClassName}`;
const selectClass = `mt-2 ${selectClassName}`;
const fieldClass = fieldLabelClassName;

export default function ListingForm({ edit = false }) {
  const router = useRouter();
  const { id } = useParams();
  const { t } = useLocale();
  const [listing, setListing] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [coords, setCoords] = useState({ latitude: "", longitude: "" });
  const [universityId, setUniversityId] = useState("");
  const [universityTouched, setUniversityTouched] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState("");
  useEffect(() => {
    if (edit || !supabase) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace(`/login?next=${encodeURIComponent("/listings/add")}`); return; }
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (profile?.role !== "landlord") setBlocked("listingForm.signInLandlord");
    })();
  }, [edit, router]);
  useEffect(() => {
    if (!edit || !supabase || !id) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError(t("listingForm.signInOwner")); return; }
      const { data, error: loadError } = await supabase.from("listings").select("*").eq("id", id).eq("landlord_id", user.id).single();
      if (loadError) setError(loadError.message);
      else {
        setListing(data);
        setPhotos(listingPhotos(data).map(path => ({ path, key: path })));
        setCoords({ latitude: data.latitude, longitude: data.longitude });
        setUniversityId(data.university_id ?? "");
        setUniversityTouched(Boolean(data.university_id));
      }
    })();
    // Only reload when the listing changes. Language switches must not discard unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, id]);

  function addPhotos(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const message = validateListingPhotos(files, photos.length);
    if (message) { setError(message); return; }
    setError("");
    setPhotos(current => [...current, ...files.map(file => ({ file, key: crypto.randomUUID() }))]);
  }

  function updateCoords(next) {
    setCoords(next);
    if (universityTouched) return;
    const suggestion = nearestUniversity(Number(next.latitude), Number(next.longitude));
    if (suggestion) setUniversityId(suggestion.university.id);
  }

  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const uploaded = [];
    let committed = false;
    try {
      const client = requireSupabase();
      const { data: { user } } = await client.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data: profile } = await client.from("profiles").select("role").eq("id", user.id).single();
      if (profile?.role !== "landlord") throw new Error(t("listingForm.signInLandlord"));
      const payload = {
        ...listingCostPayload(form, t),
        title: String(form.get("title")).trim(),
        property_type: form.get("property_type"),
        monthly_rent: Number(form.get("monthly_rent")),
        address: String(form.get("address")).trim(),
        latitude: Number(coords.latitude), longitude: Number(coords.longitude),
        description: String(form.get("description") ?? "").trim(),
        status: form.get("status"),
        university_id: universityId || null,
        lease_duration_months: form.get("lease_duration_months") ? Number(form.get("lease_duration_months")) : null,
      };
      if (!Number.isFinite(payload.latitude) || !Number.isFinite(payload.longitude) || coords.latitude === "" || coords.longitude === "") throw new Error(t("listingForm.invalidLocation"));
      if (edit && listing?.landlord_id !== user.id) throw new Error(t("listingForm.onlyOwnerCanEdit"));
      const photoError = validateListingPhotos(photos.filter(photo => photo.file).map(photo => photo.file), photos.filter(photo => photo.path).length);
      if (photoError) throw new Error(photoError);
      const paths = [];
      for (const photo of photos) {
        if (photo.path) { paths.push(photo.path); continue; }
        const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[photo.file.type];
        const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await client.storage.from("listing-images").upload(path, photo.file, { contentType: photo.file.type });
        if (uploadError) throw uploadError;
        uploaded.push(path); paths.push(path);
      }
      payload.image_paths = paths;
      payload.image_path = paths[0] ?? null;
      const query = edit ? client.from("listings").update(payload).eq("id", id).eq("landlord_id", user.id) : client.from("listings").insert({ ...payload, landlord_id: user.id });
      const { data: saved, error: saveError } = await query.select("id").single();
      if (saveError) throw saveError;
      committed = true;
      // Photos removed in this edit are no longer referenced by any listing.
      const removed = listingPhotos(listing ?? {}).filter(path => !paths.includes(path));
      if (removed.length) await client.storage.from("listing-images").remove(removed);
      await translateListing(client, saved.id);
      playSound("success");
      router.push("/listings"); router.refresh();
    } catch (cause) {
      if (!committed && uploaded.length) await supabase.storage.from("listing-images").remove(uploaded);
      setError(cause.message);
    } finally { setBusy(false); }
  }

  return <main className={`${publicPageClassName} text-ink`}>

    <h1 className={publicPageHeadingClassName}>{edit ? t("listingForm.editHeading") : t("listingForm.addHeading")}</h1>

    {blocked ? <p role="alert" className="mt-8 text-muted">{t(blocked)}</p> : edit && !listing ? <p role={error ? "alert" : "status"} className="mt-8 text-muted">{error || t("listingForm.loadingListing")}</p> : <form key={listing?.id ?? "new"} onSubmit={save} aria-busy={busy} className="mt-8 grid max-w-4xl gap-x-6 gap-y-5 sm:grid-cols-2">
      <label className={fieldClass}>{t("listingForm.propertyName")}<input className={inputClass} name="title" required minLength="3" defaultValue={listing?.title ?? ""} placeholder={t("listingForm.propertyNamePlaceholder")} /></label>
      <label className={fieldClass}>{t("listingForm.type")}<select className={selectClass} name="property_type" defaultValue={listing?.property_type ?? "room"}><option value="room">{t("common.propertyType.room")}</option><option value="apartment">{t("common.propertyType.apartment")}</option><option value="condo">{t("common.propertyType.condo")}</option></select></label>
      <label className={fieldClass}>{t("listingForm.monthlyRent")}<input className={inputClass} name="monthly_rent" type="number" min="1" max="1000000" step="0.01" required defaultValue={listing?.monthly_rent ?? ""} /></label>
      <label className={fieldClass}>{t("listingForm.visibility")}<select className={selectClass} name="status" defaultValue={listing?.status ?? "published"}><option value="published">{t("common.listingStatus.published")}</option><option value="draft">{t("common.listingStatus.draft")}</option></select></label>
      <label className={`${fieldClass} sm:col-span-2`}>{t("listingForm.minimumLease")}<select className={selectClass} name="lease_duration_months" defaultValue={listing?.lease_duration_months ?? ""}><option value="">{t("listingForm.noMinimum")}</option><option value="1">{t("roomDetails.leaseMonths", { count: 1 })}</option><option value="3">{t("roomDetails.leaseMonths", { count: 3 })}</option><option value="6">{t("roomDetails.leaseMonths", { count: 6 })}</option><option value="12">{t("roomDetails.leaseMonths", { count: 12 })}</option></select></label>
      <ListingCostsForm key={listing?.id ?? "new-costs"} listing={listing} />
      <label className={`${fieldClass} sm:col-span-2`}>{t("listingForm.address")}<input className={inputClass} name="address" required defaultValue={listing?.address ?? ""} placeholder={t("listingForm.addressPlaceholder")} /></label>
      <div className="grid grid-cols-2 gap-x-4 sm:col-span-2 sm:gap-x-6"><label className={fieldClass}>{t("listingForm.latitude")}<input className={inputClass} type="number" step="any" min="-90" max="90" required value={coords.latitude} onChange={(e) => updateCoords({ ...coords, latitude: e.target.value })} /></label>
      <label className={fieldClass}>{t("listingForm.longitude")}<input className={inputClass} type="number" step="any" min="-180" max="180" required value={coords.longitude} onChange={(e) => updateCoords({ ...coords, longitude: e.target.value })} /></label></div>
      <div className="sm:col-span-2"><LocationPicker latitude={coords.latitude} longitude={coords.longitude} onChange={updateCoords} /></div>
      <button type="button" className={`justify-self-start sm:col-span-2 ${quietButtonClassName}`} onClick={() => navigator.geolocation?.getCurrentPosition((position) => updateCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude }), () => setError(t("listingForm.locationUnavailable")))}>{t("listingForm.useCurrentLocation")}</button>
      <label className={`${fieldClass} sm:col-span-2`}>{t("listingForm.nearestUniversity")}<select className={selectClass} value={universityId} onChange={(e) => { setUniversityTouched(true); setUniversityId(e.target.value); }}><option value="">{t("listingForm.noCampus")}</option>{universities.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.city}</option>)}</select></label>
      <label className={`${fieldClass} sm:col-span-2`}>{t("listingForm.description")}<textarea className={`${inputClass} min-h-32 py-3`} name="description" maxLength="5000" defaultValue={listing?.description ?? ""} placeholder={t("listingForm.descriptionPlaceholder")} /></label>
      <section className="sm:col-span-2" aria-labelledby="photos-heading">
        <h2 id="photos-heading" className={fieldClass}>{t("listingForm.photosHeading")}</h2>
        <p id="photos-help" className="mt-2 text-sm text-muted">{t("listingForm.photosHelp")}</p>
        <label className={`mt-3 ${fieldClass}`}>{t("listingForm.addPhotos")}
          <input className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-surface-muted file:px-3 file:py-1 file:text-xs file:font-medium file:text-ink`} type="file" multiple disabled={busy} accept="image/jpeg,image/png,image/webp" aria-describedby="photos-help" onChange={addPhotos} />
        </label>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {photos.map((photo, index) => <div key={photo.key} className="min-w-0">
            <PhotoPreview photo={photo} index={index} />
            <div className="space-y-1 pt-2 text-xs">
              <p className="font-semibold text-ink">{index === 0 ? t("listingForm.coverPhoto") : t("listingForm.photoN", { n: index + 1 })}</p>
              <div className="flex flex-wrap gap-3">
                {index > 0 && <button type="button" disabled={busy} className="min-h-11 text-ink underline-offset-4 hover:underline disabled:opacity-40" onClick={() => setPhotos(current => [current[index], ...current.filter((_, i) => i !== index)])}>{t("listingForm.makeCover")}</button>}
                <button type="button" disabled={busy} className="min-h-11 text-muted hover:text-ink disabled:opacity-40" aria-label={t("listingForm.removePhotoAria", { n: index + 1 })} onClick={() => setPhotos(current => current.filter(item => item.key !== photo.key))}>{t("listingForm.remove")}</button>
              </div>
            </div>
          </div>)}
        </div>
        <p className="mt-2 text-xs text-muted">{t("listingForm.photoCount", { count: photos.length })}</p>
      </section>
      {error && <p role="alert" className="text-sm text-accent sm:col-span-2">{error}</p>}
      {/* Phones: the save button stays visible above the bottom navigation while scrolling this long form. */}
      <div className="sticky bottom-[calc(4.5rem+1px+env(safe-area-inset-bottom))] z-30 -mx-5 border-t border-line bg-canvas/95 px-5 py-3 backdrop-blur-lg sm:static sm:col-span-2 sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none md:bottom-auto">
      <button type="submit" disabled={busy} className={`${primaryButtonClassName} min-h-12 w-full`}>{busy ? t("listingForm.saving") : edit ? t("listingForm.saveChanges") : t("listingForm.publishListing")}</button>
      </div>
    </form>}
  </main>;
}

// The server translates the saved English text. Failure is not fatal: readers see English until it succeeds.
async function translateListing(client, listingId) {
  try {
    const { data: { session } } = await client.auth.getSession();
    const response = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ listingId }),
    });
    if (!response.ok) console.warn("Listing translation skipped:", (await response.json().catch(() => ({}))).error);
  } catch (cause) {
    console.warn("Listing translation skipped:", cause.message);
  }
}

function PhotoPreview({ photo, index }) {
  const { t } = useLocale();
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!photo.file) return;
    const url = URL.createObjectURL(photo.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo.file]);
  const src = photo.path ? listingImageUrl(photo.path) : preview;
  return src ? <img src={src} alt={t("listingForm.propertyPhotoAlt", { n: index + 1 })} className="aspect-[3/2] w-full rounded-lg object-cover" /> : <div className="aspect-[3/2] rounded-lg bg-surface-muted" />;
}
