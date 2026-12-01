"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { useAdmin } from "../lib/useAdmin";
import { useLocale } from "../lib/i18n/LocaleContext";
import { publicPageClassName, publicPageHeadingClassName } from "../components/layoutStyles";
import { quietButtonClassName } from "../components/uiStyles";
import { removePushOnSignOut } from "../lib/push";
import { INTL_LOCALES } from "../lib/i18n/config";
export default function AdminDashboardPage() {
  const { t, locale } = useLocale();
  const admin = useAdmin();
  const format = (value) => (value == null ? "—" : new Intl.NumberFormat(INTL_LOCALES[locale] ?? locale).format(value));
  const router = useRouter();
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!admin) return;
    let active = true;
    setLoadFailed(false);
    loadStats().then(({ stats: next, recent: latest, failed }) => {
      if (!active) return;
      setStats(next); setRecent(latest); setLoadFailed(failed);
    });
    return () => { active = false; };
  }, [admin, reload]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await removePushOnSignOut();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setSignOutError(cause.message);
      setSigningOut(false);
    }
  }

  return <main className={`${publicPageClassName} text-ink`}>
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className={publicPageHeadingClassName}>{t("adminDashboard.heading")}</h1>
      {admin && <button type="button" onClick={signOut} disabled={signingOut} className={quietButtonClassName}>{t(signingOut ? "profile.signingOut" : "profile.signOut")}</button>}
    </div>
    {signOutError && <p role="alert" className="mt-5 text-sm text-accent">{signOutError}</p>}
    {admin === null && <p role="status" className="mt-8 text-sm text-muted">{t("common.loading")}</p>}
    {admin === false && <p className="mt-8 text-sm text-muted">{t("common.adminRequired")}</p>}
    {admin && <>
      {loadFailed && <p role="alert" className="mt-6 flex flex-wrap items-center gap-x-3 text-sm text-accent">{t("adminDashboard.countError")}<button type="button" onClick={() => setReload((value) => value + 1)} className="min-h-11 font-medium text-ink underline underline-offset-4">{t("common.retry")}</button></p>}

      <section aria-labelledby="attention-heading" className="mt-10">
        <h2 id="attention-heading" className={sectionHeading}>{t("adminDashboard.needsAttention")}</h2>
        <ul className="mt-2 divide-y divide-line">
          {[
            ["adminDashboard.landlordVerifications", stats?.pendingVerifications, "/admin-verifications"],
            ["adminDashboard.listingsAwaitingReview", stats?.awaitingReview, "/manage-listings"],
            ["adminDashboard.pendingViewings", stats?.viewingsPending, "/reports"],
          ].map(([key, value, href]) => <li key={key}>
            <Link href={href} className="group flex min-h-14 items-center justify-between gap-4 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
              <span className="text-sm text-ink group-hover:underline group-hover:underline-offset-4">{t(key)}</span>
              <span className="flex items-center gap-3">
                <span className={`text-base font-semibold tabular-nums ${value > 0 ? "text-ink" : "text-muted"}`}>{format(value)}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4 text-muted" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
              </span>
            </Link>
          </li>)}
        </ul>
      </section>

      <StatGroup id="people" title={t("adminDashboard.people")} href="/users" t={t} items={[
        { label: t("adminDashboard.students"), value: stats?.students },
        { label: t("adminDashboard.landlords"), value: stats?.landlords, note: stats ? t("adminDashboard.verifiedCount", { count: format(stats.verifiedLandlords) }) : null },
        { label: t("adminDashboard.newThisWeek"), value: stats?.newThisWeek },
        { label: t("adminDashboard.suspended"), value: stats?.suspended },
      ]} />
      <StatGroup id="listings" title={t("nav.listings")} href="/manage-listings" t={t} items={[
        { label: t("common.listingStatus.published"), value: stats?.published },
        { label: t("common.listingStatus.draft"), value: stats?.drafts },
        { label: t("adminDashboard.approved"), value: stats?.approved },
      ]} />
      <StatGroup id="viewings" title={t("adminDashboard.viewingRequests")} href="/reports" t={t} items={[
        { label: t("adminDashboard.total"), value: stats?.viewingsTotal },
        { label: t("common.requestStatus.accepted"), value: stats?.viewingsAccepted },
        { label: t("common.requestStatus.declined"), value: stats?.viewingsDeclined },
        { label: t("adminDashboard.acceptanceRate"), value: stats?.acceptanceRate, percent: true },
      ]} />

      <section aria-labelledby="recent-heading" className="mt-12">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-heading" className={sectionHeading}>{t("adminDashboard.recentSignups")}</h2>
          <Link href="/users" className="min-h-11 content-center text-sm font-medium text-muted hover:text-ink hover:underline hover:underline-offset-4">{t("adminDashboard.view")}</Link>
        </div>
        {!stats ? <p role="status" className="mt-4 text-sm text-muted">{t("common.loading")}</p>
        : recent.length ? <ul className="mt-2 divide-y divide-line">{recent.map((person) => <li key={person.id} className="flex min-h-14 items-center justify-between gap-4 py-2">
          <span className="min-w-0"><span className="block truncate text-sm text-ink">{person.full_name || t("common.notSpecified")}</span><span className="text-xs text-muted">{t(`common.role.${person.role}`)}</span></span>
          <time dateTime={person.created_at} className="shrink-0 text-xs text-muted tabular-nums">{new Date(person.created_at).toLocaleDateString(INTL_LOCALES[locale] ?? locale, { month: "short", day: "numeric" })}</time>
        </li>)}</ul> : <p className="mt-4 text-sm text-muted">{t("adminDashboard.noSignups")}</p>}
      </section>
    </>}
  </main>;
}

const sectionHeading = "text-base font-semibold text-ink";

// One headline group: a heading with a link to its management page and a row of stat tiles.
function StatGroup({ id, title, href, items, t }) {
  const { locale } = useLocale();
  const format = (item) => item.value == null ? "—" : item.percent ? `${item.value}%` : new Intl.NumberFormat(INTL_LOCALES[locale] ?? locale).format(item.value);
  return <section aria-labelledby={`${id}-heading`} className="mt-12">
    <div className="flex items-center justify-between gap-4">
      <h2 id={`${id}-heading`} className={sectionHeading}>{title}</h2>
      <Link href={href} className="min-h-11 content-center text-sm font-medium text-muted hover:text-ink hover:underline hover:underline-offset-4">{t("adminDashboard.view")}</Link>
    </div>
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
      {items.map((item) => <div key={item.label} className="min-w-0">
        <dt className="text-sm text-muted">{item.label}</dt>
        <dd className="mt-1 text-3xl font-semibold tracking-tight text-ink tabular-nums">{format(item)}</dd>
        {item.note && <dd className="mt-1 text-xs text-muted">{item.note}</dd>}
      </div>)}
    </dl>
  </section>;
}

// Counts for the overview. Admin RLS lets these read every row; each count is a
// head-only request, so no rows are downloaded except the small lists below.
async function loadStats() {
  const count = (table, apply = (query) => query) => apply(supabase.from(table).select("*", { count: "exact", head: true }))
    .then(({ count: total, error }) => { if (error) throw error; return total ?? 0; });
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const results = await Promise.allSettled([
    count("profiles", (q) => q.eq("role", "student")),
    count("profiles", (q) => q.eq("role", "landlord")),
    count("profiles", (q) => q.neq("role", "admin").gte("created_at", weekAgo)),
    count("profiles", (q) => q.eq("account_status", "suspended")),
    supabase.from("verification_requests").select("landlord_id").eq("status", "approved").then(({ data, error }) => { if (error) throw error; return new Set(data.map((row) => row.landlord_id)).size; }),
    count("verification_requests", (q) => q.eq("status", "pending")),
    count("listings", (q) => q.eq("status", "published")),
    count("listings", (q) => q.eq("status", "draft")),
    count("listing_reviews", (q) => q.eq("status", "approved")),
    supabase.from("listings").select("id,listing_reviews(status)").eq("status", "published").then(({ data, error }) => { if (error) throw error; return data.filter((row) => !row.listing_reviews).length; }),
    count("viewing_requests"),
    count("viewing_requests", (q) => q.eq("status", "pending")),
    count("viewing_requests", (q) => q.eq("status", "accepted")),
    count("viewing_requests", (q) => q.eq("status", "declined")),
    supabase.from("profiles").select("id,full_name,role,created_at").neq("role", "admin").order("created_at", { ascending: false }).limit(5).then(({ data, error }) => { if (error) throw error; return data; }),
  ]);
  const value = (index) => results[index].status === "fulfilled" ? results[index].value : null;
  const [accepted, declined] = [value(12), value(13)];
  return {
    failed: results.some((result) => result.status === "rejected"),
    recent: value(14) ?? [],
    stats: {
      students: value(0), landlords: value(1), newThisWeek: value(2), suspended: value(3), verifiedLandlords: value(4) ?? 0,
      pendingVerifications: value(5), published: value(6), drafts: value(7), approved: value(8), awaitingReview: value(9),
      viewingsTotal: value(10), viewingsPending: value(11), viewingsAccepted: accepted, viewingsDeclined: declined,
      // Share of decided requests that were accepted; none decided yet shows a dash.
      acceptanceRate: accepted && accepted + declined ? Math.round((accepted / (accepted + declined)) * 100) : declined ? 0 : null,
    },
  };
}
