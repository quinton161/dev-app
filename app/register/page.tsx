import type { Metadata } from "next";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Create your account · Uncommon Hub",
};

// The invite code arrives in the query string, so render per request rather
// than streaming a Suspense fallback that waits on client hydration.
export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  const { invite } = await searchParams;

  return (
    <RegisterForm invite={typeof invite === "string" ? invite : undefined} />
  );
}
