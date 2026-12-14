// Proponer scroll defaults. Each one is a product decision Emi can flip
// later (spec section 13); keep them here so a change is one line.
export const SUGGESTION_DEFAULTS = {
  /** D2: the iría button replaces "guardar" on the card (3 actions: ✕ · iría · remixar). */
  iriaReplacesSave: true,
  /** D3: a remixing host sees only how many people tapped iría, never their names. */
  hostSeesInterestNames: false,
  /** D4: invites sent to iría people don't count toward the weekly scout invite limit. */
  iriaInvitesCountTowardScoutLimit: false,
  /** D5: types the viewer can only suggest (trip, paid for members) are dealt with "sugerir a organizadores". */
  showSuggestOnlyTypes: true,
  /** D7: iría count that pings hosts. */
  hostInterestThreshold: 5,
  /** D7: at most this many interest pings per host per day. */
  hostPingsPerDay: 1,
  /** D9: no browser location; cards show the neighbourhood. */
  useGeolocation: false,
  /** Counts under this are hidden on the card (1 could identify someone). */
  minVisibleInterestCount: 2,
} as const;

/** Communities have no city column yet; Faro is in Mendoza, the seed venues' city. */
export const SUGGESTIONS_DEFAULT_CITY = "Mendoza";

export const DECK = {
  /** Every Nth slot is a divider card (1-based: slots 6, 12, 18...). */
  dividerEvery: 6,
  /** A venue shows at most once per this many cards. */
  venueWindow: 10,
  /** A venue category at most twice per this many cards, so it isn't all restaurants. */
  categoryWindow: 6,
  categoryMaxPerWindow: 2,
  /** The same idea (template) at most once per this many cards. */
  templateWindow: 4,
  defaultLimit: 10,
  maxLimit: 30,
} as const;

/** Rule-based ranking weights (spec section 5). */
export const RANKING_WEIGHTS = {
  interestMatch: 3,
  attendedTypePerPlan: 0.5,
  attendedTypeCap: 3,
  availabilityFit: 1,
  modalityFit: 1,
  socialProofPerPerson: 0.2,
  socialProofCap: 10,
  dismissSameVenue: 2,
  dismissSameCategory: 1,
  dismissSameType: 1,
  dismissSameWeekday: 0.5,
  /** A dismissal reason doubles the weight of the matching dimension. */
  dismissReasonMultiplier: 2,
  dismissDecayDays: 28,
} as const;

/**
 * Venue quality (lib/suggestions/venue-rank.ts): well-rated places with
 * enough reviews go ahead of the rest. Tune here.
 */
export const VENUE_QUALITY = {
  topRating: 4.3,
  topMinReviews: 50,
  topBoost: 1.5,
  goodRating: 4.0,
  goodMinReviews: 20,
  goodBoost: 0.5,
} as const;

export const SUGGESTION_COPY = {
  suggestToOrganizers: "sugerir a organizadores",
  remix: "remixar",
  iria: "iría",
} as const;
