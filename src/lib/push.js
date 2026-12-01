"use client";

import { supabase } from "./supabase";

// Browser side of push notifications: subscribe this device, remove it, and ask the
// server to send event notifications. Server routes: /api/push/subscribe, /api/notify.

export function pushSupport() {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios && !standalone ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "supported";
}

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` };
}

function base64UrlToBytes(value) {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

// The service worker is only registered in production builds (ServiceWorkerRegistration).
async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function currentSubscription() {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush(locale) {
  const reg = await registration();
  if (!reg) throw new Error("no-service-worker");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "denied" : "dismissed");
  const subscription = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""),
  });
  const response = await fetch("/api/push/subscribe", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ subscription: subscription.toJSON(), locale }) });
  if (!response.ok) throw new Error("save-failed");
  return subscription;
}

export async function disablePush() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await fetch("/api/push/subscribe", { method: "DELETE", headers: await authHeaders(), body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => {});
  await subscription.unsubscribe();
}

// Call before signing out so a shared device stops receiving this account's notifications.
export async function removePushOnSignOut() {
  try { if ("serviceWorker" in navigator) await disablePush(); } catch { /* signing out must not fail because of this */ }
}

// Fire-and-forget: notifications are a convenience, never a reason for an action to fail.
export function notify(event, id) {
  authHeaders()
    .then((headers) => fetch("/api/notify", { method: "POST", headers, body: JSON.stringify({ event, id }) }))
    .catch((error) => console.warn("Notification not sent:", error.message));
}

export async function sendTestNotification() {
  const response = await fetch("/api/notify", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ event: "test" }) });
  if (!response.ok) throw new Error("send-failed");
}
