import type { Metadata } from "next";
import { ForgotPasswordForm } from "./forgot-password-form";
import { APP_NAME } from "@/src/lib/hubs";

export const metadata: Metadata = {
  title: `Reset your password · ${APP_NAME}`,
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
