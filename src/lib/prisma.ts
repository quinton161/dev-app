import type { Contract } from "@/src/prisma/contract";
import type { PostgresClient } from "@prisma/orm-postgres/runtime";
import service from "../../service.mjs";

export type DbClient = PostgresClient<Contract>;

export type DbBinding = {
  url: string;
  client: DbClient;
};

type ServiceLoad = () => { db: DbBinding };
type ServiceInput = () => { authSecret: { expose(): string } };

const load = service.load as unknown as ServiceLoad;
const input = service.input as unknown as ServiceInput;

let loaded: { db: DbBinding } | undefined;

/**
 * Loads the Composer service's dependencies. Called on first database use —
 * never at module scope, because Next.js imports route modules while
 * collecting build output, where the runtime environment does not exist.
 */
export function composerDb(): DbBinding {
  return (loaded ??= load()).db;
}

let loadedInput: { authSecret: { expose(): string } } | undefined;

/**
 * Loads the Composer service's input. Called on first use — never at module
 * scope, for the same reason as `composerDb`.
 */
export function composerInput() {
  return (loadedInput ??= input());
}

const globalForDb = globalThis as typeof globalThis & {
  __uhmsDbClient?: DbClient;
};

function client(): DbClient {
  globalForDb.__uhmsDbClient ??= composerDb().client;
  return globalForDb.__uhmsDbClient;
}

// The client is created on first use rather than at import time, so
// `service.load()` only ever runs for a real request.
export const db = new Proxy({} as DbClient, {
  get(_target, property) {
    const client_ = client();
    const value = Reflect.get(client_, property, client_);
    return typeof value === "function" ? value.bind(client_) : value;
  },
});

/**
 * A unique-violation from the Postgres driver: the old client's `P2002`.
 * `constraint` names the violated constraint, when known.
 */
export function isUniqueConstraintError(error: unknown, constraint?: string) {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { sqlState?: unknown; constraint?: unknown };
  if (candidate.sqlState !== "23505") {
    return false;
  }
  return constraint ? candidate.constraint === constraint : true;
}
