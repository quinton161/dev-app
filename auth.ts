import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";

import { UserRole } from "@/src/generated/prisma/enums";
import { DEFAULT_HUB, isHubId } from "@/src/lib/hubs";
import { prisma } from "@/src/lib/prisma";

function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    Object.values(UserRole).some((role) => role === value)
  );
}

/**
 * Reads the signing secret, tolerating the two things that break a pasted
 * dashboard value: a trailing newline and surrounding quotes from .env syntax.
 */
function authSecret() {
  const raw = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!raw) {
    return undefined;
  }

  const cleaned = raw.trim().replace(/^["']|["']$/g, "").trim();
  return cleaned || undefined;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: authSecret(),
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 8,
  },
  pages: {
    signIn: "/login",
    // Without this, any server-side auth error renders Auth.js's generic
    // "There is a problem with the server configuration" page instead of
    // returning the error code to our own login screen.
    error: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        hubId: { label: "Hub", type: "text" },
      },
      async authorize(credentials) {
        const identifier =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";
        const password =
          typeof credentials?.password === "string"
            ? credentials.password
            : "";
        const hubId =
          typeof credentials?.hubId === "string" &&
          isHubId(credentials.hubId)
            ? credentials.hubId
            : DEFAULT_HUB.id;
        if (!identifier || !password) {
          return null;
        }

        // Sign-in accepts either the verified email address or the optional username.
        const user = await prisma.user.findFirst({
          where: {
            OR: [{ email: identifier }, { username: identifier }],
          },
        });

        if (
          !user ||
          !user.isActive ||
          user.registrationStatus === "REJECTED" ||
          (user.hubId !== hubId && user.role !== UserRole.SUPER_ADMIN)
        ) {
          return null;
        }

        const passwordIsValid = await bcrypt.compare(
          password,
          user.passwordHash,
        );

        if (!passwordIsValid) {
          return null;
        }

        return {
          id: user.id,
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          role: user.role,
          hubId: user.hubId,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      const userId =
        typeof user?.id === "string"
          ? user.id
          : typeof token.id === "string"
            ? token.id
            : token.sub;

      if (typeof userId !== "string") {
        return null;
      }

      const [currentUser] = await prisma.$queryRaw<
        Array<{
          id: string;
          firstName: string;
          lastName: string;
          email: string;
          hubId: string;
          role: string;
          isActive: boolean;
          mustChangePassword: boolean;
        }>
      >`
        SELECT
          "id",
          "firstName",
          "lastName",
          "email",
          "hubId",
          "role",
          "isActive",
          "mustChangePassword"
        FROM "User"
        WHERE "id" = ${userId}
        LIMIT 1
      `;

      if (!currentUser?.isActive || !isUserRole(currentUser.role)) {
        return null;
      }

      token.id = currentUser.id;
      token.name = `${currentUser.firstName} ${currentUser.lastName}`;
      token.email = currentUser.email;
      token.hubId = currentUser.hubId;
      token.role = currentUser.role;
      token.mustChangePassword = currentUser.mustChangePassword;

      return token;
    },
    async session({ session, token }) {
      if (
        !session.user ||
        typeof token.id !== "string" ||
        typeof token.hubId !== "string" ||
        !isUserRole(token.role) ||
        typeof token.mustChangePassword !== "boolean"
      ) {
        throw new Error("Invalid authentication session");
      }

      session.user.id = token.id;
      session.user.hubId = token.hubId;
      session.user.role = token.role;
      session.user.mustChangePassword = token.mustChangePassword;
      return session;
    },
  },
});
