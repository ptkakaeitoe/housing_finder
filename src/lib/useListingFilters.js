"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { distanceKm, getUniversity, listingUniversity } from "./universities";
import { getLocalizedDescription, getLocalizedTitle } from "./listingFields";

// Filter state name -> URL query parameter.
const PARAMS = {
  search: "q",
  universitySlug: "university",
  type: "type",
  minRent: "min",
  maxRent: "max",
  leaseMax: "lease",
  maxDistanceKm: "distance",
};
const FIELDS = Object.keys(PARAMS);
// Free-text fields wait for typing to pause before touching the URL/results.
const DEBOUNCED_FIELDS = new Set(["search", "minRent", "maxRent"]);
const DEBOUNCE_MS = 300;
// With a university selected but no distance chosen, homes tagged to that
// university or within this radius of it are shown.
export const DEFAULT_UNIVERSITY_RADIUS_KM = 15;

const EMPTY = Object.fromEntries(FIELDS.map((field) => [field, ""]));

function readFilters(params) {
  return Object.fromEntries(FIELDS.map((field) => [field, params.get(PARAMS[field]) ?? ""]));
}

function filtersToQuery(filters) {
  const params = new URLSearchParams();
  for (const field of FIELDS) if (filters[field]) params.set(PARAMS[field], filters[field]);
  return params.toString();
}

// Distance from a listing to the selected university, or to its own
// tagged/nearest campus when none is selected.
export function listingDistance(listing, university) {
  if (!university) return listingUniversity(listing);
  if (!Number.isFinite(listing.latitude) || !Number.isFinite(listing.longitude)) return null;
  return { university, distanceKm: distanceKm(listing.latitude, listing.longitude, university.latitude, university.longitude) };
}

export function filterListings(listings, filters, locale) {
  const { search, type, minRent, maxRent, leaseMax, maxDistanceKm, universitySlug } = filters;
  const university = getUniversity(universitySlug);
  const needle = search.trim().toLowerCase();
  return listings.filter((listing) => {
    if (needle && !`${listing.title} ${listing.address} ${listing.description} ${getLocalizedTitle(listing, locale)} ${getLocalizedDescription(listing, locale)}`.toLowerCase().includes(needle)) return false;
    if (type && listing.property_type !== type) return false;
    if (minRent && Number(listing.monthly_rent) < Number(minRent)) return false;
    if (maxRent && Number(listing.monthly_rent) > Number(maxRent)) return false;
    if (leaseMax && listing.lease_duration_months && listing.lease_duration_months > Number(leaseMax)) return false;
    const distance = listingDistance(listing, university)?.distanceKm ?? Infinity;
    if (maxDistanceKm && distance > Number(maxDistanceKm)) return false;
    if (university && !maxDistanceKm && listing.university_id !== university.id && distance > DEFAULT_UNIVERSITY_RADIUS_KM) return false;
    return true;
  });
}

// Explore/map filters, mirrored into the URL query string so they survive
// navigation (map <-> list <-> room and back) and can be shared. The inputs
// use local state so typing stays responsive; the URL is updated with
// router.replace (no history entries, no scroll).
export function useListingFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlQuery = filtersToQuery(readFilters(searchParams));
  const [filters, setFilters] = useState(() => readFilters(searchParams));
  // Filters actually applied to results: text fields lag behind typing.
  const [applied, setApplied] = useState(filters);
  const filtersRef = useRef(filters);
  const lastWritten = useRef(urlQuery);
  const timer = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    const next = filtersRef.current;
    setApplied(next);
    const query = filtersToQuery(next);
    if (query === lastWritten.current) return;
    lastWritten.current = query;
    // Keep unrelated params (e.g. ?listing= on the map).
    const params = new URLSearchParams(window.location.search);
    for (const field of FIELDS) params.delete(PARAMS[field]);
    for (const [key, value] of new URLSearchParams(query)) params.set(key, value);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router]);

  // Back/forward or a link changed the URL: adopt its filters.
  useEffect(() => {
    if (urlQuery === lastWritten.current) return;
    lastWritten.current = urlQuery;
    clearTimeout(timer.current);
    timer.current = null;
    const next = readFilters(new URLSearchParams(urlQuery));
    filtersRef.current = next;
    setFilters(next);
    setApplied(next);
  }, [urlQuery]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const update = useCallback((patch) => {
    const next = { ...filtersRef.current, ...patch };
    filtersRef.current = next;
    setFilters(next);
    const debounce = Object.keys(patch).every((field) => DEBOUNCED_FIELDS.has(field));
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, debounce ? DEBOUNCE_MS : 0);
  }, [flush]);

  const setters = useMemo(() => Object.fromEntries(FIELDS.map((field) => [
    `set${field[0].toUpperCase()}${field.slice(1)}`,
    (value) => update({ [field]: value }),
  ])), [update]);

  const clearAll = useCallback(() => update(EMPTY), [update]);

  return {
    filters,
    applied,
    ...setters,
    clearAll,
    hasFilters: FIELDS.some((field) => filters[field]),
    selectedUniversity: getUniversity(applied.universitySlug),
    // Filter-only query string ("" or "q=..&type=.."), for links between
    // explore, map and room pages.
    queryString: filtersToQuery(filters),
  };
}

export function withQuery(path, queryString) {
  if (!queryString) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${queryString}`;
}

// Filter-only query string from any URLSearchParams (drops unrelated params).
export function filterQueryFrom(searchParams) {
  return filtersToQuery(readFilters(searchParams));
}
