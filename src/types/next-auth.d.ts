import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/src/lib/enums";

declare module "next-auth" {
  interface User {
    role: UserRole;
    mustChangePassword: boolean;
  }

  interface Session {
    user: {
      id: string;
      role: UserRole;
      mustChangePassword: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: UserRole;
    mustChangePassword?: boolean;
  }
}
