/**
 * Hub registry.
 *
 * Hub ids are persisted on users, cohorts, curricula and invitations. Keep
 * these ids in sync with the seeded Hub rows in the hub-tenancy migration.
 */
export type HubBrand = {
  id: string;
  name: string;
  city: string;
  subtitle: string;
  systemName: string;
  tagline: string;
  logo: string;
  accent: { from: string; mid: string; to: string };
  fontFamily?: string;
};

export const APP_NAME = "Dev App";
export const UNCOMMON_WORDMARK = "/uncommon-logo-B80_Lqbl%20(1).png";
export const HUB_COOKIE = "uhms_hub";
export const HUB_COOKIE_MAX_AGE = 60 * 60 * 24 * 180;
export const ALL_HUBS_FILTER = "all";
export const DEFAULT_HUB_ID = "vincent-bohlen-victoria-falls";

const defaultAccent = {
  from: "rgba(213,229,255,0.78)",
  mid: "rgba(240,246,255,0.62)",
  to: "rgba(255,231,222,0.55)",
};

function hub(id: string, name: string, city: string): HubBrand {
  return {
    id,
    name,
    city,
    subtitle: `${city} · Innovation Hub`,
    systemName: APP_NAME,
    tagline: `Learning, programmes and progress at ${name}.`,
    logo: "/dev-app-192.png",
    accent: defaultAccent,
  };
}

const VINCENT_BOHLEN_HUB = hub(
  DEFAULT_HUB_ID,
  "Vincent Bohlen Innovation Hub",
  "Victoria Falls",
);

export const HUBS: readonly HubBrand[] = [
  hub("nicki-keszler-harare", "Nicki Keszler Innovation Hub", "Harare"),
  hub("dzikwa-trust-harare", "Dzikwa Trust Innovation Hub", "Harare"),
  hub("mufakose-harare", "Mufakose Innovation Hub", "Harare"),
  hub("warren-park-harare", "Warren Park Innovation Hub", "Harare"),
  hub("kambuzuma-harare", "Kambuzuma Innovation Hub", "Harare"),
  hub("mbore-harare", "Mbore Innovation Hub", "Harare"),
  hub("nedbank-bulawayo", "Nedbank Innovation Hub", "Bulawayo"),
  VINCENT_BOHLEN_HUB,
  hub("gwayi-matabeleland-north", "Gwayi Innovation Hub", "Matabeleland North"),
  hub("jafuta-victoria-falls", "Jafuta Innovation Hub", "Victoria Falls"),
  hub("gokwe", "Gokwe Innovation Hub", "Gokwe"),
  hub("chitungwiza", "Chitungwiza Innovation Hub", "Chitungwiza"),
  hub("sizinda-bulawayo", "Sizinda Innovation Hub", "Bulawayo"),
];

export const DEFAULT_HUB = VINCENT_BOHLEN_HUB;

export function findHub(id: string | null | undefined): HubBrand {
  return HUBS.find((entry) => entry.id === id) ?? DEFAULT_HUB;
}

export function isHubId(id: string): boolean {
  return HUBS.some((entry) => entry.id === id);
}
