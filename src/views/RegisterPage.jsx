"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import AuthLayout from "../components/AuthLayout";
import { AuthField, AuthPasswordField, AuthNotice, AuthSubmit } from "../components/AuthControls";
import { authSubmitClassName } from "./authStyles";
import { requireSupabase } from "../lib/supabase";
import { useLocale } from "../lib/i18n/LocaleContext";
import { isValidPhone, normalizePhone } from "../lib/phone";
import { playSound } from "../lib/sounds";

export default function RegisterPage() {
  const { t } = useLocale();
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [phoneInvalid, setPhoneInvalid] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const form = new FormData(event.currentTarget);
    if (!isValidPhone(form.get("phone"))) {
      setPhoneInvalid(true);
      setError(t("auth.phoneInvalid"));
      event.currentTarget.elements.phone.focus();
      return;
    }
    if (form.get("password") !== form.get("confirmPassword")) {
      setMismatch(true);
      setError(t("auth.passwordsNoMatch"));
      event.currentTarget.elements.confirmPassword.focus();
      return;
    }
    setBusy(true);
    try {
      const { data, error: authError } = await requireSupabase().auth.signUp({
        email: form.get("email"), password: form.get("password"),
        options: { data: { full_name: form.get("fullName"), role: form.get("role"), phone: normalizePhone(form.get("phone")) } },
      });
      if (authError) throw authError;
      playSound("success");
      if (data.session) router.push(form.get("role") === "landlord" ? "/landlord" : "/");
      else setMessage(t("auth.accountCreatedCheckEmail"));
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <AuthLayout mode="register" title={t("auth.registerTitle")} landlord={role === "landlord"} showAccountSwitch={!message}>
    {message ? <div className="grid gap-6">
      <AuthNotice success>{message}</AuthNotice>
      <Link href="/login" className={authSubmitClassName}>{t("common.signIn")}<span aria-hidden="true">→</span></Link>
    </div> : <form onSubmit={handleSubmit} aria-busy={busy} onInput={() => { setError(""); setMismatch(false); setPhoneInvalid(false); }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-5 lg:gap-2.5">
        <AuthNotice id="register-error">{error}</AuthNotice>
        <AuthField compact id="register-fullName" name="fullName" label={t("auth.fullName")} autoComplete="name" required />
        <AuthField compact id="register-email" name="email" type="email" label={t("auth.emailAddress")} autoComplete="email" required />
        <AuthField compact id="register-phone" name="phone" type="tel" inputMode="tel" label={t("auth.phoneNumber")} placeholder={t("auth.phonePlaceholder")} autoComplete="tel" required
          aria-invalid={phoneInvalid || undefined} aria-describedby={phoneInvalid ? "register-error" : undefined} />
        {/* Passwords share a row from small screens up, so the extra phone field doesn't make the form taller. */}
        <div className="grid min-w-0 gap-5 sm:grid-cols-2 sm:gap-x-4 lg:gap-y-2.5">
          <AuthPasswordField compact id="register-password" name="password" label={t("auth.password")} autoComplete="new-password" required />
          <AuthPasswordField compact id="register-confirmPassword" name="confirmPassword" label={t("auth.confirmPassword")} autoComplete="new-password" required
            aria-invalid={mismatch || undefined} aria-describedby={mismatch ? "register-error" : undefined} />
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 w-full text-left text-xs font-medium leading-4 sm:text-[13px] sm:leading-5 lg:mb-1 lg:text-xs lg:leading-4">{t("auth.accountType")}</legend>
          <div className="flex flex-wrap justify-start gap-x-8 gap-y-1">
            {["student", "landlord"].map((value) => <label key={value} className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-muted transition-colors hover:text-ink has-[:checked]:text-ink motion-reduce:transition-none lg:min-h-11">
              <input type="radio" name="role" value={value} required checked={role === value} onChange={() => setRole(value)} className="size-4 shrink-0 accent-ink" />
              {t(`common.role.${value}`)}
            </label>)}
          </div>
        </fieldset>
        <label className="flex min-h-10 cursor-pointer items-start gap-2.5 text-left text-xs leading-5 text-muted sm:min-h-11 sm:gap-3">
          <input type="checkbox" name="terms" required className="mt-0.5 size-4 shrink-0 accent-ink" />
          <span>{t("auth.agreeTerms")}</span>
        </label>
        <AuthSubmit busy={busy}>{t(busy ? "auth.creatingAccount" : "auth.createAccountButton")}</AuthSubmit>
      </fieldset>
    </form>}
  </AuthLayout>;
}
