"use client";

import { useEffect, useId, useState } from "react";
import { useLocale } from "../lib/i18n/LocaleContext";
import { setSoundsEnabled, soundsEnabled } from "../lib/sounds";

// Profile settings row: turn interface sounds on or off on this device.
export default function SoundSettings() {
  const { t } = useLocale();
  const labelId = useId();
  const [on, setOn] = useState(true);
  useEffect(() => { setOn(soundsEnabled()); }, []);
  function toggle() { const next = !on; setOn(next); setSoundsEnabled(next); }
  return <div className="flex min-h-14 items-center justify-between gap-4">
    <span id={labelId} className="text-sm text-ink">{t("profile.sounds")}</span>
    <button type="button" role="switch" aria-checked={on} aria-labelledby={labelId} onClick={toggle}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none ${on ? "bg-ink" : "bg-line"}`}>
      <span aria-hidden="true" className={`inline-block size-5 rounded-full bg-canvas shadow-sm transition-transform duration-200 motion-reduce:transition-none ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  </div>;
}
