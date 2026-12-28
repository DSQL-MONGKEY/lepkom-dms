import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db';
import { getClientIp, getUserAgent } from './http';

type AuditInput = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  request?: Request;
};

type AuditClient = Pick<typeof prisma, 'auditLog'> | Prisma.TransactionClient;

export async function writeAudit(input: AuditInput, client: AuditClient = prisma) {
  await client.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      ipAddress: input.request ? getClientIp(input.request) : null,
      userAgent: input.request ? getUserAgent(input.request) : null
    }
  });
}
