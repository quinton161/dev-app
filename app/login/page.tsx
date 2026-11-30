import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in · Uncommon Hub",
};

// The error banner comes from the query string, so render per request instead
// of streaming a Suspense fallback that waits on client hydration.
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;

  return <LoginForm authError={typeof error === "string" ? error : undefined} />;
}
