"use client";

import { useEffect, useState } from "react";
import { useLocale } from "../lib/i18n/LocaleContext";
import { currentSubscription, disablePush, enablePush, pushSupport, sendTestNotification } from "../lib/push";
import { primaryButtonClassName, quietButtonClassName, secondaryButtonClassName } from "./uiStyles";

// Profile section to turn push notifications on or off for this device.
export default function NotificationSettings() {
  const { t, locale } = useLocale();
  const [support, setSupport] = useState("checking");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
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

  async function run(action) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try { await action(); }
    catch (cause) {
      if (cause.message === "denied") setSupport("denied");
      else if (cause.message !== "dismissed") setError(t("notifications.error"));
    } finally { setBusy(false); }
  }

  const note = { "ios-install": "notifications.iosInstall", unsupported: "notifications.unsupported", denied: "notifications.denied", dev: "notifications.devOnly" }[support];
  return <section aria-labelledby="notifications-heading" className="pt-2 pb-6">
    <h2 id="notifications-heading" className="text-base font-semibold">{t("notifications.heading")}</h2>
    <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{t("notifications.description")}</p>
    {note ? <p className="mt-4 max-w-xl text-sm leading-6 text-muted">{t(note)}</p>
    : support === "supported" && <div className="mt-4 flex flex-wrap items-center gap-2">
      {enabled ? <>
        <p className="mr-2 inline-flex items-center gap-2 text-sm font-medium text-ink">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
          {t("notifications.enabled")}
        </p>
        <button type="button" disabled={busy} onClick={() => run(async () => { await sendTestNotification(); setMessage(t("notifications.testSent")); })} className={secondaryButtonClassName}>{t("notifications.sendTest")}</button>
        <button type="button" disabled={busy} onClick={() => run(async () => { await disablePush(); setEnabled(false); })} className={quietButtonClassName}>{t("notifications.disable")}</button>
      </> : <button type="button" disabled={busy} onClick={() => run(async () => { await enablePush(locale); setEnabled(true); })} className={primaryButtonClassName}>{t("notifications.enable")}</button>}
    </div>}
    <p role="status" className={message ? "mt-3 text-sm text-muted" : "sr-only"}>{message}</p>
    {error && <p role="alert" className="mt-3 text-sm text-accent">{error}</p>}
  </section>;
}
