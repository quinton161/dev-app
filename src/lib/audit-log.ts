import { db } from "./prisma";

export type AuditActor = {
  id: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
};

export function actorLabel(actor: AuditActor) {
  const name = [actor.firstName, actor.lastName].filter(Boolean).join(" ").trim();
  return name ? `${name} (${actor.role})` : `${actor.role} account`;
}

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue =
  | JsonPrimitive
  | { readonly [key: string]: JsonValue }
  | readonly JsonValue[];

export type AuditEntry = {
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: JsonValue;
};

/**
 * Administrative actions are recorded so an academic record can always be
 * explained later. Audit failures must never block the action itself.
 */
export async function recordAudit(actor: AuditActor, entry: AuditEntry) {
  try {
    await db.orm.public.AuditLog.create({
      actorId: actor.id,
      actorLabel: actorLabel(actor),
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary,
      metadata: entry.metadata ?? null,
    });
  } catch (error) {
    console.error("Audit log error:", error);
  }
}
