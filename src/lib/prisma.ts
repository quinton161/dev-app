import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/src/generated/prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

/**
 * Hosting integrations create the connection string under several names. Use
 * Prefer the pooled URL supplied by Vercel's Prisma Postgres integration for
 * serverless connections, then fall back to manually configured aliases.
 */
const CONNECTION_STRING_VARIABLES = [
  "DATABASE_URL_POOLED",
  "DATABASE_URL",
  "POSTGRES_URL",
  "PRISMA_DATABASE_URL",
] as const;

function databaseUrl() {
  for (const name of CONNECTION_STRING_VARIABLES) {
    const value = process.env[name]?.trim().replace(/^["']|["']$/g, "").trim();
    if (value) {
      return value;
    }
  }

  return undefined;
}

function createPrismaClient() {
  const connectionString = databaseUrl();

  if (!connectionString) {
    throw new Error("DATABASE_URL is not defined");
  }

  const adapter = new PrismaPg({ connectionString });

  return new PrismaClient({ adapter });
}

function getPrismaClient() {
  globalForPrisma.prisma ??= createPrismaClient();
  return globalForPrisma.prisma;
}

// The client is created on first use rather than at import time. Next.js
// imports route modules while collecting build output, where DATABASE_URL is
// not available, so throwing here would fail the build instead of the request.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getPrismaClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
