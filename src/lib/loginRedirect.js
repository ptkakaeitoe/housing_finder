// Helpers for sending signed-out visitors to /login and back again.

// Only same-origin relative paths: "/x", never "//host", "/\host" or schemes.
export function safeNextPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  if (typeof window !== "undefined") {
    try {
      if (new URL(value, window.location.origin).origin !== window.location.origin) return null;
    } catch { return null; }
  }
  return value;
}

export function currentPath() {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search}`;
}

// "/login?next=<path>" for the given path (defaults to the current page).
export function loginHref(path = currentPath()) {
  const next = safeNextPath(path);
  return next && !next.startsWith("/login") ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
