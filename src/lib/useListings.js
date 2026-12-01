"use client";

import { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "./supabase";
import { LISTING_REVIEW_EMBED } from "./listingFields";

// Columns read by the public explore/map views: HousingCard, map pins and
// results, MapHomeDetails -> ListingInformation (costs, van service,
// CostCalculator), title/description translations and photos. Owner views
// (landlord pages) keep select("*").
export const PUBLIC_LISTING_COLUMNS = [
  "id", "landlord_id",
  "title", "title_th", "title_my", "title_zh",
  "description", "description_th", "description_my", "description_zh",
  "property_type", "monthly_rent", "lease_duration_months", "security_deposit",
  "address", "latitude", "longitude", "university_id",
  "image_path", "image_paths",
  "electricity_billing", "electricity_rate", "water_billing", "water_rate", "internet_billing", "internet_rate",
  "van_service", "van_details",
  LISTING_REVIEW_EMBED,
].join(",");

export function useListings({ owner = false } = {}) {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState("");
  async function refresh() {
    if (!supabase) return;
    setLoading(true);
    setError("");
    let query = supabase.from("listings").select(owner ? `*,${LISTING_REVIEW_EMBED}` : PUBLIC_LISTING_COLUMNS).order("created_at", { ascending: false });
    if (owner) {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setListings([]); setLoading(false); return; }
      query = query.eq("landlord_id", user.id);
    } else query = query.eq("status", "published");
    const { data, error: queryError } = await query;
    setListings(data ?? []);
    setError(queryError?.message ?? "");
    setLoading(false);
  }
  useEffect(() => { refresh(); }, [owner]);
  return { listings, loading, error, refresh };
}
