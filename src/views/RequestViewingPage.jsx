"use client";
import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import ViewingDateTimePicker from "../components/ViewingDateTimePicker";
import { publicPageLinkClassName } from "../components/layoutStyles";
import { primaryButtonClassName, inputClassName, fieldLabelClassName } from "../components/uiStyles";
import Link from "next/link";
import { supabase, requireSupabase } from "../lib/supabase";
import { getLocalizedTitle } from "../lib/listingFields";
import { useLocale } from "../lib/i18n/LocaleContext";
import { loginHref } from "../lib/loginRedirect";
import { notify } from "../lib/push";
import { playSound } from "../lib/sounds";
import { activeViewingHref, findActiveViewing } from "../lib/activeViewing";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function RequestForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { t, locale } = useLocale();
  const id = params.get("listing");
  const [listing, setListing] = useState(null);
  // "idle" (no ?listing), "loading", "ready", "missing" (bad id / not
  // published) or "error" (request failed).
  const [listingState, setListingState] = useState(id ? "loading" : "idle");
  const [loadToken, setLoadToken] = useState(0);
  // undefined while checking, null when signed out, else the profile role.
  const [role, setRole] = useState(undefined);
  // The student's existing pending/upcoming viewing for this home, if any.
  const [existing, setExisting] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  useEffect(() => {
    let active = true;
    setListing(null);
    if (!id) { setListingState("idle"); return; }
    if (!supabase || !UUID.test(id)) { setListingState(supabase ? "missing" : "error"); return; }
    setListingState("loading");
    supabase.from("listings").select("id,title,title_th,title_my,title_zh,address").eq("id", id).maybeSingle().then(({ data, error: loadError }) => {
      if (!active) return;
      if (loadError) { setListingState("error"); return; }
      setListing(data);
      setListingState(data ? "ready" : "missing");
    }, () => { if (active) setListingState("error"); });
    return () => { active = false; };
  }, [id, loadToken]);

  useEffect(() => {
    if (!supabase) { setRole(null); return; }
    let active = true;
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { if (active) setRole(null); return; }
      const { data } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      const current = data?.role === "student" && id && UUID.test(id) ? await findActiveViewing(supabase, id, user.id) : null;
      if (active) { setExisting(current); setRole(data?.role ?? "student"); }
    });
    return () => { active = false; };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const client = requireSupabase();
      const { data: { user } } = await client.auth.getUser();
      if (!user) { router.push(loginHref()); return; }
      if (!date || !time) throw new Error(t("requestViewing.chooseDateTimeError"));
      const preferredAt = new Date(`${date}T${time}`);
      if (!Number.isFinite(preferredAt.getTime()) || preferredAt <= new Date()) throw new Error(t("requestViewing.chooseFutureError"));
      const { data: created, error: saveError } = await client.from("viewing_requests").insert({ listing_id: id, student_id: user.id, preferred_at: preferredAt.toISOString(), message: String(form.get("message") ?? "") }).select("id").single();
      // 23505: duplicate pending request; 42501: the database rule blocking a second active viewing.
      if (saveError?.code === "23505" || saveError?.code === "42501") {
        const current = await findActiveViewing(client, id, user.id);
        if (current) { setExisting(current); return; }
        throw new Error(t("requestViewing.alreadyPending"));
      }
      if (saveError) throw saveError;
      notify("viewing_requested", created.id);
      playSound("success");
      // Keep the button disabled while navigating away.
      router.push("/appointments");
      return;
    } catch (cause) { setError(cause.message); }
    submitting.current = false;
    setBusy(false);
  }

  const summary = listingState === "loading" ? t("requestViewing.loading")
    : listingState === "ready" ? t("requestViewing.listingSummary", { title: getLocalizedTitle(listing, locale), address: listing.address })
    : listingState === "missing" ? t("requestViewing.listingUnavailable")
    : listingState === "error" ? t("requestViewing.listingLoadError")
    : t("requestViewing.chooseHomeFirst");
  const notStudent = Boolean(role) && role !== "student";

  return <><main className="mx-auto max-w-2xl px-5 py-10 sm:px-8"><Link href={id ? `/rooms/${id}` : "/"} className={publicPageLinkClassName}>{t("requestViewing.back")}</Link><h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{t("requestViewing.heading")}</h1>
    <p role={listingState === "missing" || listingState === "error" ? "alert" : "status"} className={`mt-2 ${listingState === "missing" || listingState === "error" ? "text-accent" : "text-muted"}`}>{summary}</p>
    {listingState === "error" && <button type="button" onClick={() => setLoadToken((token) => token + 1)} className="mt-4 min-h-11 text-sm font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{t("common.retry")}</button>}
    {listingState === "ready" && (role === undefined ? <p role="status" className="mt-8 text-sm text-muted">{t("requestViewing.loading")}</p>
      : notStudent ? <p role="status" className="mt-8 rounded-xl border border-line p-4 text-sm text-ink">{t("requestViewing.studentsOnly")}</p>
      : existing ? <div role="status" className="mt-8">
        <p className="text-sm leading-6 text-ink">{t(existing.status === "accepted" ? "requestViewing.alreadyAccepted" : "requestViewing.alreadyPending")}</p>
        <Link href={activeViewingHref(existing)} className={`mt-4 min-h-12 ${primaryButtonClassName}`}>{t(existing.status === "accepted" ? "requestViewing.openChat" : "requestViewing.seeViewings")}</Link>
      </div>
      : <form onSubmit={submit} className="mt-8 grid gap-5"><ViewingDateTimePicker date={date} time={time} onDateChange={setDate} onTimeChange={setTime} disabled={busy} /><label className={fieldLabelClassName}>{t("requestViewing.message")}<textarea name="message" maxLength="1000" disabled={busy} placeholder={t("requestViewing.messagePlaceholder")} className={`mt-2 min-h-28 ${inputClassName}`} /></label>{error && <p role="alert" className="text-sm text-accent">{error}</p>}<button disabled={busy || !date || !time} className={`min-h-12 ${primaryButtonClassName}`}>{busy ? t("requestViewing.sending") : t("requestViewing.send")}</button></form>)}
  </main></>;
}
export default function RequestViewingPage() {
  return <Suspense fallback={<RequestViewingFallback />}><RequestForm /></Suspense>;
}
function RequestViewingFallback() {
  const { t } = useLocale();
  return <p className="p-8">{t("requestViewing.loading")}</p>;
}
