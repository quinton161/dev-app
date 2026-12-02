import type { Metadata } from "next";
import { ResetPasswordForm } from "./reset-password-form";
import { APP_NAME } from "@/src/lib/hubs";

export const metadata: Metadata = {
  title: `Choose a new password · ${APP_NAME}`,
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
