import { createHash, randomBytes } from "node:crypto";

export const INVITATION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/** Opaque, URL-safe token. Only its SHA-256 hash is stored. */
export function generateToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Human-typable code such as STU-7KQ4MD or INS-9F2XPB. */
export function generateCode(prefix: string, length = 6) {
  const bytes = randomBytes(length);
  let code = "";

  for (let index = 0; index < length; index += 1) {
    code += CODE_ALPHABET[bytes[index]! % CODE_ALPHABET.length];
  }

  return `${prefix}-${code}`;
}

export function splitFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] ?? "";
  const lastName = parts.slice(1).join(" ");

  return {
    firstName,
    // A single-word name is stored as both names so every screen has a value.
    lastName: lastName.length > 0 ? lastName : firstName,
  };
}

export function maskEmail(email: string) {
  const [local, domain] = email.split("@");

  if (!local || !domain) {
    return "your email address";
  }

  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"•".repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

/** Dial codes offered on the registration form, with their IANA country names. */
export const DIAL_CODES: Array<{ code: string; country: string }> = [
  { code: "+263", country: "Zimbabwe" },
  { code: "+27", country: "South Africa" },
  { code: "+260", country: "Zambia" },
  { code: "+267", country: "Botswana" },
  { code: "+264", country: "Namibia" },
  { code: "+258", country: "Mozambique" },
  { code: "+255", country: "Tanzania" },
  { code: "+254", country: "Kenya" },
  { code: "+256", country: "Uganda" },
  { code: "+234", country: "Nigeria" },
  { code: "+233", country: "Ghana" },
  { code: "+20", country: "Egypt" },
  { code: "+44", country: "United Kingdom" },
  { code: "+353", country: "Ireland" },
  { code: "+33", country: "France" },
  { code: "+49", country: "Germany" },
  { code: "+31", country: "Netherlands" },
  { code: "+32", country: "Belgium" },
  { code: "+34", country: "Spain" },
  { code: "+39", country: "Italy" },
  { code: "+351", country: "Portugal" },
  { code: "+41", country: "Switzerland" },
  { code: "+46", country: "Sweden" },
  { code: "+47", country: "Norway" },
  { code: "+45", country: "Denmark" },
  { code: "+358", country: "Finland" },
  { code: "+48", country: "Poland" },
  { code: "+90", country: "Türkiye" },
  { code: "+971", country: "United Arab Emirates" },
  { code: "+966", country: "Saudi Arabia" },
  { code: "+974", country: "Qatar" },
  { code: "+91", country: "India" },
  { code: "+92", country: "Pakistan" },
  { code: "+880", country: "Bangladesh" },
  { code: "+86", country: "China" },
  { code: "+81", country: "Japan" },
  { code: "+82", country: "South Korea" },
  { code: "+65", country: "Singapore" },
  { code: "+60", country: "Malaysia" },
  { code: "+62", country: "Indonesia" },
  { code: "+63", country: "Philippines" },
  { code: "+61", country: "Australia" },
  { code: "+64", country: "New Zealand" },
  { code: "+1", country: "United States / Canada" },
  { code: "+52", country: "Mexico" },
  { code: "+55", country: "Brazil" },
  { code: "+54", country: "Argentina" },
  { code: "+57", country: "Colombia" },
  { code: "+56", country: "Chile" },
];

/**
 * Stores the phone number in E.164 form (dial code + national significant number).
 * National numbers normally carry a trunk prefix such as the leading 0 in
 * 0771234567, which is dropped when dialling internationally. Italy (+39) is
 * the exception where the leading zero is part of the number itself.
 */
export function normalizePhone(dialCode: string, nationalNumber: string) {
  const dial = dialCode.trim();
  const digits = nationalNumber.replace(/[^\d]/g, "");
  const national = dial === "+39" ? digits : digits.replace(/^0+/, "");

  if (!/^\+\d{1,4}$/.test(dial) || !/^\d{6,14}$/.test(national)) {
    return null;
  }

  return {
    e164: `${dial}${national}`,
    country: dial,
  };
}
