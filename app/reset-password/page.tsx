import type { Metadata } from "next";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password · Uncommon Hub",
};

// The reset token arrives in the query string, so render per request rather
// than streaming a Suspense fallback that waits on client hydration.
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;

  return (
    <ResetPasswordForm token={typeof token === "string" ? token : undefined} />
  );
}
