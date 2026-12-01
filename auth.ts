import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import type { Session } from "next-auth";
import { or } from "@prisma/orm-postgres/orm-client";

import { UserRole } from "@/src/lib/enums";
import { composerInput, db } from "@/src/lib/prisma";

function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    Object.values(UserRole).some((role) => role === value)
  );
}

/**
 * Builds the NextAuth instance on first use — never at module scope, because
 * Next.js imports route modules while collecting build output, where the
 * runtime environment does not exist and `service.input()` cannot run.
 */
function createAuth() {
  return NextAuth({
    secret: composerInput().authSecret.expose(),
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
          if (!identifier || !password) {
            return null;
          }

          // Sign-in accepts either the verified email address or the optional username.
          const user = await db.orm.public.User.where((u) =>
            or(u.email.eq(identifier), u.username.eq(identifier)),
          ).first();

          if (
            !user ||
            !user.isActive ||
            user.registrationStatus === "REJECTED"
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

        const currentUser = await db.orm.public.User
          .select(
            "id",
            "firstName",
            "lastName",
            "email",
            "role",
            "isActive",
            "mustChangePassword",
          )
          .first({ id: userId });

        if (!currentUser?.isActive || !isUserRole(currentUser.role)) {
          return null;
        }

        token.id = currentUser.id;
        token.name = `${currentUser.firstName} ${currentUser.lastName}`;
        token.email = currentUser.email;
        token.role = currentUser.role;
        token.mustChangePassword = currentUser.mustChangePassword;

        return token;
      },
      async session({ session, token }) {
        if (
          !session.user ||
          typeof token.id !== "string" ||
          !isUserRole(token.role) ||
          typeof token.mustChangePassword !== "boolean"
        ) {
          throw new Error("Invalid authentication session");
        }

        session.user.id = token.id;
        session.user.role = token.role;
        session.user.mustChangePassword = token.mustChangePassword;
        return session;
      },
    },
  });
}

type NextAuthInstance = ReturnType<typeof createAuth>;

let instance: NextAuthInstance | undefined;

function nextAuth(): NextAuthInstance {
  instance ??= createAuth();
  return instance;
}

/** The NextAuth route handlers (GET and POST), built on first request. */
export function handlers(): NextAuthInstance["handlers"] {
  return nextAuth().handlers;
}

/** The session for the current request, if any. */
export async function auth(): Promise<Session | null> {
  return (nextAuth().auth as unknown as () => Promise<Session | null>)();
}

/** Signs the user out. */
export async function signOut(...args: unknown[]): Promise<void> {
  await (nextAuth().signOut as unknown as (...a: unknown[]) => unknown)(...args);
}

/** Starts a sign-in flow from the server. */
export async function signIn(...args: unknown[]): Promise<void> {
  await (nextAuth().signIn as unknown as (...a: unknown[]) => unknown)(...args);
}
