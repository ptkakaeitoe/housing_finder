"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useLocale } from "../lib/i18n/LocaleContext";

export default function Error({ error, retry, reset }) {
  const { t } = useLocale();
  const tryAgain = retry ?? reset;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return <main className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
    <p className="text-sm font-medium text-muted">{t("errorPage.label")}</p>
    <h1 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl text-ink">{t("errorPage.heading")}</h1>
    <div className="mt-7 flex flex-wrap items-center gap-6">
      <button type="button" onClick={() => tryAgain?.()} className="inline-flex text-sm font-semibold text-ink underline underline-offset-4 hover:text-accent">{t("common.retry")}</button>
      <Link href="/" className="inline-flex text-sm font-semibold text-ink underline underline-offset-4 hover:text-accent">{t("notFound.exploreHomes")}</Link>
    </div>
  </main>;
}
