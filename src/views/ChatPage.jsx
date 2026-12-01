"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Avatar from "../components/Avatar";
import { publicContainerClassName, publicPageLinkClassName } from "../components/layoutStyles";
import { supabase } from "../lib/supabase";
import { getLocalizedTitle } from "../lib/listingFields";
import { useLocale } from "../lib/i18n/LocaleContext";
import { INTL_LOCALES } from "../lib/i18n/config";
import { loginHref } from "../lib/loginRedirect";
import { notify } from "../lib/push";
import { playSound } from "../lib/sounds";

// Conversation between the student and the landlord of one viewing request. Sending is
// allowed once the landlord has accepted; new messages arrive live through Supabase Realtime.
export default function ChatPage() {
  const { id } = useParams();
  const { t, locale } = useLocale();
  const [state, setState] = useState("loading"); // loading | signed-out | unavailable | ready
  const [userId, setUserId] = useState(null);
  const [request, setRequest] = useState(null);
  const [partner, setPartner] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listEnd = useRef(null);
  const sendMerge = useRef(() => {});

  useEffect(() => {
    if (!supabase || !id) return;
    let active = true;
    let channel;
    let me = null;
    const known = new Set();
    // Adds messages not already shown; plays the arrival sound for the other person's.
    function merge(incoming, { announce = false } = {}) {
      const fresh = incoming.filter((message) => !known.has(message.id));
      if (!fresh.length) return;
      fresh.forEach((message) => known.add(message.id));
      if (announce && fresh.some((message) => message.sender_id !== me)) playSound("receive");
      setMessages((current) => [...current, ...fresh].sort((a, b) => a.created_at.localeCompare(b.created_at)));
    }
    async function loadRequest() {
      const { data } = await supabase.from("viewing_requests").select("id,status,preferred_at,student_id,listings(id,title,title_th,title_my,title_zh)").eq("id", id).maybeSingle();
      return data;
    }
    // When the installed app comes back from the background or the network returns, the live
    // connection may have missed messages, so fetch anything new and the latest status.
    async function catchUp() {
      if (!active || document.visibilityState !== "visible") return;
      const [latest, { data }] = await Promise.all([
        loadRequest(),
        supabase.from("viewing_messages").select("id,sender_id,body,created_at").eq("request_id", id).order("created_at").limit(500),
      ]);
      if (!active) return;
      if (latest) setRequest(latest);
      merge(data ?? [], { announce: true });
    }
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) { setState("signed-out"); return; }
      me = user.id;
      setUserId(user.id);
      const [requestData, partnerResult, messageResult] = await Promise.all([
        loadRequest(),
        supabase.rpc("viewing_chat_partner", { request: id }),
        supabase.from("viewing_messages").select("id,sender_id,body,created_at").eq("request_id", id).order("created_at").limit(500),
      ]);
      if (!active) return;
      if (!requestData || partnerResult.error || !partnerResult.data?.length) { setState("unavailable"); return; }
      setRequest(requestData);
      setPartner(partnerResult.data[0]);
      merge(messageResult.data ?? []);
      setState("ready");
      channel = supabase.channel(`chat-${id}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "viewing_messages", filter: `request_id=eq.${id}` }, ({ new: message }) => merge([message], { announce: document.visibilityState === "visible" }))
        .subscribe();
    })();
    document.addEventListener("visibilitychange", catchUp);
    window.addEventListener("online", catchUp);
    sendMerge.current = (message) => merge([message]);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", catchUp);
      window.removeEventListener("online", catchUp);
      if (channel) supabase.removeChannel(channel);
    };
  }, [id]);

  useEffect(() => { listEnd.current?.scrollIntoView({ block: "end" }); }, [messages.length, state]);

  async function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true); setError("");
    const { data, error: sendError } = await supabase.from("viewing_messages").insert({ request_id: id, body }).select("id,sender_id,body,created_at").single();
    setSending(false);
    if (sendError) { setError(t("chat.sendError")); return; }
    setDraft("");
    sendMerge.current(data);
    playSound("send");
    notify("message", data.id);
  }

  const isStudent = request && userId === request.student_id;
  const backHref = isStudent ? "/appointments" : "/landlord-appointments";
  const canSend = request?.status === "accepted";
  const intl = INTL_LOCALES[locale] ?? locale;
  const time = (value) => new Date(value).toLocaleTimeString(intl, { hour: "numeric", minute: "2-digit" });
  const day = (value) => new Date(value).toLocaleDateString(intl, { weekday: "short", month: "short", day: "numeric" });

  if (state !== "ready") return <main className={`${publicContainerClassName} py-10 text-ink`}>
    {state === "loading" ? <p role="status" className="text-sm text-muted">{t("common.loading")}</p>
    : state === "signed-out" ? <Link href={loginHref()} className={publicPageLinkClassName}>{t("common.signIn")}</Link>
    : <><p className="text-base text-ink">{t("chat.unavailable")}</p><Link href="/" className={`mt-4 ${publicPageLinkClassName}`}>{t("notFound.exploreHomes")}</Link></>}
  </main>;

  // Fills the screen below the header (and above the phone's bottom navigation) so the
  // message box sits at the bottom even when the conversation is short.
  return <main className={`${publicContainerClassName} flex min-h-[calc(100dvh-68px-6rem-env(safe-area-inset-bottom))] max-w-3xl flex-col pt-4 text-ink sm:pt-8 md:min-h-[calc(100dvh-80px)]`}>
    <header className="flex items-center gap-3 border-b border-line pb-4">
      <Link href={backHref} aria-label={t("chat.back")} className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ink">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
      </Link>
      <Avatar seed={partner.partner_id} className="size-10" />
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold">{partner.full_name || t("chat.someone")}</h1>
        <p className="truncate text-xs text-muted">
          {request.listings && <Link href={`/rooms/${request.listings.id}`} className="hover:text-ink hover:underline hover:underline-offset-4">{getLocalizedTitle(request.listings, locale)}</Link>}
          {" · "}{day(request.preferred_at)} {time(request.preferred_at)}
        </p>
      </div>
    </header>

    <ol aria-live="polite" aria-label={t("chat.messages")} className="flex min-h-[40dvh] flex-1 flex-col gap-2 py-5">
      {messages.length === 0 && <li className="m-auto max-w-xs text-center text-sm text-muted">{canSend ? t("chat.empty") : t("chat.notAccepted")}</li>}
      {messages.map((message, index) => {
        const mine = message.sender_id === userId;
        const newDay = index === 0 || day(messages[index - 1].created_at) !== day(message.created_at);
        return <li key={message.id} className="flex flex-col">
          {newDay && <p className="my-3 text-center text-xs text-muted">{day(message.created_at)}</p>}
          <div className={`flex max-w-[80%] flex-col ${mine ? "items-end self-end" : "items-start self-start"}`}>
            <p className={`rounded-2xl px-3.5 py-2 text-sm leading-6 whitespace-pre-wrap break-words ${mine ? "rounded-br-md bg-ink text-canvas" : "rounded-bl-md bg-surface-muted text-ink"}`}>{message.body}</p>
            <time dateTime={message.created_at} className="mt-1 px-1 text-[11px] text-muted tabular-nums">{time(message.created_at)}</time>
          </div>
        </li>;
      })}
      <li ref={listEnd} aria-hidden="true" />
    </ol>

    {/* Stays above the phone's bottom navigation while scrolling the conversation. */}
    <form onSubmit={send} className="sticky bottom-[calc(4.5rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-line bg-canvas/95 px-5 py-3 backdrop-blur-lg sm:mx-0 sm:px-0 md:bottom-0">
      {error && <p role="alert" className="mb-2 text-xs text-accent">{error}</p>}
      {canSend ? <div className="flex items-end gap-2">
        <label htmlFor="chat-message" className="sr-only">{t("chat.placeholder")}</label>
        <textarea id="chat-message" rows={1} maxLength={2000} value={draft} placeholder={t("chat.placeholder")}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event); }}
          className="max-h-32 min-h-12 flex-1 resize-none rounded-lg border border-line bg-transparent px-3 py-3 text-base leading-6 text-ink outline-none [field-sizing:content] placeholder:text-muted focus:border-ink focus:ring-1 focus:ring-ink" />
        <button type="submit" disabled={sending || !draft.trim()} aria-label={t("chat.send")} className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-ink text-canvas hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
        </button>
      </div> : <p className="text-sm text-muted">{t("chat.notAccepted")}</p>}
    </form>
  </main>;
}
