import { redirect } from "next/navigation";
import type { UserRole } from "@/src/generated/prisma/enums";
import { auth } from "../../auth";

export async function requireRole(allowedRoles: UserRole[]) {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (!allowedRoles.includes(session.user.role)) {
    redirect("/unauthorized");
  }

  if (session.user.mustChangePassword) {
    redirect("/account/change-password");
  }

  return session;
}
