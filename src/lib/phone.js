// Phone numbers are stored as digits with an optional leading "+", matching the
// profiles.phone check constraint (8–15 digits). People may type spaces, dashes,
// dots or brackets; those are removed before validating and saving.
export function normalizePhone(value) {
  return String(value ?? "").trim().replace(/[\s().-]/g, "");
}

export function isValidPhone(value) {
  return /^\+?[0-9]{8,15}$/.test(normalizePhone(value));
}
