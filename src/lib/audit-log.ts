import type { Prisma } from "@/src/generated/prisma/client";
import { prisma } from "./prisma";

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

export type AuditEntry = {
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Prisma.InputJsonValue;
};

/**
 * Administrative actions are recorded so an academic record can always be
 * explained later. Audit failures must never block the action itself.
 */
export async function recordAudit(actor: AuditActor, entry: AuditEntry) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actor.id,
        actorLabel: actorLabel(actor),
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        summary: entry.summary,
        metadata: entry.metadata,
      },
    });
  } catch (error) {
    console.error("Audit log error:", error);
  }
}
