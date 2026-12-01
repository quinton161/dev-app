import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/src/lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Database-backed fixed-window limiter. It survives restarts and works across
 * processes, unlike an in-memory counter.
 */
export async function consumeRateLimit({
  scope,
  identifier,
  limit,
  windowMs,
}: {
  scope: string;
  identifier: string;
  limit: number;
  windowMs: number;
}) {
  const now = Date.now();
  const windowStart = new Date(now - windowMs);

  try {
    await db.orm.public.AuthAttempt
      .where((a) =>
        and(
          a.scope.eq(scope),
          a.identifier.eq(identifier),
          a.createdAt.lt(new Date(now - DAY_MS)),
        ),
      )
      .deleteAll();

    const attempts = await db.orm.public.AuthAttempt
      .where((a) =>
        and(
          a.scope.eq(scope),
          a.identifier.eq(identifier),
          a.createdAt.gte(windowStart),
        ),
      )
      .aggregate((a) => ({ total: a.count() }));

    if (attempts.total >= limit) {
      return false;
    }

    await db.orm.public.AuthAttempt.create({ scope, identifier });
    return true;
  } catch (error) {
    // Never lock a member out because the limiter itself failed.
    console.error("Rate limit error:", error);
    return true;
  }
}

/** Best-effort client address for rate limiting behind the dev/proxy layer. */
export function clientIdentifier(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");

  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  return request.headers.get("x-real-ip")?.trim() || "local";
}
