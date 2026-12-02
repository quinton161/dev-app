import type { Metadata } from "next";
import { cookies } from "next/headers";
import { APP_NAME, HUB_COOKIE, findHub } from "@/src/lib/hubs";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: `Create your account · ${APP_NAME}`,
};

// The invite code and hub choice arrive per request, so render dynamically
// rather than streaming a Suspense fallback that waits on client hydration.
export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  const [{ invite }, cookieStore] = await Promise.all([
    searchParams,
    cookies(),
  ]);
  const hub = findHub(cookieStore.get(HUB_COOKIE)?.value);

  return (
    <RegisterForm
      hub={hub}
      invite={typeof invite === "string" ? invite : undefined}
    />
  );
}
