"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { playSound } from "./sounds";

// Tracks the current student's saved listing ids so cards can show a filled
// heart without each one querying Supabase separately. Reloads when the
// signed-in user changes, and exposes the account role so callers can hide
// saving from landlords/admins (who have no Saved page).
export function useSavedListings() {
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [userId, setUserId] = useState(null);
  const [role, setRole] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const loadedFor = useRef(undefined);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let sequence = 0;

    async function load(user) {
      const run = ++sequence;
      loadedFor.current = user?.id ?? null;
      setUserId(user?.id ?? null);
      setError("");
      if (!user) { setSavedIds(new Set()); setRole(null); setReady(true); return; }
      setReady(false);
      const [profile, saved] = await Promise.all([
        supabase.from("profiles").select("role").eq("id", user.id).single(),
        supabase.from("saved_listings").select("listing_id").eq("student_id", user.id),
      ]);
      if (!active || run !== sequence) return;
      setRole(profile.data?.role ?? "student");
      if (saved.error) setError(saved.error.message);
      else setSavedIds(new Set((saved.data ?? []).map((row) => row.listing_id)));
      setReady(true);
    }

    supabase.auth.getUser().then(({ data: { user } }) => { if (active) load(user); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      const user = session?.user ?? null;
      if (event !== "USER_UPDATED" && (user?.id ?? null) === loadedFor.current) return;
      // Supabase advises against awaiting its calls inside this callback.
      setTimeout(() => { if (active) load(user); }, 0);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const toggle = useCallback(async (listingId) => {
    if (!supabase || !userId) return;
    const wasSaved = savedIds.has(listingId);
    setSavedIds((prev) => {
      const next = new Set(prev);
      wasSaved ? next.delete(listingId) : next.add(listingId);
      return next;
    });
    const query = wasSaved
      ? supabase.from("saved_listings").delete().eq("listing_id", listingId).eq("student_id", userId)
      : supabase.from("saved_listings").insert({ listing_id: listingId, student_id: userId });
    const { error: saveError } = await query;
    if (!saveError && !wasSaved) playSound("save");
    if (saveError) {
      setError(saveError.message);
      setSavedIds((prev) => {
        const next = new Set(prev);
        wasSaved ? next.add(listingId) : next.delete(listingId);
        return next;
      });
    }
  }, [savedIds, userId]);

  return {
    savedIds,
    toggle,
    ready,
    userId,
    role,
    error,
    reload,
    signedIn: Boolean(userId),
    // Visitors (prompted to sign in) and students can save; landlords/admins can't.
    canSave: ready && (!userId || role === "student"),
  };
}
