import type { Metadata } from "next";
import { cookies } from "next/headers";
import { APP_NAME, HUB_COOKIE, findHub } from "@/src/lib/hubs";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: `Sign in · ${APP_NAME}`,
};

// The hub choice and the error banner come from the request, so render per
// request instead of streaming a Suspense fallback that waits on hydration.
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const [{ error }, cookieStore] = await Promise.all([searchParams, cookies()]);
  const hub = findHub(cookieStore.get(HUB_COOKIE)?.value);

  return (
    <LoginForm
      hub={hub}
      authError={typeof error === "string" ? error : undefined}
    />
  );
}
