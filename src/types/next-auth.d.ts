import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/src/generated/prisma/enums";

declare module "next-auth" {
  interface User {
    role: UserRole;
    hubId: string;
    mustChangePassword: boolean;
  }

  interface Session {
    user: {
      id: string;
      role: UserRole;
      hubId: string;
      mustChangePassword: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: UserRole;
    hubId?: string;
    mustChangePassword?: boolean;
  }
}
