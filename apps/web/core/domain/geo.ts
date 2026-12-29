/* ── Geography domain (R5: state/district coordinator scope enforcement).
   Single source of truth for the states/districts the platform operates in
   (docs/11 §geography; Postgres target keeps the states/districts tables —
   this module is the interim SQLite-era mirror until the migration). ── */

export interface GeoState {
  id: string;
  nameEn: string;
  nameHi: string;
}

export interface GeoDistrict {
  id: string;
  stateId: string;
  nameEn: string;
  nameHi: string;
}

export const GEO_STATES: GeoState[] = [
  { id: "raj", nameEn: "Rajasthan", nameHi: "राजस्थान" },
  { id: "del", nameEn: "Delhi", nameHi: "दिल्ली" },
  { id: "up", nameEn: "Uttar Pradesh", nameHi: "उत्तर प्रदेश" },
  { id: "kar", nameEn: "Karnataka", nameHi: "कर्नाटक" },
  { id: "mah", nameEn: "Maharashtra", nameHi: "महाराष्ट्र" },
];

export const GEO_DISTRICTS: GeoDistrict[] = [
  { id: "raj-jaipur", stateId: "raj", nameEn: "Jaipur", nameHi: "जयपुर" },
  { id: "raj-ajmer", stateId: "raj", nameEn: "Ajmer", nameHi: "अजमेर" },
  { id: "raj-kota", stateId: "raj", nameEn: "Kota", nameHi: "कोटा" },
  { id: "del-new", stateId: "del", nameEn: "New Delhi", nameHi: "नई दिल्ली" },
  { id: "del-east", stateId: "del", nameEn: "East Delhi", nameHi: "पूर्वी दिल्ली" },
  { id: "del-south", stateId: "del", nameEn: "South Delhi", nameHi: "दक्षिणी दिल्ली" },
  { id: "up-lucknow", stateId: "up", nameEn: "Lucknow", nameHi: "लखनऊ" },
  { id: "up-agra", stateId: "up", nameEn: "Agra", nameHi: "आगरा" },
  { id: "up-varanasi", stateId: "up", nameEn: "Varanasi", nameHi: "वाराणसी" },
  { id: "kar-bengaluru", stateId: "kar", nameEn: "Bengaluru", nameHi: "बेंगलुरु" },
  { id: "kar-mysuru", stateId: "kar", nameEn: "Mysuru", nameHi: "मैसूर" },
  { id: "kar-hubli", stateId: "kar", nameEn: "Hubballi", nameHi: "हुबली" },
  { id: "mah-mumbai", stateId: "mah", nameEn: "Mumbai", nameHi: "मुंबई" },
  { id: "mah-pune", stateId: "mah", nameEn: "Pune", nameHi: "पुणे" },
  { id: "mah-nagpur", stateId: "mah", nameEn: "Nagpur", nameHi: "नागपुर" },
];

const STATE_BY_ID = new Map(GEO_STATES.map((s) => [s.id, s]));
const DISTRICT_BY_ID = new Map(GEO_DISTRICTS.map((d) => [d.id, d]));

export function getState(id: string): GeoState | undefined {
  return STATE_BY_ID.get(id);
}

export function getDistrict(id: string): GeoDistrict | undefined {
  return DISTRICT_BY_ID.get(id);
}

export function districtsOf(stateId: string): GeoDistrict[] {
  return GEO_DISTRICTS.filter((d) => d.stateId === stateId);
}

export function isValidStateRef(id: string): boolean {
  return STATE_BY_ID.has(id);
}

export function isValidDistrictRef(id: string): boolean {
  return DISTRICT_BY_ID.has(id);
}

/** State a district belongs to (scope validation: a district scope must sit inside its state). */
export function stateOfDistrict(districtId: string): GeoState | undefined {
  return STATE_BY_ID.get(DISTRICT_BY_ID.get(districtId)?.stateId ?? "");
}

/** "raj-jaipur" → "Jaipur" (en) — for admin chips and audit summaries. */
export function geoLabel(stateId?: string | null, districtId?: string | null): string {
  const d = districtId ? getDistrict(districtId)?.nameEn ?? districtId : null;
  const s = stateId ? getState(stateId)?.nameEn ?? stateId : null;
  if (d && s) return `${s} · ${d}`;
  return d ?? s ?? "—";
}

/** Geography a scoped user may act in, narrowed for form selects (R5 field
 * capture): global → everywhere; a state scope → that state and its
 * districts; a district scope → the parent state in the select with only
 * that district choosable. Mirrors the API's inScope validation — the
 * narrowing is UX, the server always re-validates. */
export function allowedGeoForScopes(
  scopes: { type: string; ref?: string }[],
): { states: GeoState[]; districts: GeoDistrict[] } {
  if (scopes.some((s) => s.type === "global")) {
    return { states: GEO_STATES, districts: GEO_DISTRICTS };
  }
  const stateIds = new Set<string>();
  const districtIds = new Set<string>();
  for (const s of scopes) {
    if (s.type === "state" && s.ref) stateIds.add(s.ref);
    if (s.type === "district" && s.ref) districtIds.add(s.ref);
  }
  const states = GEO_STATES.filter(
    (st) => stateIds.has(st.id) || [...districtIds].some((d) => stateOfDistrict(d)?.id === st.id),
  );
  const districts = GEO_DISTRICTS.filter((d) => stateIds.has(d.stateId) || districtIds.has(d.id));
  return { states, districts };
}
