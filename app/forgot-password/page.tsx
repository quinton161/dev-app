import type { Metadata } from "next";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Reset your password · Uncommon Hub",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
