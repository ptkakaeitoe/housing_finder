"use client";

import { useEffect, useId, useState } from "react";
import { useLocale } from "../lib/i18n/LocaleContext";
import { currentSubscription, disablePush, enablePush, pushSupport } from "../lib/push";

// Profile settings row: a switch that turns push notifications on or off for this device.
// A short note appears only when the switch can't work here (blocked, iPhone not installed).
export default function NotificationSettings() {
  const { t, locale } = useLocale();
  const labelId = useId();
  const [support, setSupport] = useState("checking");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const status = pushSupport();
    if (status !== "supported") { setSupport(status); return; }
    navigator.serviceWorker.getRegistration().then(async (registration) => {
      if (!registration) { setSupport(process.env.NODE_ENV === "production" ? "unsupported" : "dev"); return; }
      setEnabled(Boolean(await currentSubscription()));
      setSupport("supported");
    });
  }, []);

  async function toggle() {
    if (busy || support !== "supported") return;
    setBusy(true); setError("");
    try {
      if (enabled) { await disablePush(); setEnabled(false); }
      else { await enablePush(locale); setEnabled(true); }
    } catch (cause) {
      if (cause.message === "denied") setSupport("denied");
      else if (cause.message !== "dismissed") setError(t("notifications.error"));
    } finally { setBusy(false); }
  }

  const note = { "ios-install": "notifications.iosInstall", unsupported: "notifications.unsupported", denied: "notifications.denied", dev: "notifications.devOnly" }[support];
  const on = enabled && support === "supported";
  return <div className="py-2">
    <div className="flex min-h-10 items-center justify-between gap-4">
      <span id={labelId} className="text-sm text-ink">{t("notifications.heading")}</span>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={labelId} aria-busy={busy || undefined} disabled={busy || support !== "supported"} onClick={toggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none ${on ? "bg-ink" : "bg-line"}`}>
        <span aria-hidden="true" className={`inline-block size-5 rounded-full bg-canvas shadow-sm transition-transform duration-200 motion-reduce:transition-none ${on ? "translate-x-6" : "translate-x-1"}`} />
      </button>
    </div>
    {note && <p className="mt-1 text-xs leading-5 text-muted">{t(note)}</p>}
    {error && <p role="alert" className="mt-1 text-xs leading-5 text-accent">{error}</p>}
  </div>;
}
