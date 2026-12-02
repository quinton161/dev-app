/**
 * Hub registry.
 *
 * A hub is the organisation (branch, campus, school) a person belongs to. The
 * chosen hub drives the logo, name and accent colours everywhere the person
 * sees the product, so adding a hub is a data change and not a code change:
 * add an entry below, drop its logo in `public/`, and it appears in the picker
 * on the sign-in and registration screens.
 */
export type HubBrand = {
  /** Stable id, stored in the hub cookie and safe to use in URLs. */
  id: string;
  /** Full name shown in headings and the dashboard wordmark. */
  name: string;
  /** Small line under the name in the brand block. */
  subtitle: string;
  /** Long form used in the sign-in badge, e.g. "… Management System". */
  systemName: string;
  /** One line describing the hub, shown under the picker and in the footnote. */
  tagline: string;
  /** Path to the logo, relative to the site root. */
  logo: string;
  /** Brand accent, used for the sign-in panel gradient. */
  accent: { from: string; mid: string; to: string };
  /** Optional font stack; omit to use the app's default fonts. */
  fontFamily?: string;
};

export const HUB_COOKIE = "uhms_hub";
/** Six months: a person should not have to re-pick their hub every visit. */
export const HUB_COOKIE_MAX_AGE = 60 * 60 * 24 * 180;

export const UNCOMMON_HUB: HubBrand = {
  id: "uncommon",
  name: "Uncommon Hub",
  subtitle: "Management System",
  systemName: "Uncommon Hub Management System",
  tagline: "Academic operations, curriculum, cohorts and assessment in one system.",
  logo: "/logo.svg",
  accent: {
    from: "rgba(11,42,111,0.94)",
    mid: "rgba(29,78,216,0.92)",
    to: "rgba(34,211,238,0.82)",
  },
};

/**
 * Every hub people can choose from. Add further hubs here:
 *
 *   { id: "harare", name: "Uncommon Harare", subtitle: "Management System", … }
 *
 * The picker lists these in order.
 */
export const HUBS: readonly HubBrand[] = [UNCOMMON_HUB];

export const DEFAULT_HUB = UNCOMMON_HUB;

/** Resolves a stored hub id, falling back to the default for unknown values. */
export function findHub(id: string | null | undefined): HubBrand {
  return HUBS.find((hub) => hub.id === id) ?? DEFAULT_HUB;
}
