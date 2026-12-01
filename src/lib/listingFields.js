export function getLocalizedTitle(listing, locale) {
  return listing?.[`title_${locale}`] || listing?.title || "";
}

export function getLocalizedDescription(listing, locale) {
  return listing?.[`description_${locale}`] || listing?.description || "";
}

// Embedded admin review for a listing query: select("..., listing_reviews(status)").
// PostgREST returns one object for this one-to-one relation; accept an array too.
export const LISTING_REVIEW_EMBED = "listing_reviews(status)";
export function isListingVerified(listing) {
  const review = Array.isArray(listing?.listing_reviews) ? listing.listing_reviews[0] : listing?.listing_reviews;
  return review?.status === "approved";
}

// Mirrors listing_poster(): a landlord is verified when an approved verification was
// decided after their last profile rename. Needs landlord(name_changed_at, verification_requests(...)).
export function isLandlordVerified(landlord) {
  const renamedAt = landlord?.name_changed_at ? Date.parse(landlord.name_changed_at) : -Infinity;
  return (landlord?.verification_requests ?? []).some((request) =>
    request.status === "approved" && Date.parse(request.reviewed_at ?? request.created_at) >= renamedAt);
}
